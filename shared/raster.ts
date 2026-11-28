import { evaluateClip } from './animation';
import { geometryFor } from './geometry';
import { paintLayers2D, paintTransition } from './layers2d';
import type { Scene, SceneObject, Vec3 } from './types';

/**
 * A small CPU rasterizer. It draws the same scene the browser does — meshes,
 * flat shading, sky, fog and shadows-free lighting — so an agent can get a
 * preview with no browser tab open at all. Not a path tracer: fast enough to
 * run inside a Worker request.
 */

type Mat4 = Float64Array;

const DEG = Math.PI / 180;

function identity(): Mat4 {
  const m = new Float64Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Float64Array(16);
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) sum += a[k * 4 + row] * b[col * 4 + k];
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

/** Three's Euler order: R = Rx * Ry * Rz, angles in degrees. */
function fromTRS(position: Vec3, rotation: Vec3, scale: Vec3): Mat4 {
  const [ax, ay, az] = [rotation[0] * DEG, rotation[1] * DEG, rotation[2] * DEG];
  const cx = Math.cos(ax);
  const sx = Math.sin(ax);
  const cy = Math.cos(ay);
  const sy = Math.sin(ay);
  const cz = Math.cos(az);
  const sz = Math.sin(az);
  // Rx * Ry * Rz
  const r = [
    cy * cz,
    -cy * sz,
    sy,
    cx * sz + sx * sy * cz,
    cx * cz - sx * sy * sz,
    -sx * cy,
    sx * sz - cx * sy * cz,
    sx * cz + cx * sy * sz,
    cx * cy,
  ];
  const m = new Float64Array(16);
  m[0] = r[0] * scale[0];
  m[1] = r[1] * scale[0];
  m[2] = r[2] * scale[0];
  m[4] = r[3] * scale[1];
  m[5] = r[4] * scale[1];
  m[6] = r[5] * scale[1];
  m[8] = r[6] * scale[2];
  m[9] = r[7] * scale[2];
  m[10] = r[8] * scale[2];
  m[12] = position[0];
  m[13] = position[1];
  m[14] = position[2];
  m[15] = 1;
  return m;
}

function applyPoint(m: Mat4, x: number, y: number, z: number): Vec3 {
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
}

function applyDir(m: Mat4, x: number, y: number, z: number): Vec3 {
  return [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a: Vec3): Vec3 => {
  const length = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};

function parseColor(value: string | undefined, fallback: Vec3 = [0.6, 0.65, 0.7]): Vec3 {
  if (!value) return fallback;
  const hex = value.replace('#', '').trim();
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    return [parseInt(hex[0] + hex[0], 16) / 255, parseInt(hex[1] + hex[1], 16) / 255, parseInt(hex[2] + hex[2], 16) / 255];
  }
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    return [parseInt(hex.slice(0, 2), 16) / 255, parseInt(hex.slice(2, 4), 16) / 255, parseInt(hex.slice(4, 6), 16) / 255];
  }
  return fallback;
}

const SKIES: Record<string, [Vec3, Vec3]> = {
  studio: [[0.05, 0.07, 0.09], [0.15, 0.2, 0.27]],
  sunset: [[0.16, 0.09, 0.12], [0.98, 0.66, 0.46]],
  forest: [[0.05, 0.09, 0.06], [0.3, 0.42, 0.33]],
  night: [[0.01, 0.02, 0.04], [0.06, 0.09, 0.16]],
  white: [[0.85, 0.9, 0.95], [1, 1, 1]],
  none: [[0.05, 0.06, 0.08], [0.1, 0.13, 0.18]],
};

export type RasterOptions = {
  width: number;
  height: number;
  time?: number;
  clipId?: string | null;
  /** draw a floor under the scene */
  ground?: boolean;
  /** explicit camera for this frame; beats the scene camera and any __camera track */
  camera?: { position?: Vec3; target?: Vec3; fov?: number };
};

export function rasterize(scene: Scene, options: RasterOptions): Uint8ClampedArray {
  const width = Math.max(16, Math.round(options.width));
  const height = Math.max(16, Math.round(options.height));
  const color = new Uint8ClampedArray(width * height * 4);
  const depth = new Float32Array(width * height).fill(Infinity);
  const time = options.time ?? 0;
  const clip = options.clipId ? scene.clips.find((entry) => entry.id === options.clipId) ?? null : scene.clips[0] ?? null;
  const overrides = clip ? evaluateClip(clip, time) : new Map();

  // Camera, including a "__camera" track.
  const trackCamera = overrides.get('__camera') as { position?: Vec3; target?: Vec3; fov?: number } | undefined;
  // An explicit per-frame camera (render_view camera, shots, turntables) wins over the scene/track.
  const cameraOverride = options.camera
    ? { ...trackCamera, ...options.camera }
    : trackCamera;
  const eye = cameraOverride?.position ?? scene.camera.position;
  const target = cameraOverride?.target ?? scene.camera.target;
  const fov = (cameraOverride?.fov ?? scene.camera.fov) * DEG;
  const forward = norm(sub(target, eye));
  const right = norm(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const focal = 1 / Math.tan(fov / 2);
  const aspect = width / height;
  const near = 0.05;

  // Background: sky gradient plus a ground plane, found by intersecting each
  // view ray with y = 0, so the floor works at any camera angle.
  const sky = SKIES[scene.hdri?.preset ?? 'studio'] ?? SKIES.studio;
  const floorBase = parseColor(scene.settings?.groundColor, [0.11, 0.12, 0.15]);
  const gridColor: Vec3 = [floorBase[0] * 1.5 + 0.02, floorBase[1] * 1.5 + 0.02, floorBase[2] * 1.5 + 0.03];
  const groundOn = options.ground !== false && eye[1] > 0.001;
  const invFocal = 1 / focal;
  const ny0 = (row: number) => 1 - (2 * (row + 0.5)) / height;
  const colX = (right[0] * 2 * aspect * invFocal) / width;
  const colY = (right[1] * 2 * aspect * invFocal) / width;
  const colZ = (right[2] * 2 * aspect * invFocal) / width;
  const baseX = forward[0] - right[0] * aspect * invFocal;
  const baseY = forward[1] - right[1] * aspect * invFocal;
  const baseZ = forward[2] - right[2] * aspect * invFocal;
  const floorY = eye[1];
  const eyeX = eye[0];
  const eyeZ = eye[2];
  for (let y = 0; y < height; y += 1) {
    const t = 1 - (y + 0.5) / height;
    const sr = sky[0][0] + (sky[1][0] - sky[0][0]) * t;
    const sg = sky[0][1] + (sky[1][1] - sky[0][1]) * t;
    const sb = sky[0][2] + (sky[1][2] - sky[0][2]) * t;
    const down = ny0(y) * invFocal;
    let dirX = baseX + up[0] * down;
    let dirY = baseY + up[1] * down;
    let dirZ = baseZ + up[2] * down;
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      if (groundOn && dirY < -1e-4) {
        const hit = -floorY / dirY;
        const wx = eyeX + dirX * hit;
        const wz = eyeZ + dirZ * hit;
        const dist = hit * Math.sqrt(dirX * dirX + dirY * dirY + dirZ * dirZ);
        const fade = dist > 10 ? Math.min(1, (dist - 10) / 70) : 0;
        let fx = wx - Math.floor(wx);
        let fz = wz - Math.floor(wz);
        if (fx > 0.5) fx = 1 - fx;
        if (fz > 0.5) fz = 1 - fz;
        const isGrid = fx < 0.035 || fz < 0.035;
        const br = isGrid ? gridColor[0] : floorBase[0];
        const bg = isGrid ? gridColor[1] : floorBase[1];
        const bb = isGrid ? gridColor[2] : floorBase[2];
        color[index] = (br + (sr - br) * fade) * 255;
        color[index + 1] = (bg + (sg - bg) * fade) * 255;
        color[index + 2] = (bb + (sb - bb) * fade) * 255;
      } else {
        color[index] = sr * 255;
        color[index + 1] = sg * 255;
        color[index + 2] = sb * 255;
      }
      color[index + 3] = 255;
      dirX += colX;
      dirY += colY;
      dirZ += colZ;
    }
  }

  // Lighting: scene lights when present, otherwise a key light from the right.
  const keyLight = scene.lights.find((light) => light.type === 'directional' || light.type === 'spot');
  const sun = keyLight ? norm([keyLight.position[0], keyLight.position[1], keyLight.position[2]]) : norm([0.45, 1, 0.55]);
  const sunColor = parseColor(keyLight?.color, [1, 0.96, 0.9]);
  const sunPower = Math.min(2, keyLight?.intensity ?? 1.1);
  const ambient: Vec3 = [0.34, 0.38, 0.46];

  // 2D layers behind the 3D scene (backdrops, gradients, flat art).
  paintLayers2D({ color, width, height }, scene.layers2d ?? [], overrides, 'back');

  const worldOf = new Map<string, Mat4>();
  const byId = new Map(scene.objects.map((object) => [object.id, object]));
  const matrixFor = (object: SceneObject): Mat4 => {
    const cached = worldOf.get(object.id);
    if (cached) return cached;
    const override = overrides.get(object.id) as { position?: Vec3; rotation?: Vec3; scale?: Vec3 } | undefined;
    const local = fromTRS(override?.position ?? object.position, override?.rotation ?? object.rotation, override?.scale ?? object.scale);
    const parent = object.parentId ? byId.get(object.parentId) : undefined;
    const world = parent ? multiply(matrixFor(parent), local) : local;
    worldOf.set(object.id, world);
    return world;
  };

  const project = (world: Vec3): [number, number, number] | null => {
    const view = sub(world, eye);
    const z = dot(view, forward);
    if (z < near) return null;
    const x = ((dot(view, right) * focal) / (z * aspect)) * 0.5 + 0.5;
    const y = ((-dot(view, up) * focal) / z) * 0.5 + 0.5;
    return [x * width, y * height, z];
  };

  const fogOn = Boolean(scene.settings?.fog);
  const fogColor = parseColor(scene.settings?.fogColor, [0.1, 0.12, 0.15]);
  const fogNear = scene.settings?.fogNear ?? 8;
  const fogFar = scene.settings?.fogFar ?? 40;

  const drawTriangle = (a: Vec3, b: Vec3, c: Vec3, base: Vec3, emissive: Vec3, light: number, opacity: number) => {
    const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
    const maxX = Math.min(width - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    const maxY = Math.min(height - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    if (minX > maxX || minY > maxY) return;
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-6) return;
    const inv = 1 / area;
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        const px = x + 0.5;
        const py = y + 0.5;
        const w0 = ((b[0] - px) * (c[1] - py) - (c[0] - px) * (b[1] - py)) * inv;
        const w1 = ((c[0] - px) * (a[1] - py) - (a[0] - px) * (c[1] - py)) * inv;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = w0 * a[2] + w1 * b[2] + w2 * c[2];
        const index = y * width + x;
        if (z >= depth[index]) continue;
        depth[index] = z;
        const shade = Math.max(0, light);
        const fogMix = fogOn ? Math.min(1, Math.max(0, (z - fogNear) / Math.max(1, fogFar - fogNear))) : 0;
        const r = (base[0] * (ambient[0] + sunColor[0] * sunPower * shade) + emissive[0]) * 255;
        const g = (base[1] * (ambient[1] + sunColor[1] * sunPower * shade) + emissive[1]) * 255;
        const bl = (base[2] * (ambient[2] + sunColor[2] * sunPower * shade) + emissive[2]) * 255;
        const pixel = index * 4;
        const alpha = Math.min(1, Math.max(0, opacity));
        color[pixel] = color[pixel] * (1 - alpha) + Math.min(255, r) * alpha + (fogColor[0] * fogMix * 255) * (1 - fogMix) * 0;
        color[pixel + 1] = color[pixel + 1] * (1 - alpha) + Math.min(255, g) * alpha;
        color[pixel + 2] = color[pixel + 2] * (1 - alpha) + Math.min(255, bl) * alpha;
        if (fogMix > 0) {
          color[pixel] = color[pixel] * (1 - fogMix) + fogColor[0] * 255 * fogMix;
          color[pixel + 1] = color[pixel + 1] * (1 - fogMix) + fogColor[1] * 255 * fogMix;
          color[pixel + 2] = color[pixel + 2] * (1 - fogMix) + fogColor[2] * 255 * fogMix;
        }
        color[pixel + 3] = 255;
      }
    }
  };

  for (const object of scene.objects) {
    if (!object.visible) continue;
    const geometry = geometryFor({
      primitive: object.primitive,
      params: object.params,
      path: object.path,
      profile: object.profile,
      mesh: object.mesh,
      bevel: object.bevel,
      text: object.text,
    });
    if (!geometry) continue;
    const override = overrides.get(object.id) as
      | { visible?: boolean; color?: string; emissive?: string; emissiveIntensity?: number; opacity?: number }
      | undefined;
    if (override?.visible === false) continue;
    const world = matrixFor(object);
    const material = object.material;
    const base = parseColor(override?.color ?? material.color, [0.62, 0.68, 0.75]);
    const emissiveColor = parseColor(override?.emissive ?? material.emissive, [0, 0, 0]);
    const emissivePower = (override?.emissiveIntensity ?? material.emissiveIntensity ?? 0) * 0.9;
    const emissive: Vec3 = [emissiveColor[0] * emissivePower, emissiveColor[1] * emissivePower, emissiveColor[2] * emissivePower];
    const opacity = override?.opacity ?? material.opacity ?? 1;
    const position = geometry.positions;
    const index = geometry.indices;
    for (let i = 0; i < index.length; i += 3) {
      const ia = index[i] * 3;
      const ib = index[i + 1] * 3;
      const ic = index[i + 2] * 3;
      const wa = applyPoint(world, position[ia], position[ia + 1], position[ia + 2]);
      const wb = applyPoint(world, position[ib], position[ib + 1], position[ib + 2]);
      const wc = applyPoint(world, position[ic], position[ic + 1], position[ic + 2]);
      const normal = norm(cross(sub(wb, wa), sub(wc, wa)));
      const light = dot(normal, sun);
      const pa = project(wa);
      const pb = project(wb);
      const pc = project(wc);
      if (!pa || !pb || !pc) continue;
      drawTriangle(pa, pb, pc, base, emissive, light, opacity);
    }
  }

  // 2D layers over the 3D scene, then the cut/transition cover.
  paintLayers2D({ color, width, height }, scene.layers2d ?? [], overrides, 'front');
  paintTransition({ color, width, height }, scene.composite, time);
  return color;
}
