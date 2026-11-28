import type { Vec3 } from './types';

/** Triangle-mesh editing operations: subdivide, smooth, decimate, extrude, cut. */

export type TriMesh = { vertices: Vec3[]; indices: Vec3[] };

/** One level of midpoint subdivision: every triangle becomes four. */
export function subdivideMesh(mesh: TriMesh): TriMesh {
  const vertices = mesh.vertices.map((vertex) => [...vertex] as Vec3);
  const indices: Vec3[] = [];
  const cache = new Map<string, number>();
  const midpoint = (a: number, b: number): number => {
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    const found = cache.get(key);
    if (found !== undefined) return found;
    const va = vertices[a];
    const vb = vertices[b];
    const index = vertices.length;
    vertices.push([(va[0] + vb[0]) / 2, (va[1] + vb[1]) / 2, (va[2] + vb[2]) / 2]);
    cache.set(key, index);
    return index;
  };
  for (const face of mesh.indices) {
    const [a, b, c] = face;
    const ab = midpoint(a, b);
    const bc = midpoint(b, c);
    const ca = midpoint(c, a);
    indices.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
  }
  return { vertices, indices };
}

/** Laplacian smoothing over the edge graph. */
export function smoothMesh(mesh: TriMesh, iterations = 3, strength = 0.5): TriMesh {
  let vertices = mesh.vertices.map((vertex) => [...vertex] as Vec3);
  const neighbours: number[][] = vertices.map(() => []);
  for (const face of mesh.indices) {
    for (let i = 0; i < 3; i += 1) {
      const a = face[i];
      const b = face[(i + 1) % 3];
      neighbours[a].push(b);
      neighbours[b].push(a);
    }
  }
  for (let pass = 0; pass < iterations; pass += 1) {
    vertices = vertices.map((vertex, index) => {
      const list = neighbours[index];
      if (!list.length) return vertex;
      const average: Vec3 = [0, 0, 0];
      for (const other of list) {
        average[0] += vertices[other][0];
        average[1] += vertices[other][1];
        average[2] += vertices[other][2];
      }
      average[0] /= list.length;
      average[1] /= list.length;
      average[2] /= list.length;
      return [
        vertex[0] + (average[0] - vertex[0]) * strength,
        vertex[1] + (average[1] - vertex[1]) * strength,
        vertex[2] + (average[2] - vertex[2]) * strength,
      ] as Vec3;
    });
  }
  return { vertices, indices: mesh.indices };
}

/** Vertex clustering decimation: snap vertices to a grid, merge, drop degenerate triangles. */
export function simplifyMesh(mesh: TriMesh, ratio = 0.5): TriMesh {
  if (!mesh.vertices.length) return mesh;
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const vertex of mesh.vertices) {
    for (let axis = 0; axis < 3; axis += 1) {
      min[axis] = Math.min(min[axis], vertex[axis]);
      max[axis] = Math.max(max[axis], vertex[axis]);
    }
  }
  const size = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) || 1;
  const cell = (size / Math.max(2, Math.round(Math.cbrt(mesh.vertices.length * Math.max(0.02, ratio)) * 2))) || 0.01;
  const clusters = new Map<string, { sum: Vec3; count: number }>();
  const lookup = new Map<number, string>();
  mesh.vertices.forEach((vertex, index) => {
    const key = `${Math.round(vertex[0] / cell)}:${Math.round(vertex[1] / cell)}:${Math.round(vertex[2] / cell)}`;
    lookup.set(index, key);
    const entry = clusters.get(key);
    if (entry) {
      entry.sum[0] += vertex[0];
      entry.sum[1] += vertex[1];
      entry.sum[2] += vertex[2];
      entry.count += 1;
    } else {
      clusters.set(key, { sum: [...vertex] as Vec3, count: 1 });
    }
  });
  const order: string[] = [];
  const indexOf = new Map<string, number>();
  const vertices: Vec3[] = [];
  for (const [key, entry] of clusters) {
    indexOf.set(key, vertices.length);
    order.push(key);
    vertices.push([entry.sum[0] / entry.count, entry.sum[1] / entry.count, entry.sum[2] / entry.count]);
  }
  const indices: Vec3[] = [];
  for (const face of mesh.indices) {
    const a = indexOf.get(lookup.get(face[0]) ?? '') ?? 0;
    const b = indexOf.get(lookup.get(face[1]) ?? '') ?? 0;
    const c = indexOf.get(lookup.get(face[2]) ?? '') ?? 0;
    if (a === b || b === c || a === c) continue;
    indices.push([a, b, c]);
  }
  return { vertices, indices };
}

function faceNormal(mesh: TriMesh, face: Vec3): Vec3 {
  const [a, b, c] = [mesh.vertices[face[0]], mesh.vertices[face[1]], mesh.vertices[face[2]]];
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const length = Math.hypot(nx, ny, nz) || 1;
  return [nx / length, ny / length, nz / length];
}

/** Pushes the selected triangles along their normals and walls the gap. */
export function extrudeFaces(mesh: TriMesh, faces: number[], distance = 0.15): TriMesh {
  const vertices = mesh.vertices.map((vertex) => [...vertex] as Vec3);
  const indices: Vec3[] = [];
  const selected = new Set(faces.filter((index) => index >= 0 && index < mesh.indices.length));
  const offset = new Map<number, number[]>();
  for (const faceIndex of selected) {
    const face = mesh.indices[faceIndex];
    const normal = faceNormal(mesh, face);
    const moved: number[] = [];
    for (const vertexIndex of face) {
      const base = mesh.vertices[vertexIndex];
      const key = vertexIndex;
      let copies = offset.get(key);
      if (!copies) {
        copies = [];
        offset.set(key, copies);
      }
      const newIndex = vertices.length;
      vertices.push([
        base[0] + normal[0] * distance,
        base[1] + normal[1] * distance,
        base[2] + normal[2] * distance,
      ]);
      moved.push(newIndex);
    }
    indices.push([moved[0], moved[1], moved[2]]);
    // Side walls between the original ring and the raised ring.
    for (let i = 0; i < 3; i += 1) {
      const a = face[i];
      const b = face[(i + 1) % 3];
      const a2 = moved[i];
      const b2 = moved[(i + 1) % 3];
      indices.push([a, b, b2], [a, b2, a2]);
    }
  }
  for (let i = 0; i < mesh.indices.length; i += 1) {
    if (!selected.has(i)) indices.push(mesh.indices[i]);
  }
  return { vertices, indices };
}

/** Splits every triangle that crosses an axis-aligned plane (a loop cut). */
export function cutMesh(mesh: TriMesh, axis: 'x' | 'y' | 'z', at: number): TriMesh {
  const component = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
  const vertices = mesh.vertices.map((vertex) => [...vertex] as Vec3);
  const indices: Vec3[] = [];
  const lerp = (a: number, b: number): number => {
    const va = vertices[a];
    const vb = vertices[b];
    const da = va[component] - at;
    const db = vb[component] - at;
    const t = da / (da - db || 1e-6);
    const index = vertices.length;
    vertices.push([
      va[0] + (vb[0] - va[0]) * t,
      va[1] + (vb[1] - va[1]) * t,
      va[2] + (vb[2] - va[2]) * t,
    ]);
    return index;
  };
  for (const face of mesh.indices) {
    const d = face.map((index) => vertices[index][component] - at);
    const crossings = face.map((index, i) => (d[i] < 0) !== (d[(i + 1) % 3] < 0));
    if (crossings.every((value) => !value)) {
      indices.push(face);
      continue;
    }
    // Rotate the triangle so vertex 0 is on its own side.
    let rotation = 0;
    for (let i = 0; i < 3; i += 1) {
      const next = (i + 1) % 3;
      if ((d[i] < 0) !== (d[next] < 0) && (d[(i + 2) % 3] < 0) === (d[i] < 0)) rotation = i;
    }
    const a = face[rotation];
    const b = face[(rotation + 1) % 3];
    const c = face[(rotation + 2) % 3];
    const ab = lerp(a, b);
    const ac = lerp(a, c);
    indices.push([a, ab, ac], [ab, b, c], [ab, c, ac]);
  }
  return { vertices, indices };
}
