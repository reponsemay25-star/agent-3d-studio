import type { CustomMesh, Primitive, ShapeParams, TextSpec, Vec2, Vec3 } from './types';
import { bevelMesh } from './sdf';
import { buildTextMesh } from './text';

export type GeometryData = {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
};

export type ShapeSpec = {
  primitive: Primitive;
  params?: ShapeParams;
  path?: Vec3[];
  profile?: Vec2[];
  mesh?: CustomMesh;
  bevel?: number;
  text?: TextSpec;
};

type Buf = { p: number[]; n: number[]; uv: number[]; idx: number[] };
const TAU = Math.PI * 2;

function buf(): Buf {
  return { p: [], n: [], uv: [], idx: [] };
}

function vert(
  b: Buf,
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number,
  nz: number,
  u: number,
  v: number,
): number {
  b.p.push(x, y, z);
  b.n.push(nx, ny, nz);
  b.uv.push(u, v);
  return b.p.length / 3 - 1;
}

/**
 * Converts scratch buffers into typed arrays, optionally correcting triangle
 * winding against the analytic vertex normals so faces point outward.
 */
function finish(b: Buf, fixWinding: boolean): GeometryData {
  const idx = b.idx;
  if (fixWinding) {
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3;
      const c = idx[i + 1] * 3;
      const d = idx[i + 2] * 3;
      const e1x = b.p[c] - b.p[a];
      const e1y = b.p[c + 1] - b.p[a + 1];
      const e1z = b.p[c + 2] - b.p[a + 2];
      const e2x = b.p[d] - b.p[a];
      const e2y = b.p[d + 1] - b.p[a + 1];
      const e2z = b.p[d + 2] - b.p[a + 2];
      const fx = e1y * e2z - e1z * e2y;
      const fy = e1z * e2x - e1x * e2z;
      const fz = e1x * e2y - e1y * e2x;
      const nx = b.n[a] + b.n[c] + b.n[d];
      const ny = b.n[a + 1] + b.n[c + 1] + b.n[d + 1];
      const nz = b.n[a + 2] + b.n[c + 2] + b.n[d + 2];
      if (fx * nx + fy * ny + fz * nz < 0) {
        const t = idx[i + 1];
        idx[i + 1] = idx[i + 2];
        idx[i + 2] = t;
      }
    }
  }
  return {
    positions: new Float32Array(b.p),
    normals: new Float32Array(b.n),
    uvs: new Float32Array(b.uv),
    indices: new Uint32Array(idx),
  };
}

function box(width = 1, height = 1, depth = 1): GeometryData {
  const b = buf();
  const hx = width / 2;
  const hy = height / 2;
  const hz = depth / 2;
  const faces: { n: number[]; u: number[]; v: number[] }[] = [
    { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
    { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
    { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
    { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
    { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
    { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  ];
  for (const f of faces) {
    const start = b.p.length / 3;
    const corners: [number, number][] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    for (const [cu, cv] of corners) {
      vert(
        b,
        (f.n[0] + f.u[0] * cu + f.v[0] * cv) * hx,
        (f.n[1] + f.u[1] * cu + f.v[1] * cv) * hy,
        (f.n[2] + f.u[2] * cu + f.v[2] * cv) * hz,
        f.n[0],
        f.n[1],
        f.n[2],
        (cu + 1) / 2,
        (cv + 1) / 2,
      );
    }
    b.idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  return finish(b, true);
}

function sphere(radius = 0.5, segments = 32): GeometryData {
  const cols = Math.max(3, Math.round(segments));
  const rows = Math.max(4, Math.round(segments / 2));
  const b = buf();
  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    const phi = v * Math.PI;
    for (let j = 0; j <= cols; j++) {
      const u = j / cols;
      const theta = u * TAU;
      const nx = Math.sin(phi) * Math.cos(theta);
      const ny = Math.cos(phi);
      const nz = Math.sin(phi) * Math.sin(theta);
      vert(b, nx * radius, ny * radius, nz * radius, nx, ny, nz, u, 1 - v);
    }
  }
  const row = cols + 1;
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * row + j;
      b.idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  return finish(b, true);
}

function cylinder(rTop = 0.5, rBottom = 0.5, height = 1, segments = 32): GeometryData {
  const seg = Math.max(3, Math.round(segments));
  const b = buf();
  const hy = height / 2;
  const slope = (rBottom - rTop) / Math.max(height, 1e-6);
  const len = Math.hypot(1, slope);
  const nxz = 1 / len;
  const nyS = slope / len;
  const top: number[] = [];
  const bottom: number[] = [];
  for (let j = 0; j <= seg; j++) {
    const u = j / seg;
    const t = u * TAU;
    const c = Math.cos(t);
    const s = Math.sin(t);
    top.push(vert(b, c * rTop, hy, s * rTop, c * nxz, nyS, s * nxz, u, 1));
    bottom.push(vert(b, c * rBottom, -hy, s * rBottom, c * nxz, nyS, s * nxz, u, 0));
  }
  for (let j = 0; j < seg; j++) {
    b.idx.push(top[j], top[j + 1], bottom[j + 1], top[j], bottom[j + 1], bottom[j]);
  }
  if (rTop > 1e-4) {
    const center = vert(b, 0, hy, 0, 0, 1, 0, 0.5, 0.5);
    const ring: number[] = [];
    for (let j = 0; j <= seg; j++) {
      const t = (j / seg) * TAU;
      ring.push(vert(b, Math.cos(t) * rTop, hy, Math.sin(t) * rTop, 0, 1, 0, 0.5 + Math.cos(t) / 2, 0.5 + Math.sin(t) / 2));
    }
    for (let j = 0; j < seg; j++) b.idx.push(center, ring[j], ring[j + 1]);
  }
  if (rBottom > 1e-4) {
    const center = vert(b, 0, -hy, 0, 0, -1, 0, 0.5, 0.5);
    const ring: number[] = [];
    for (let j = 0; j <= seg; j++) {
      const t = (j / seg) * TAU;
      ring.push(vert(b, Math.cos(t) * rBottom, -hy, Math.sin(t) * rBottom, 0, -1, 0, 0.5 + Math.cos(t) / 2, 0.5 - Math.sin(t) / 2));
    }
    for (let j = 0; j < seg; j++) b.idx.push(center, ring[j], ring[j + 1]);
  }
  return finish(b, true);
}

function cone(radius = 0.5, height = 1, segments = 32): GeometryData {
  const seg = Math.max(3, Math.round(segments));
  const b = buf();
  const hy = height / 2;
  const len = Math.hypot(height, radius);
  const apex = vert(b, 0, hy, 0, 0, 1, 0, 0.5, 1);
  const base: number[] = [];
  const cap: number[] = [];
  for (let j = 0; j <= seg; j++) {
    const u = j / seg;
    const t = u * TAU;
    const c = Math.cos(t);
    const s = Math.sin(t);
    base.push(vert(b, c * radius, -hy, s * radius, (c * height) / len, radius / len, (s * height) / len, u, 0));
    cap.push(vert(b, c * radius, -hy, s * radius, 0, -1, 0, 0.5 + c / 2, 0.5 - s / 2));
  }
  for (let j = 0; j < seg; j++) b.idx.push(apex, base[j], base[j + 1]);
  const center = vert(b, 0, -hy, 0, 0, -1, 0, 0.5, 0.5);
  for (let j = 0; j < seg; j++) b.idx.push(center, cap[j], cap[j + 1]);
  return finish(b, true);
}

function torus(ringRadius = 0.35, tubeRadius = 0.15, radial = 24, tubular = 48): GeometryData {
  const b = buf();
  for (let i = 0; i <= radial; i++) {
    const v = (i / radial) * TAU;
    const cv = Math.cos(v);
    const sv = Math.sin(v);
    for (let j = 0; j <= tubular; j++) {
      const u = (j / tubular) * TAU;
      const cu = Math.cos(u);
      const su = Math.sin(u);
      vert(
        b,
        (ringRadius + tubeRadius * cv) * cu,
        tubeRadius * sv,
        (ringRadius + tubeRadius * cv) * su,
        cv * cu,
        sv,
        cv * su,
        j / tubular,
        i / radial,
      );
    }
  }
  const row = tubular + 1;
  for (let i = 0; i < radial; i++) {
    for (let j = 0; j < tubular; j++) {
      const a = i * row + j;
      b.idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  return finish(b, true);
}

function plane(width = 1, depth = 1): GeometryData {
  const b = buf();
  const hx = width / 2;
  const hz = depth / 2;
  vert(b, -hx, 0, hz, 0, 1, 0, 0, 1);
  vert(b, hx, 0, hz, 0, 1, 0, 1, 1);
  vert(b, hx, 0, -hz, 0, 1, 0, 1, 0);
  vert(b, -hx, 0, -hz, 0, 1, 0, 0, 0);
  b.idx.push(0, 1, 2, 0, 2, 3);
  return finish(b, false);
}

function capsule(radius = 0.35, length = 0.3, half = 8, cols = 28): GeometryData {
  const b = buf();
  const rings: { y: number; r: number; ny: number }[] = [];
  for (let i = 0; i <= half; i++) {
    const phi = (i / half) * (Math.PI / 2);
    rings.push({ y: length / 2 + radius * Math.cos(phi), r: radius * Math.sin(phi), ny: Math.cos(phi) });
  }
  for (let i = 0; i <= half; i++) {
    const phi = Math.PI / 2 + (i / half) * (Math.PI / 2);
    rings.push({ y: -length / 2 + radius * Math.cos(phi), r: radius * Math.sin(phi), ny: Math.cos(phi) });
  }
  for (let i = 0; i < rings.length; i++) {
    const ring = rings[i];
    const v = i / (rings.length - 1);
    for (let j = 0; j <= cols; j++) {
      const u = j / cols;
      const t = u * TAU;
      const c = Math.cos(t);
      const s = Math.sin(t);
      const horizontal = Math.sqrt(Math.max(0, 1 - ring.ny * ring.ny));
      vert(b, c * ring.r, ring.y, s * ring.r, c * horizontal, ring.ny, s * horizontal, u, 1 - v);
    }
  }
  const row = cols + 1;
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * row + j;
      b.idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  return finish(b, true);
}

function icosahedron(radius = 0.5): GeometryData {
  const t = (1 + Math.sqrt(5)) / 2;
  const raw: number[][] = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ];
  const norm = raw.map((v) => {
    const l = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / l, v[1] / l, v[2] / l];
  });
  const faces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  const b = buf();
  for (const f of faces) {
    const p = f.map((i) => norm[i].map((c) => c * radius));
    const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]];
    const e2 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const nl = Math.hypot(n[0], n[1], n[2]) || 1;
    const start = b.p.length / 3;
    for (let k = 0; k < 3; k++) {
      vert(b, p[k][0], p[k][1], p[k][2], n[0] / nl, n[1] / nl, n[2] / nl, k === 1 ? 1 : 0, k === 2 ? 1 : 0);
    }
    b.idx.push(start, start + 1, start + 2);
  }
  return finish(b, false);
}

/** Sweeps a circular profile along a polyline — pipes, cables, handles, arches. */
function tube(path: Vec3[], radius: number, radialSegments: number): GeometryData {
  const radial = Math.max(3, Math.round(radialSegments));
  const points = path.filter((p) => p.length === 3 && p.every((v) => Number.isFinite(v)));
  if (points.length < 2) return cylinder(radius, radius, 1, radial);
  const n = points.length;
  const tangents: Vec3[] = [];
  for (let i = 0; i < n; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(n - 1, i + 1)];
    const tx = next[0] - prev[0];
    const ty = next[1] - prev[1];
    const tz = next[2] - prev[2];
    const l = Math.hypot(tx, ty, tz) || 1;
    tangents.push([tx / l, ty / l, tz / l]);
  }
  let reference: Vec3 = Math.abs(tangents[0][1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const frames: { n: Vec3; bin: Vec3 }[] = [];
  for (let i = 0; i < n; i++) {
    const t = tangents[i];
    const d = reference[0] * t[0] + reference[1] * t[1] + reference[2] * t[2];
    let nx = reference[0] - t[0] * d;
    let ny = reference[1] - t[1] * d;
    let nz = reference[2] - t[2] * d;
    const nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-6) {
      nx = 1;
      ny = 0;
      nz = 0;
    } else {
      nx /= nl;
      ny /= nl;
      nz /= nl;
    }
    reference = [nx, ny, nz];
    const bin: Vec3 = [t[1] * nz - t[2] * ny, t[2] * nx - t[0] * nz, t[0] * ny - t[1] * nx];
    frames.push({ n: reference, bin });
  }
  const b = buf();
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const f = frames[i];
    for (let j = 0; j <= radial; j++) {
      const th = (j / radial) * TAU;
      const c = Math.cos(th);
      const s = Math.sin(th);
      const nx = f.n[0] * c + f.bin[0] * s;
      const ny = f.n[1] * c + f.bin[1] * s;
      const nz = f.n[2] * c + f.bin[2] * s;
      vert(b, p[0] + nx * radius, p[1] + ny * radius, p[2] + nz * radius, nx, ny, nz, j / radial, i / (n - 1));
    }
  }
  const row = radial + 1;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * row + j;
      b.idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  const capAt = (index: number, sign: number) => {
    const p = points[index];
    const t = tangents[index];
    const normal: Vec3 = [t[0] * sign, t[1] * sign, t[2] * sign];
    const center = vert(b, p[0], p[1], p[2], normal[0], normal[1], normal[2], 0.5, 0.5);
    const ring: number[] = [];
    for (let j = 0; j <= radial; j++) {
      const th = (j / radial) * TAU;
      const f = frames[index];
      const c = Math.cos(th);
      const s = Math.sin(th);
      const nx = f.n[0] * c + f.bin[0] * s;
      const ny = f.n[1] * c + f.bin[1] * s;
      const nz = f.n[2] * c + f.bin[2] * s;
      ring.push(
        vert(b, p[0] + nx * radius, p[1] + ny * radius, p[2] + nz * radius, normal[0], normal[1], normal[2], 0.5 + c / 2, 0.5 + s / 2),
      );
    }
    for (let j = 0; j < radial; j++) b.idx.push(center, ring[j], ring[j + 1]);
  };
  capAt(0, -1);
  capAt(n - 1, 1);
  return finish(b, true);
}

/** Revolves a [radius, y] profile around Y — vases, cups, wheels, bottles, domes. */
function lathe(profile: Vec2[], segments: number): GeometryData {
  const seg = Math.max(3, Math.round(segments));
  const pts = profile
    .filter((p) => p.length === 2 && p.every((v) => Number.isFinite(v)))
    .map((p) => [Math.max(0, p[0]), p[1]] as Vec2);
  if (pts.length < 2) return cylinder(0.4, 0.5, 1, seg);
  const b = buf();
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const nl = Math.hypot(dx, dy) || 1;
    const rad = dy / nl;
    const up = -dx / nl;
    for (let j = 0; j <= seg; j++) {
      const th = (j / seg) * TAU;
      const c = Math.cos(th);
      const s = Math.sin(th);
      vert(b, x * c, y, x * s, rad * c, up, rad * s, j / seg, i / (pts.length - 1));
    }
  }
  const row = seg + 1;
  for (let i = 0; i < pts.length - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * row + j;
      b.idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  return finish(b, true);
}

function signedArea(points: Vec2[]): number {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area / 2;
}

function pointInTriangle(p: Vec2, a: Vec2, b: Vec2, c: Vec2): boolean {
  const d1 = (p[0] - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (p[1] - b[1]);
  const d2 = (p[0] - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (p[1] - c[1]);
  const d3 = (p[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (p[1] - a[1]);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

/** Ear-clipping triangulation for simple polygons. */
function earClip(points: Vec2[]): [number, number, number][] {
  const n = points.length;
  const remaining = points.map((_, i) => i);
  const out: [number, number, number][] = [];
  let guard = 0;
  while (remaining.length > 3 && guard++ < n * n) {
    let clipped = false;
    for (let i = 0; i < remaining.length; i++) {
      const i0 = remaining[(i + remaining.length - 1) % remaining.length];
      const i1 = remaining[i];
      const i2 = remaining[(i + 1) % remaining.length];
      const a = points[i0];
      const b = points[i1];
      const c = points[i2];
      const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (cross <= 1e-9) continue;
      let contains = false;
      for (const j of remaining) {
        if (j === i0 || j === i1 || j === i2) continue;
        if (pointInTriangle(points[j], a, b, c)) {
          contains = true;
          break;
        }
      }
      if (contains) continue;
      out.push([i0, i1, i2]);
      remaining.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (remaining.length === 3) out.push([remaining[0], remaining[1], remaining[2]]);
  return out;
}

/** Extrudes an XY polygon along Z — flat panels, pillars, chassis, wings, signs. */
function extrude(polygon: Vec2[], depth: number): GeometryData {
  const pts = polygon
    .filter((p) => p.length === 2 && p.every((v) => Number.isFinite(v)))
    .map((p) => [p[0], p[1]] as Vec2);
  if (pts.length < 3) return box(1, 1, Math.max(0.05, depth));
  if (signedArea(pts) < 0) pts.reverse();
  const tris = earClip(pts);
  if (!tris.length) return box(1, 1, Math.max(0.05, depth));
  const hz = Math.max(0.005, depth) / 2;
  const b = buf();
  const minX = Math.min(...pts.map((p) => p[0]));
  const maxX = Math.max(...pts.map((p) => p[0]));
  const minY = Math.min(...pts.map((p) => p[1]));
  const maxY = Math.max(...pts.map((p) => p[1]));
  const su = Math.max(1e-6, maxX - minX);
  const sv = Math.max(1e-6, maxY - minY);
  const front: number[] = [];
  const back: number[] = [];
  for (const [x, y] of pts) {
    front.push(vert(b, x, y, hz, 0, 0, 1, (x - minX) / su, (y - minY) / sv));
    back.push(vert(b, x, y, -hz, 0, 0, -1, (x - minX) / su, (y - minY) / sv));
  }
  for (const [i, j, k] of tris) {
    b.idx.push(front[i], front[j], front[k]);
    b.idx.push(back[k], back[j], back[i]);
  }
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const l = Math.hypot(dx, dy) || 1;
    const nx = dy / l;
    const ny = -dx / l;
    const a0 = vert(b, p[0], p[1], hz, nx, ny, 0, 0, 1);
    const a1 = vert(b, q[0], q[1], hz, nx, ny, 0, 1, 1);
    const a2 = vert(b, q[0], q[1], -hz, nx, ny, 0, 1, 0);
    const a3 = vert(b, p[0], p[1], -hz, nx, ny, 0, 0, 0);
    b.idx.push(a0, a1, a2, a0, a2, a3);
  }
  return finish(b, true);
}

function custom(mesh?: CustomMesh): GeometryData {
  if (!mesh || mesh.vertices.length < 3 || !mesh.indices.length) return box(1, 1, 1);
  const b = buf();
  for (const v of mesh.vertices) vert(b, v[0], v[1], v[2], 0, 1, 0, 0, 0);
  for (const tri of mesh.indices) {
    const [ia, ib, ic] = tri;
    const A = mesh.vertices[ia];
    const B = mesh.vertices[ib];
    const C = mesh.vertices[ic];
    if (!A || !B || !C) continue;
    const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    const e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    for (const vi of [ia, ib, ic]) {
      b.n[vi * 3] = n[0] / l;
      b.n[vi * 3 + 1] = n[1] / l;
      b.n[vi * 3 + 2] = n[2] / l;
    }
    b.idx.push(ia, ib, ic);
  }
  return finish(b, false);
}

export function resolveParams(primitive: Primitive, raw: ShapeParams = {}): Required<ShapeParams> {
  const num = (value: unknown, fallback: number, lo: number, hi: number): number => {
    const n = typeof value === 'string' ? Number(value) : value;
    return typeof n === 'number' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
  };
  const r = raw as Record<string, unknown>;
  const radius = num(r.radius, primitive === 'torus' ? 0.35 : primitive === 'lathe' ? 0.5 : 0.5, 0.001, 50);
  return {
    width: num(r.width, 1, 0.001, 100),
    height: num(r.height, 1, 0.001, 100),
    depth: num(r.depth, primitive === 'extrude' ? 0.4 : 1, 0.001, 100),
    radius,
    radiusTop: num(r.radiusTop, radius, 0, 50),
    radiusBottom: num(r.radiusBottom, radius, 0, 50),
    tube: num(r.tube, primitive === 'tube' ? 0.08 : 0.15, 0.001, 20),
    segments: Math.round(num(r.segments, 32, 3, 160)),
    length: num(r.length, primitive === 'capsule' ? 0.3 : 1, 0.001, 50),
    detail: 0,
  };
}

const CACHE = new Map<string, GeometryData>();
const CACHE_LIMIT = 220;

export function geometryKey(spec: ShapeSpec): string {
  return JSON.stringify([
    spec.primitive,
    spec.params ?? null,
    spec.primitive === 'tube' ? spec.path ?? null : 0,
    spec.primitive === 'lathe' || spec.primitive === 'extrude' ? spec.profile ?? null : 0,
    spec.primitive === 'custom' ? spec.mesh ?? null : 0,
    spec.primitive === 'text' ? spec.text ?? null : 0,
    spec.bevel ?? 0,
  ]);
}

/** Returns null for objects that carry no geometry (groups). */
export function geometryFor(spec: ShapeSpec): GeometryData | null {
  if (spec.primitive === 'group') return null;
  const key = geometryKey(spec);
  const cached = CACHE.get(key);
  if (cached) return cached;

  const p = resolveParams(spec.primitive, spec.params);
  let data: GeometryData;

  if (spec.primitive === 'text') {
    data = custom(buildTextMesh(spec.text ?? { value: 'TEXT', size: 0.5, depth: 0.12, bevel: 0, wrap: 0 }));
  } else if (spec.bevel && spec.bevel > 0 && spec.primitive !== 'custom' && spec.primitive !== 'extrude' && spec.primitive !== 'lathe' && spec.primitive !== 'tube' && spec.primitive !== 'plane') {
    data = custom(bevelMesh(spec, spec.bevel, 26));
  } else switch (spec.primitive) {
    case 'box':
      data = box(p.width, p.height, p.depth);
      break;
    case 'sphere':
      data = sphere(p.radius, p.segments);
      break;
    case 'cylinder':
      data = cylinder(p.radiusTop, p.radiusBottom, p.height, p.segments);
      break;
    case 'cone':
      data = cone(p.radius, p.height, p.segments);
      break;
    case 'torus':
      data = torus(p.radius, p.tube, Math.max(6, Math.round(p.segments * 0.6)), Math.max(12, p.segments * 2));
      break;
    case 'plane':
      data = plane(p.width, p.depth);
      break;
    case 'capsule':
      data = capsule(p.radius, p.length, Math.max(4, Math.round(p.segments / 4)), p.segments);
      break;
    case 'icosahedron':
      data = icosahedron(p.radius);
      break;
    case 'tube':
      data = tube(spec.path ?? [], p.tube, p.segments);
      break;
    case 'lathe':
      data = lathe(spec.profile ?? [], p.segments);
      break;
    case 'extrude':
      data = extrude(spec.profile ?? [], p.depth);
      break;
    case 'custom':
      data = custom(spec.mesh);
      break;
    default:
      data = box(1, 1, 1);
  }

  if (CACHE.size > CACHE_LIMIT) CACHE.clear();
  CACHE.set(key, data);
  return data;
}
