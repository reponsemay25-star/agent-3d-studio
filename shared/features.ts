import { sampleTrack, unwrapRotationKeys } from './animation';
import { geometryFor } from './geometry';
import { buildTextMesh } from './text';
import type {
  Clip,
  CustomMesh,
  Keyframe,
  KeyframeInput,
  ObjectInput,
  Scene,
  SceneObject,
  TrackProperty,
  Vec3,
} from './types';

/* ------------------------------------------------------------- utilities */

function rng(seed: number): () => number {
  let state = (seed || 1) >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

export function hashSeed(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/* --------------------------------------------------------- asset library */

export const LIBRARY_ITEMS = [
  'tree',
  'pine',
  'bush',
  'rock',
  'bench',
  'chair',
  'table',
  'lamp',
  'crate',
  'car',
  'house',
  'fence',
  'streetlight',
  'robot',
  'snowman',
  'mug',
  'spaceship',
  'hair',
  'cape',
  'curtain',
] as const;

export type LibraryItem = (typeof LIBRARY_ITEMS)[number];

type Part = ObjectInput & { position?: Vec3 };

const wood = { color: '#8a5a36', roughness: 0.85, metalness: 0.05 };
const darkWood = { color: '#5b3a24', roughness: 0.8, metalness: 0.05 };
const metal = { color: '#9aa3ad', roughness: 0.32, metalness: 0.85 };
const leaf = { color: '#4c8b3f', roughness: 0.9, metalness: 0 };
const rockMat = { color: '#6d747d', roughness: 0.95, metalness: 0.05 };

function part(primitive: Part['primitive'], position: Vec3, params: Part['params'], material: Record<string, unknown> = {}, extra: Partial<Part> = {}): Part {
  return { primitive, position, params, ...material, ...extra };
}

/** A ready-made prop, built only from primitives so it renders and exports everywhere. */
export function libraryObject(item: string, position: Vec3 = [0, 0, 0], name?: string): ObjectInput {
  const key = (LIBRARY_ITEMS as readonly string[]).includes(item) ? (item as LibraryItem) : 'crate';
  const base: ObjectInput = {
    primitive: 'group',
    name: name ?? key,
    position,
    children: [],
  };
  const children: ObjectInput[] = [];
  const push = (p: Part) => children.push(p as ObjectInput);

  if (key === 'tree') {
    push(part('cylinder', [0, 0.75, 0], { radiusTop: 0.13, radiusBottom: 0.22, height: 1.5 }, darkWood));
    push(part('cone', [0, 1.75, 0], { radius: 0.95, height: 1.3 }, leaf));
    push(part('cone', [0, 2.5, 0], { radius: 0.7, height: 1.1 }, { ...leaf, color: '#579a49' }));
    push(part('cone', [0, 3.1, 0], { radius: 0.45, height: 0.9 }, { ...leaf, color: '#63a852' }));
  } else if (key === 'pine') {
    push(part('cylinder', [0, 0.6, 0], { radiusTop: 0.1, radiusBottom: 0.18, height: 1.2 }, darkWood));
    for (let i = 0; i < 4; i += 1) {
      push(part('cone', [0, 1.3 + i * 0.55, 0], { radius: 0.9 - i * 0.18, height: 0.9 - i * 0.1 }, { ...leaf, color: i % 2 ? '#3f7a35' : '#4a8c3d' }));
    }
  } else if (key === 'bush') {
    push(part('icosahedron', [0, 0.35, 0], { radius: 0.45 }, leaf));
    push(part('icosahedron', [0.35, 0.3, 0.15], { radius: 0.32 }, { ...leaf, color: '#56984a' }));
    push(part('icosahedron', [-0.3, 0.28, -0.2], { radius: 0.3 }, { ...leaf, color: '#427f38' }));
  } else if (key === 'rock') {
    push(part('icosahedron', [0, 0.28, 0], { radius: 0.42 }, rockMat, { scale: [1.3, 0.85, 1.1] }));
    push(part('icosahedron', [0.45, 0.16, 0.2], { radius: 0.24 }, { ...rockMat, color: '#7b8189' }));
  } else if (key === 'bench') {
    push(part('box', [0, 0.44, 0], { width: 1.8, height: 0.08, depth: 0.5 }, wood));
    push(part('box', [0, 0.78, 0.22], { width: 1.8, height: 0.36, depth: 0.08 }, wood));
    for (const x of [-0.72, 0.72]) {
      push(part('box', [x, 0.22, 0], { width: 0.1, height: 0.44, depth: 0.44 }, metal));
    }
  } else if (key === 'chair') {
    push(part('box', [0, 0.45, 0], { width: 0.5, height: 0.07, depth: 0.5 }, wood));
    push(part('box', [0, 0.72, -0.22], { width: 0.5, height: 0.45, depth: 0.06 }, wood));
    for (const [x, z] of [[-0.21, -0.21], [0.21, -0.21], [-0.21, 0.21], [0.21, 0.21]] as const) {
      push(part('box', [x, 0.22, z], { width: 0.06, height: 0.45, depth: 0.06 }, darkWood));
    }
  } else if (key === 'table') {
    push(part('box', [0, 0.74, 0], { width: 1.4, height: 0.08, depth: 0.8 }, wood));
    for (const [x, z] of [[-0.6, -0.3], [0.6, -0.3], [-0.6, 0.3], [0.6, 0.3]] as const) {
      push(part('cylinder', [x, 0.36, z], { radius: 0.05, height: 0.72 }, darkWood));
    }
  } else if (key === 'lamp') {
    push(part('cylinder', [0, 0.03, 0], { radius: 0.22, height: 0.06 }, metal));
    push(part('cylinder', [0, 0.9, 0], { radius: 0.035, height: 1.8 }, metal));
    push(part('cone', [0, 1.9, 0], { radius: 0.34, height: 0.42 }, { color: '#f3e6c8', roughness: 0.6, metalness: 0.1, emissive: '#ffd9a0', emissiveIntensity: 0.6 }));
  } else if (key === 'crate') {
    push(part('box', [0, 0.35, 0], { width: 0.7, height: 0.7, depth: 0.7 }, wood, { bevel: 0.03 }));
    push(part('box', [0, 0.35, 0], { width: 0.76, height: 0.08, depth: 0.76 }, darkWood));
  } else if (key === 'car') {
    push(part('box', [0, 0.55, 0], { width: 3.4, height: 0.55, depth: 1.6 }, { color: '#c9553d', metalness: 0.6, roughness: 0.28 }, { bevel: 0.12 }));
    push(part('box', [-0.1, 1.0, 0], { width: 1.7, height: 0.5, depth: 1.4 }, { color: '#2b3540', metalness: 0.4, roughness: 0.25 }, { bevel: 0.1 }));
    for (const [x, z] of [[-1.05, -0.75], [1.05, -0.75], [-1.05, 0.75], [1.05, 0.75]] as const) {
      push(part('cylinder', [x, 0.36, z], { radius: 0.36, height: 0.22 }, { color: '#1b1f24', roughness: 0.85 }, { rotation: [90, 0, 0] }));
    }
    push(part('box', [1.72, 0.62, 0.5], { width: 0.06, height: 0.16, depth: 0.3 }, { color: '#fff3c4', emissive: '#ffe9a0', emissiveIntensity: 0.8 }));
    push(part('box', [1.72, 0.62, -0.5], { width: 0.06, height: 0.16, depth: 0.3 }, { color: '#fff3c4', emissive: '#ffe9a0', emissiveIntensity: 0.8 }));
  } else if (key === 'house') {
    push(part('box', [0, 1.1, 0], { width: 4, height: 2.2, depth: 3.4 }, { color: '#dcd3c4', roughness: 0.85 }, { bevel: 0.04 }));
    push(part('cone', [0, 2.9, 0], { radius: 3, height: 1.6, segments: 4 }, { color: '#8d3f34', roughness: 0.8 }, { rotation: [0, 45, 0] }));
    push(part('box', [0, 0.65, 1.72], { width: 0.9, height: 1.3, depth: 0.08 }, darkWood));
    for (const x of [-1.3, 1.3]) {
      push(part('box', [x, 1.35, 1.72], { width: 0.8, height: 0.7, depth: 0.08 }, { color: '#9fd3e8', metalness: 0.3, roughness: 0.1, emissive: '#2b4757', emissiveIntensity: 0.2 }));
    }
  } else if (key === 'fence') {
    for (let i = 0; i < 5; i += 1) {
      push(part('box', [-1.6 + i * 0.8, 0.5, 0], { width: 0.09, height: 1, depth: 0.09 }, wood));
    }
    push(part('box', [0, 0.75, 0], { width: 3.4, height: 0.09, depth: 0.06 }, wood));
    push(part('box', [0, 0.4, 0], { width: 3.4, height: 0.09, depth: 0.06 }, wood));
  } else if (key === 'streetlight') {
    push(part('cylinder', [0, 2.2, 0], { radius: 0.07, height: 4.4 }, metal));
    push(part('cylinder', [0.5, 4.3, 0], { radius: 0.05, height: 1, }, metal, { rotation: [0, 0, 90] }));
    push(part('box', [1.0, 4.2, 0], { width: 0.5, height: 0.12, depth: 0.28 }, { color: '#fff6d8', emissive: '#ffe9a8', emissiveIntensity: 1.2 }));
  } else if (key === 'robot') {
    push(part('box', [0, 0.9, 0], { width: 0.7, height: 0.8, depth: 0.4 }, { color: '#b9c4cf', metalness: 0.7, roughness: 0.3 }, { bevel: 0.06 }));
    push(part('box', [0, 1.55, 0], { width: 0.5, height: 0.42, depth: 0.4 }, { color: '#d6dde5', metalness: 0.5, roughness: 0.25 }, { bevel: 0.05 }));
    push(part('box', [0, 1.57, 0.21], { width: 0.34, height: 0.12, depth: 0.04 }, { color: '#57e3d3', emissive: '#57e3d3', emissiveIntensity: 1.2 }));
    for (const x of [-0.48, 0.48]) {
      push(part('capsule', [x, 0.95, 0], { radius: 0.09, length: 0.6 }, { color: '#9aa6b3', metalness: 0.6, roughness: 0.35 }));
    }
    for (const x of [-0.2, 0.2]) {
      push(part('capsule', [x, 0.28, 0], { radius: 0.11, length: 0.5 }, { color: '#79828c', metalness: 0.6, roughness: 0.4 }));
    }
  } else if (key === 'snowman') {
    push(part('sphere', [0, 0.55, 0], { radius: 0.55 }, { color: '#f2f6fb', roughness: 0.65 }));
    push(part('sphere', [0, 1.35, 0], { radius: 0.38 }, { color: '#f7fafd', roughness: 0.6 }));
    push(part('sphere', [0, 1.92, 0], { radius: 0.26 }, { color: '#ffffff', roughness: 0.55 }));
    push(part('cone', [0, 1.92, 0.24], { radius: 0.05, height: 0.24 }, { color: '#e2762e', roughness: 0.6 }, { rotation: [90, 0, 0] }));
    push(part('sphere', [0.09, 2.0, 0.18], { radius: 0.035 }, { color: '#1b1f24' }));
    push(part('sphere', [-0.09, 2.0, 0.18], { radius: 0.035 }, { color: '#1b1f24' }));
  } else if (key === 'mug') {
    push(part('cylinder', [0, 0.45, 0], { radius: 0.28, height: 0.55, segments: 48 }, { color: '#c96f57', roughness: 0.55 }, { bevel: 0.02 }));
    push(part('torus', [0.34, 0.45, 0], { radius: 0.14, tube: 0.035 }, { color: '#c96f57', roughness: 0.55 }, { rotation: [0, 0, 90] }));
  } else if (key === 'spaceship') {
    push(part('capsule', [0, 1, 0], { radius: 0.42, length: 1.6 }, { color: '#dfe6ee', metalness: 0.75, roughness: 0.22 }, { rotation: [90, 0, 0] }));
    push(part('cone', [0, 1, 1.5], { radius: 0.42, height: 0.8 }, { color: '#c34b3b', metalness: 0.6, roughness: 0.3 }, { rotation: [90, 0, 0] }));
    for (const x of [-0.8, 0.8]) {
      push(part('box', [x, 1, -0.5], { width: 0.9, height: 0.06, depth: 0.5 }, { color: '#8f99a4', metalness: 0.8, roughness: 0.25 }));
    }
    push(part('sphere', [0, 1.3, 0.35], { radius: 0.2 }, { color: '#57e3d3', emissive: '#57e3d3', emissiveIntensity: 0.9, transmission: 0.6, roughness: 0.05 }));
  }

  if (key === 'hair') {
    push(part('sphere', [0, 1.68, 0], { radius: 0.27 }, { color: '#3a2a20', roughness: 0.55 }, { scale: [1.05, 0.9, 1.05] }));
    push(part('sphere', [0, 1.55, -0.1], { radius: 0.24 }, { color: '#31241c', roughness: 0.6 }, { scale: [1, 1.1, 0.9] }));
  } else if (key === 'cape') {
    push(part('box', [0, 1.1, -0.16], { width: 0.62, height: 1.2, depth: 0.04 }, { color: '#7b2f3a', roughness: 0.8, opacity: 0.95 }, { rotation: [-8, 0, 0] }));
    push(part('box', [0, 1.62, -0.05], { width: 0.5, height: 0.12, depth: 0.12 }, { color: '#5d222b', roughness: 0.7 }));
  } else if (key === 'curtain') {
    push(part('box', [0, 1.4, 0], { width: 1.6, height: 2.6, depth: 0.06 }, { color: '#c8b48d', roughness: 0.9, opacity: 0.92 }));
    for (const x of [-0.6, -0.2, 0.2, 0.6]) push(part('cylinder', [x, 1.4, 0.04], { radius: 0.03, height: 2.6 }, { color: '#bda57c', roughness: 0.9 }));
  }

  base.children = children;
  // A group has no surface of its own; give it the colour of its main part so
  // the outliner swatch and palettes show something meaningful.
  const firstColor = children.find((child) => child.color)?.color;
  base.color = firstColor ?? '#8fa1b8';
  return base;
}

/* ---------------------------------------------------- procedural geometry */

function noise2(x: number, z: number, seed: number): number {
  return (
    Math.sin(x * 1.7 + seed * 0.11) * Math.cos(z * 1.3 - seed * 0.07) * 0.5 +
    Math.sin(x * 3.9 - seed * 0.05) * 0.25 +
    Math.cos(z * 5.1 + seed * 0.03) * 0.18
  );
}

export type TerrainOptions = {
  size: number;
  segments: number;
  height: number;
  seed?: number;
  color?: string;
};

/** A heightfield terrain mesh with a deterministic pseudo-noise profile. */
export function terrainObject(name: string, options: TerrainOptions): ObjectInput {
  const size = Math.max(2, Math.min(80, options.size));
  const segments = Math.max(4, Math.min(64, Math.round(options.segments)));
  const height = Math.max(0, Math.min(12, options.height));
  const seed = options.seed ?? 7;
  const vertices: Vec3[] = [];
  const indices: Vec3[] = [];
  for (let iz = 0; iz <= segments; iz += 1) {
    for (let ix = 0; ix <= segments; ix += 1) {
      const x = (ix / segments - 0.5) * size;
      const z = (iz / segments - 0.5) * size;
      const edge = 1 - Math.min(1, Math.max(Math.abs(ix / segments - 0.5), Math.abs(iz / segments - 0.5)) * 2);
      const y = (noise2(x * 0.35, z * 0.35, seed) + 0.35) * height * (0.35 + edge * 0.65);
      vertices.push([x, Math.max(0, y), z]);
    }
  }
  const row = segments + 1;
  for (let iz = 0; iz < segments; iz += 1) {
    for (let ix = 0; ix < segments; ix += 1) {
      const a = iz * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push([a, c, b], [b, c, d]);
    }
  }
  return {
    primitive: 'custom',
    name,
    position: [0, 0, 0],
    mesh: { vertices, indices },
    color: options.color ?? '#5d7a52',
    roughness: 0.95,
    metalness: 0.02,
  };
}

/**
 * Height of a custom mesh (terrain, floor slab) under a world-space x/z point.
 * Uses the nearest vertex, which is accurate enough for grid heightfields and
 * costs nothing compared with a raycast in the worker.
 */
export function surfaceHeightAt(object: SceneObject, x: number, z: number): number | null {
  const mesh = object.mesh;
  if (!mesh || mesh.vertices.length === 0) return null;
  const rotation = object.rotation ?? [0, 0, 0];
  if (Math.abs(rotation[0]) > 0.5 || Math.abs(rotation[2]) > 0.5) return null;
  const yaw = ((rotation[1] ?? 0) * Math.PI) / 180;
  const dx = x - object.position[0];
  const dz = z - object.position[2];
  const cos = Math.cos(-yaw);
  const sin = Math.sin(-yaw);
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  const [sx, sy, sz] = object.scale;
  let closest = Infinity;
  let height = 0;
  for (const vertex of mesh.vertices) {
    const vx = vertex[0] * (sx || 1);
    const vz = vertex[2] * (sz || 1);
    const distance = (vx - lx) * (vx - lx) + (vz - lz) * (vz - lz);
    if (distance < closest) {
      closest = distance;
      height = vertex[1] * (sy || 1);
    }
  }
  return object.position[1] + height;
}

/** Deterministic scatter points inside a disc or box. */
export function scatterPoints(count: number, radius: number, seed = 3): Vec3[] {
  const rand = rng(seed);
  const points: Vec3[] = [];
  for (let i = 0; i < Math.max(1, Math.min(400, count)); i += 1) {
    const angle = rand() * Math.PI * 2;
    const distance = Math.sqrt(rand()) * radius;
    points.push([Math.cos(angle) * distance, 0, Math.sin(angle) * distance]);
  }
  return points;
}

/** Catmull-Rom spline sampling for paths, tubes and motion. */
export function splineThrough(points: Vec3[], samples = 48): Vec3[] {
  if (points.length < 2) return points;
  const out: Vec3[] = [];
  const pts = [points[0], ...points, points[points.length - 1]];
  const steps = Math.max(2, Math.round(samples / (points.length - 1)));
  for (let i = 1; i < pts.length - 2; i += 1) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2];
    for (let s = 0; s < steps; s += 1) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]), f(p0[2], p1[2], p2[2], p3[2])]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

/* ------------------------------------------------------ transform helpers */

export function mirrorInput(object: SceneObject, axis: 'x' | 'y' | 'z', name?: string): ObjectInput {
  const flip = axis === 'x' ? [-1, 1, 1] : axis === 'y' ? [1, -1, 1] : [1, 1, -1];
  return {
    primitive: object.primitive,
    name: name ?? `${object.name} mirror`,
    position: [object.position[0] * flip[0], object.position[1] * flip[1], object.position[2] * flip[2]],
    rotation: [object.rotation[0] * flip[1] * flip[2], object.rotation[1] * flip[0] * flip[2], object.rotation[2] * flip[0] * flip[1]],
    scale: [object.scale[0] * flip[0], object.scale[1] * flip[1], object.scale[2] * flip[2]],
    visible: object.visible,
    params: object.params,
    path: object.path,
    profile: object.profile,
    mesh: object.mesh,
    bevel: object.bevel,
    text: object.text,
    tags: object.tags,
    ...object.material,
  };
}

export function arrayInput(
  object: SceneObject,
  count: number,
  offset: Vec3,
  rotate?: Vec3,
  name?: string,
): ObjectInput[] {
  const total = Math.max(1, Math.min(60, Math.round(count)));
  const out: ObjectInput[] = [];
  for (let i = 1; i < total; i += 1) {
    out.push({
      primitive: object.primitive,
      name: name ? `${name} ${i + 1}` : `${object.name} ${i + 1}`,
      position: [object.position[0] + offset[0] * i, object.position[1] + offset[1] * i, object.position[2] + offset[2] * i],
      rotation: rotate
        ? [object.rotation[0] + rotate[0] * i, object.rotation[1] + rotate[1] * i, object.rotation[2] + rotate[2] * i]
        : object.rotation,
      scale: object.scale,
      visible: object.visible,
      params: object.params,
      path: object.path,
      profile: object.profile,
      mesh: object.mesh,
      bevel: object.bevel,
      text: object.text,
      tags: object.tags,
      ...object.material,
    });
  }
  return out;
}

/* ------------------------------------------------------------ animation */

export function loopKeys(
  from: number | Vec3,
  to: number | Vec3,
  duration: number,
  cycles: number,
  startTime = 0,
): KeyframeInput[] {
  // `duration` is one leg; the motion therefore spans duration * cycles seconds
  // and ends back on its starting value, so it loops cleanly.
  const keys: KeyframeInput[] = [];
  const total = Math.max(1, Math.round(cycles));
  const leg = Math.max(0.05, duration);
  for (let i = 0; i <= total; i += 1) {
    keys.push({ time: startTime + leg * i, value: i % 2 === 0 ? from : to, easing: 'easeInOut' });
  }
  return keys;
}

export function sineKeys(
  axis: 0 | 1 | 2,
  base: Vec3,
  amplitude: number,
  frequency: number,
  duration: number,
  samples = 48,
): KeyframeInput[] {
  // Enough samples that the peaks land on the true wave shape instead of a
  // blocky 12-point polygon.
  const keys: KeyframeInput[] = [];
  const count = Math.max(8, Math.min(480, samples));
  for (let i = 0; i <= count; i += 1) {
    const t = (duration / count) * i;
    const value: Vec3 = [...base] as Vec3;
    value[axis] = base[axis] + Math.sin((t / Math.max(0.05, frequency)) * Math.PI * 2) * amplitude;
    keys.push({ time: t, value, easing: 'linear' });
  }
  return keys;
}

/** Position keys that follow a spline, optionally facing the direction of travel. */
export function pathKeys(points: Vec3[], duration: number, samples = 40): { position: KeyframeInput[]; rotation: KeyframeInput[] } {
  const path = splineThrough(points, samples);
  const position: KeyframeInput[] = [];
  const rotation: KeyframeInput[] = [];
  for (let i = 0; i < path.length; i += 1) {
    const t = (duration / Math.max(1, path.length - 1)) * i;
    position.push({ time: t, value: path[i], easing: 'linear' });
    const next = path[Math.min(path.length - 1, i + 1)];
    const prev = path[Math.max(0, i - 1)];
    const dx = next[0] - prev[0];
    const dz = next[2] - prev[2];
    const yaw = (Math.atan2(dx, dz) * 180) / Math.PI;
    rotation.push({ time: t, value: [0, yaw, 0], easing: 'linear' });
  }
  // Keep the heading continuous: a jump of +155° to -180° would otherwise spin
  // the long way round.
  unwrapRotationKeys(rotation as { time: number; value: unknown }[]);
  return { position, rotation };
}

/* ------------------------------------------------------------ booleans */

export type BooleanOperand = {
  spec: { primitive: SceneObject['primitive']; params?: SceneObject['params']; mesh?: CustomMesh; path?: Vec3[]; profile?: Vec3[] | SceneObject['profile']; text?: SceneObject['text']; bevel?: number };
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
};

/* -------------------------------------------------------------- exports */

type Mat4 = number[];

function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Array(16).fill(0) as Mat4;
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) sum += a[k * 4 + row] * b[col * 4 + k];
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

function trs(position: Vec3, rotationDeg: Vec3, scale: Vec3): Mat4 {
  const [x, y, z] = rotationDeg.map((d) => (d * Math.PI) / 180);
  const cx = Math.cos(x);
  const sx = Math.sin(x);
  const cy = Math.cos(y);
  const sy = Math.sin(y);
  const cz = Math.cos(z);
  const sz = Math.sin(z);
  const r00 = cy * cz;
  const r01 = sx * sy * cz - cx * sz;
  const r02 = cx * sy * cz + sx * sz;
  const r10 = cy * sz;
  const r11 = sx * sy * sz + cx * cz;
  const r12 = cx * sy * sz - sx * cz;
  const r20 = -sy;
  const r21 = sx * cy;
  const r22 = cx * cy;
  return [
    r00 * scale[0], r10 * scale[0], r20 * scale[0], 0,
    r01 * scale[1], r11 * scale[1], r21 * scale[1], 0,
    r02 * scale[2], r12 * scale[2], r22 * scale[2], 0,
    position[0], position[1], position[2], 1,
  ];
}

function applyMatrix(m: Mat4, p: Vec3): Vec3 {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}

/** World matrices for every object, following the parent chain. */
export function worldMatrices(scene: Scene): Map<string, Mat4> {
  const byId = new Map(scene.objects.map((o) => [o.id, o]));
  const cache = new Map<string, Mat4>();
  const compute = (object: SceneObject, depth = 0): Mat4 => {
    const cached = cache.get(object.id);
    if (cached) return cached;
    const local = trs(object.position, object.rotation, object.scale);
    const parent = object.parentId ? byId.get(object.parentId) : null;
    const world = parent && depth < 12 ? multiply(compute(parent, depth + 1), local) : local;
    cache.set(object.id, world);
    return world;
  };
  for (const object of scene.objects) compute(object);
  return cache;
}

type MeshPiece = { name: string; positions: Float32Array; normals: Float32Array; indices: Uint32Array; color: string };

export function scenePieces(scene: Scene): MeshPiece[] {
  const matrices = worldMatrices(scene);
  const pieces: MeshPiece[] = [];
  for (const object of scene.objects) {
    if (object.primitive === 'group') continue;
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
    const matrix = matrices.get(object.id) ?? trs(object.position, object.rotation, object.scale);
    const positions = new Float32Array(geometry.positions.length);
    const normals = new Float32Array(geometry.normals.length);
    for (let i = 0; i < geometry.positions.length; i += 3) {
      const p = applyMatrix(matrix, [geometry.positions[i], geometry.positions[i + 1], geometry.positions[i + 2]]);
      positions[i] = p[0];
      positions[i + 1] = p[1];
      positions[i + 2] = p[2];
      const n: Vec3 = [geometry.normals[i], geometry.normals[i + 1], geometry.normals[i + 2]];
      const rotated: Vec3 = [
        matrix[0] * n[0] + matrix[4] * n[1] + matrix[8] * n[2],
        matrix[1] * n[0] + matrix[5] * n[1] + matrix[9] * n[2],
        matrix[2] * n[0] + matrix[6] * n[1] + matrix[10] * n[2],
      ];
      const len = Math.hypot(rotated[0], rotated[1], rotated[2]) || 1;
      normals[i] = rotated[0] / len;
      normals[i + 1] = rotated[1] / len;
      normals[i + 2] = rotated[2] / len;
    }
    pieces.push({ name: object.name, positions, normals, indices: geometry.indices, color: object.material.color });
  }
  return pieces;
}

export function exportOBJ(scene: Scene): string {
  const lines: string[] = [`# ${scene.name} — Agent 3D Studio`, `# ${scene.objects.length} objects`];
  let offset = 1;
  for (const piece of scenePieces(scene)) {
    lines.push(`o ${piece.name.replace(/\s+/g, '_')}`);
    for (let i = 0; i < piece.positions.length; i += 3) {
      lines.push(`v ${piece.positions[i].toFixed(5)} ${piece.positions[i + 1].toFixed(5)} ${piece.positions[i + 2].toFixed(5)}`);
    }
    for (let i = 0; i < piece.normals.length; i += 3) {
      lines.push(`vn ${piece.normals[i].toFixed(5)} ${piece.normals[i + 1].toFixed(5)} ${piece.normals[i + 2].toFixed(5)}`);
    }
    for (let i = 0; i < piece.indices.length; i += 3) {
      const a = piece.indices[i] + offset;
      const b = piece.indices[i + 1] + offset;
      const c = piece.indices[i + 2] + offset;
      lines.push(`f ${a}//${a} ${b}//${b} ${c}//${c}`);
    }
    offset += piece.positions.length / 3;
  }
  return lines.join('\n');
}

/** Binary STL (little-endian). */
export function exportSTL(scene: Scene, name = 'scene'): Uint8Array {
  const pieces = scenePieces(scene);
  let triangles = 0;
  for (const piece of pieces) triangles += piece.indices.length / 3;
  const buffer = new ArrayBuffer(84 + triangles * 50);
  const view = new DataView(buffer);
  const header = new TextEncoder().encode(`Agent 3D Studio ${name}`.slice(0, 80));
  new Uint8Array(buffer).set(header, 0);
  view.setUint32(80, triangles, true);
  let offset = 84;
  for (const piece of pieces) {
    for (let i = 0; i < piece.indices.length; i += 3) {
      const ia = piece.indices[i] * 3;
      const ib = piece.indices[i + 1] * 3;
      const ic = piece.indices[i + 2] * 3;
      const a: Vec3 = [piece.positions[ia], piece.positions[ia + 1], piece.positions[ia + 2]];
      const b: Vec3 = [piece.positions[ib], piece.positions[ib + 1], piece.positions[ib + 2]];
      const c: Vec3 = [piece.positions[ic], piece.positions[ic + 1], piece.positions[ic + 2]];
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const nx = e1[1] * e2[2] - e1[2] * e2[1];
      const ny = e1[2] * e2[0] - e1[0] * e2[2];
      const nz = e1[0] * e2[1] - e1[1] * e2[0];
      const len = Math.hypot(nx, ny, nz) || 1;
      view.setFloat32(offset, nx / len, true);
      view.setFloat32(offset + 4, ny / len, true);
      view.setFloat32(offset + 8, nz / len, true);
      for (const vertex of [a, b, c]) {
        view.setFloat32(offset + 12, vertex[0], true);
        view.setFloat32(offset + 16, vertex[1], true);
        view.setFloat32(offset + 20, vertex[2], true);
        offset += 12;
      }
      view.setUint16(offset, 0, true);
      offset += 2;
    }
  }
  return new Uint8Array(buffer);
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Minimal store-only ZIP (no compression), 64-byte aligned for USDZ. */
function zipStore(files: { name: string; data: Uint8Array }[]): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const encoder = new TextEncoder();
  for (const file of files) {
    while (offset % 64 !== 0) {
      parts.push(new Uint8Array([0]));
      offset += 1;
    }
    const nameBytes = encoder.encode(file.name);
    const crc = crc32(file.data);
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, file.data.length, true);
    lv.setUint32(22, file.data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);
    parts.push(local, file.data);
    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, file.data.length, true);
    cv.setUint32(24, file.data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);
    central.push(cd);
    offset += local.length + file.data.length;
  }
  const centralOffset = offset;
  let centralSize = 0;
  for (const cd of central) {
    parts.push(cd);
    centralSize += cd.length;
    offset += cd.length;
  }
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, centralOffset, true);
  parts.push(end);
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const part of parts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}

/** USDZ (uncompressed zip with an ASCII USD layer) — openable in AR Quick Look. */
export function exportUSDZ(scene: Scene): { name: string; data: Uint8Array<ArrayBuffer> } {
  const meshes: string[] = [];
  let index = 0;
  for (const piece of scenePieces(scene)) {
    const points: string[] = [];
    for (let i = 0; i < piece.positions.length; i += 3) {
      points.push(`(${piece.positions[i].toFixed(4)}, ${piece.positions[i + 1].toFixed(4)}, ${piece.positions[i + 2].toFixed(4)})`);
    }
    const counts: string[] = [];
    for (let i = 0; i < piece.indices.length; i += 3) counts.push('3');
    const faces = Array.from(piece.indices).join(', ');
    const color = piece.color.replace('#', '');
    const r = parseInt(color.slice(0, 2), 16) / 255 || 0.8;
    const g = parseInt(color.slice(2, 4), 16) / 255 || 0.8;
    const b = parseInt(color.slice(4, 6), 16) / 255 || 0.8;
    meshes.push(`    def Mesh "mesh_${index}"
    {
        int[] faceVertexCounts = [${counts.join(', ')}]
        int[] faceVertexIndices = [${faces}]
        point3f[] points = [${points.join(', ')}]
        color3f[] primvars:displayColor = [(${r.toFixed(3)}, ${g.toFixed(3)}, ${b.toFixed(3)})] (
            interpolation = "constant"
        )
    }`);
    index += 1;
  }
  const usda = `#usda 1.0
(
    defaultPrim = "Root"
    metersPerUnit = 1
    upAxis = "Y"
)

def Xform "Root"
{
${meshes.join('\n')}
}
`;
  return {
    name: `${scene.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'scene'}.usdz`,
    data: zipStore([{ name: 'scene.usda', data: new TextEncoder().encode(usda) }]),
  };
}

/* ---------------------------------------------------------------- stats */

export type SceneStats = {
  objects: number;
  meshes: number;
  triangles: number;
  vertices: number;
  lights: number;
  clips: number;
  tracks: number;
  particles: number;
  textures: number;
  materials: number;
  heavy: boolean;
  warnings: string[];
};

export function sceneStats(scene: Scene): SceneStats {
  let triangles = 0;
  let vertices = 0;
  let meshes = 0;
  const materials = new Set<string>();
  let textures = 0;
  for (const object of scene.objects) {
    materials.add(JSON.stringify(object.material));
    if (object.material.mapAssetId || object.material.procedural) textures += 1;
    if (object.primitive === 'group') continue;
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
    meshes += 1;
    triangles += geometry.indices.length / 3;
    vertices += geometry.positions.length / 3;
  }
  const warnings: string[] = [];
  if (triangles > 150000) warnings.push(`High triangle count (${Math.round(triangles / 1000)}k) — phones may drop frames.`);
  if (triangles > 400000) warnings.push('Very heavy scene (400k+ triangles): use fewer segments or lower detail.');
  if (scene.objects.length > 300) warnings.push('300+ objects: consider grouping or merging parts.');
  if (scene.particles.reduce((sum, p) => sum + p.count, 0) > 20000) warnings.push('20k+ particles is heavy on mobile.');
  if (scene.lights.filter((l) => l.castShadow).length > 3) warnings.push('More than 3 shadow-casting lights slows the renderer.');
  if (scene.clips.length > 12) warnings.push('Many clips: the timeline may get busy.');
  return {
    objects: scene.objects.length,
    meshes,
    triangles: Math.round(triangles),
    vertices: Math.round(vertices),
    lights: scene.lights.length,
    clips: scene.clips.length,
    tracks: scene.clips.reduce((sum, clip) => sum + clip.tracks.length, 0),
    particles: scene.particles.reduce((sum, p) => sum + p.count, 0),
    textures,
    materials: materials.size,
    heavy: triangles > 150000 || scene.particles.reduce((sum, p) => sum + p.count, 0) > 20000,
    warnings,
  };
}

/* ----------------------------------------------------------------- diff */

export type SceneDiff = {
  objectsAdded: string[];
  objectsRemoved: string[];
  objectsChanged: string[];
  changes: { object: string; fields: string[] }[];
  /** everything that is not a plain object transform */
  animation: string[];
  clips: string[];
  lights: string[];
  particles: string[];
  audio: string[];
  settings: string[];
  skeletons: string[];
  total: number;
};

export function diffScenes(before: Scene, after: Scene): SceneDiff {
  const beforeMap = new Map(before.objects.map((o) => [o.id, o]));
  const afterMap = new Map(after.objects.map((o) => [o.id, o]));
  const objectsAdded = after.objects.filter((o) => !beforeMap.has(o.id)).map((o) => o.name);
  const objectsRemoved = before.objects.filter((o) => !afterMap.has(o.id)).map((o) => o.name);
  const changes: { object: string; fields: string[] }[] = [];
  for (const object of after.objects) {
    const previous = beforeMap.get(object.id);
    if (!previous) continue;
    const fields: string[] = [];
    if (JSON.stringify(previous.position) !== JSON.stringify(object.position)) fields.push('position');
    if (JSON.stringify(previous.rotation) !== JSON.stringify(object.rotation)) fields.push('rotation');
    if (JSON.stringify(previous.scale) !== JSON.stringify(object.scale)) fields.push('scale');
    if (JSON.stringify(previous.material) !== JSON.stringify(object.material)) fields.push('material');
    if (previous.name !== object.name) fields.push('name');
    if (previous.visible !== object.visible) fields.push('visible');
    if ((previous.text?.value ?? '') !== (object.text?.value ?? '')) fields.push('text');
    if (fields.length) changes.push({ object: object.name, fields });
  }
  const animation: string[] = [];
  const clips: string[] = [];
  const beforeClips = new Map(before.clips.map((clip) => [clip.id, clip]));
  const afterClips = new Map(after.clips.map((clip) => [clip.id, clip]));
  for (const clip of after.clips) {
    const previous = beforeClips.get(clip.id);
    if (!previous) {
      clips.push(`added clip "${clip.name}" (${clip.tracks.length} tracks, ${clip.duration}s)`);
      animation.push(`+${clip.tracks.length} tracks in "${clip.name}"`);
      continue;
    }
    if (previous.name !== clip.name) clips.push(`renamed clip "${previous.name}" -> "${clip.name}"`);
    if (previous.duration !== clip.duration) clips.push(`clip "${clip.name}" duration ${previous.duration}s -> ${clip.duration}s`);
    if (previous.loop !== clip.loop) clips.push(`clip "${clip.name}" loop -> ${clip.loop}`);
    const trackKey = (t: { objectId: string; property: string }) => `${t.objectId}:${t.property}`;
    const previousTracks = new Map(previous.tracks.map((track) => [trackKey(track), track]));
    for (const track of clip.tracks) {
      const before2 = previousTracks.get(trackKey(track));
      if (!before2) {
        animation.push(`+${track.property} track on ${track.objectId} (${track.keyframes.length} keys)`);
        continue;
      }
      if (JSON.stringify(before2.keyframes) !== JSON.stringify(track.keyframes)) {
        animation.push(`~${track.property} track on ${track.objectId} (${before2.keyframes.length} -> ${track.keyframes.length} keys)`);
      }
      previousTracks.delete(trackKey(track));
    }
    for (const [key] of previousTracks) animation.push(`-${key.split(':')[1]} track on ${key.split(':')[0]}`);
  }
  for (const clip of before.clips) if (!afterClips.has(clip.id)) clips.push(`removed clip "${clip.name}"`);

  const pack = <T>(value: T) => JSON.stringify(value);
  const lights: string[] = [];
  const beforeLights = new Map(before.lights.map((light) => [light.id, light]));
  const afterLights = new Map(after.lights.map((light) => [light.id, light]));
  for (const light of after.lights) {
    const previous = beforeLights.get(light.id);
    if (!previous) lights.push(`added ${light.type} light "${light.name}"`);
    else if (pack(previous) !== pack(light)) lights.push(`changed light "${light.name}"`);
  }
  for (const light of before.lights) if (!afterLights.has(light.id)) lights.push(`removed light "${light.name}"`);

  const particles: string[] = [];
  const beforeParticles = new Map(before.particles.map((system) => [system.id, system]));
  const afterParticles = new Map(after.particles.map((system) => [system.id, system]));
  for (const system of after.particles) {
    const previous = beforeParticles.get(system.id);
    if (!previous) particles.push(`added particle system (${system.count})`);
    else if (pack(previous) !== pack(system)) particles.push('changed particle system');
  }
  for (const system of before.particles) if (!afterParticles.has(system.id)) particles.push('removed particle system');

  const audio: string[] = [];
  const beforeAudio = new Map(before.audio.map((track) => [track.id, track]));
  const afterAudio = new Map(after.audio.map((track) => [track.id, track]));
  for (const track of after.audio) {
    const previous = beforeAudio.get(track.id);
    if (!previous) audio.push(`added audio "${track.name ?? track.id}"`);
    else if (pack(previous) !== pack(track)) audio.push(`changed audio "${track.name ?? track.id}"`);
  }
  for (const track of before.audio) if (!afterAudio.has(track.id)) audio.push(`removed audio "${track.name ?? track.id}"`);
  if (before.events.length !== after.events.length) audio.push(`events ${before.events.length} -> ${after.events.length}`);

  const settings: string[] = [];
  const compare = <T>(label: string, a: T, b: T) => {
    if (pack(a) !== pack(b)) settings.push(label);
  };
  compare('environment', before.settings.environment, after.settings.environment);
  compare('fog', before.settings.fog, after.settings.fog);
  compare('background', before.settings.background, after.settings.background);
  compare('HDRI', before.hdri, after.hdri);
  compare('post effects', before.post, after.post);
  compare('quality', before.quality, after.quality);
  compare('camera', before.camera, after.camera);
  compare('physics', before.physics, after.physics);
  compare('scene name', before.name, after.name);
  compare('comments', before.comments.length, after.comments.length);
  compare('animation states', before.states.length, after.states.length);

  const skeletons: string[] = [];
  const beforeBones = before.skeletons.reduce((sum, skeleton) => sum + skeleton.bones.length, 0);
  const afterBones = after.skeletons.reduce((sum, skeleton) => sum + skeleton.bones.length, 0);
  if (before.skeletons.length !== after.skeletons.length || beforeBones !== afterBones) {
    skeletons.push(`skeletons ${before.skeletons.length} -> ${after.skeletons.length}, bones ${beforeBones} -> ${afterBones}`);
  }

  const total =
    objectsAdded.length +
    objectsRemoved.length +
    changes.reduce((sum, change) => sum + change.fields.length, 0) +
    animation.length +
    clips.length +
    lights.length +
    particles.length +
    audio.length +
    settings.length +
    skeletons.length;
  return {
    objectsAdded,
    objectsRemoved,
    objectsChanged: changes.map((c) => c.object),
    changes,
    animation,
    clips,
    lights,
    particles,
    audio,
    settings,
    skeletons,
    total,
  };
}

/* --------------------------------------------------------------- morphs */

/** Applies a morph name/weight to an object's morph targets. */
export function morphWeights(object: SceneObject, value: KeyframeValueLike): number[] {
  const targets = object.morphs ?? [];
  if (!targets.length) return [];
  if (typeof value === 'string') {
    const index = targets.findIndex((t) => t.name === value);
    if (index === -1) return targets.map(() => 0);
    return targets.map((_, i) => (i === index ? 1 : 0));
  }
  const weight = Math.max(0, Math.min(1, Number(value) || 0));
  return [weight];
}

type KeyframeValueLike = string | number;

/** Morph displacement for a single vertex, used by viewers and exporters. */
export function morphOffset(object: SceneObject, weights: number[], vertexIndex: number): Vec3 {
  const offset: Vec3 = [0, 0, 0];
  (object.morphs ?? []).forEach((target, i) => {
    const weight = weights[i] ?? 0;
    if (!weight || !target.delta) return;
    const delta = target.delta[vertexIndex];
    if (!delta) return;
    offset[0] += delta[0] * weight;
    offset[1] += delta[1] * weight;
    offset[2] += delta[2] * weight;
  });
  return offset;
}

/* -------------------------------------------------------------- helpers */

export function trackValueAt(track: Clip['tracks'][number], time: number): KeyframeValueLike | Vec3 | null {
  const value = sampleTrack(track as never, time);
  return value as KeyframeValueLike | Vec3 | null;
}

export function keyframeSummary(clip: Clip): { clip: string; tracks: number; keys: number } {
  return {
    clip: clip.name,
    tracks: clip.tracks.length,
    keys: clip.tracks.reduce((sum, t) => sum + t.keyframes.length, 0),
  };
}

export function keysFor(property: TrackProperty, keys: Keyframe[]): KeyframeInput[] {
  return keys.map((k) => ({ time: k.time, value: k.value as never, easing: k.easing }));
}


/**
 * Bakes many placements of the same parts into one mesh — instancing without
 * thousands of scene nodes. Twelve library trees become one draw call.
 */
export function mergeInputs(
  parts: ObjectInput[],
  placements: { position: Vec3; rotation: Vec3; scale: Vec3 }[],
): CustomMesh {
  const vertices: Vec3[] = [];
  const indices: Vec3[] = [];
  const walk = (input: ObjectInput, parent: Mat4) => {
    const geometry = geometryFor({
      primitive: input.primitive,
      params: input.params,
      path: input.path,
      profile: input.profile,
      mesh: input.mesh,
      bevel: input.bevel,
      text: input.text,
    } as never);
    const world = multiply(
      parent,
      trs(
        (input.position ?? [0, 0, 0]) as Vec3,
        (input.rotation ?? [0, 0, 0]) as Vec3,
        (input.scale ?? [1, 1, 1]) as Vec3,
      ),
    );
    if (geometry) {
      const base = vertices.length;
      for (let i = 0; i < geometry.positions.length; i += 3) {
        vertices.push(
          applyMatrix(world, [geometry.positions[i], geometry.positions[i + 1], geometry.positions[i + 2]]),
        );
      }
      for (let i = 0; i < geometry.indices.length; i += 3) {
        indices.push([base + geometry.indices[i], base + geometry.indices[i + 1], base + geometry.indices[i + 2]]);
      }
    }
    for (const child of input.children ?? []) walk(child, world);
  };
  const root = trs([0, 0, 0] as Vec3, [0, 0, 0] as Vec3, [1, 1, 1] as Vec3);
  for (const placement of placements) {
    walk(
      { primitive: 'group', children: parts, position: placement.position, rotation: placement.rotation, scale: placement.scale },
      root,
    );
  }
  return { vertices, indices };
}

export function textMeshFor(value: string, size = 0.5, depth = 0.12): CustomMesh {
  return buildTextMesh({ value, size, depth, bevel: 0, wrap: 0 });
}
