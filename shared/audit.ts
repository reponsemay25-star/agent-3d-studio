import { geometryFor } from './geometry';
import { worldMatrices } from './features';
import type { Scene, Vec3 } from './types';

/** Geometry audits the agent can run on itself: fit, overlaps, animation health. */

export type Bounds = { min: Vec3; max: Vec3 };

const EPS = 0.01;

function localBounds(scene: Scene, objectId: string, matrices: Map<string, number[]>): Bounds | null {
  const object = scene.objects.find((entry) => entry.id === objectId);
  if (!object) return null;
  const geometry = geometryFor({
    primitive: object.primitive,
    params: object.params,
    path: object.path,
    profile: object.profile,
    mesh: object.mesh,
    bevel: object.bevel,
    text: object.text,
  } as never);
  if (!geometry) return null;
  const matrix = matrices.get(object.id);
  if (!matrix) return null;
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < geometry.positions.length; i += 3) {
    const x = geometry.positions[i];
    const y = geometry.positions[i + 1];
    const z = geometry.positions[i + 2];
    const wx = matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12];
    const wy = matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13];
    const wz = matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14];
    min[0] = Math.min(min[0], wx);
    min[1] = Math.min(min[1], wy);
    min[2] = Math.min(min[2], wz);
    max[0] = Math.max(max[0], wx);
    max[1] = Math.max(max[1], wy);
    max[2] = Math.max(max[2], wz);
  }
  if (!Number.isFinite(min[0])) return null;
  return { min, max };
}

function overlapVolume(a: Bounds, b: Bounds): number {
  const dx = Math.min(a.max[0], b.max[0]) - Math.max(a.min[0], b.min[0]);
  const dy = Math.min(a.max[1], b.max[1]) - Math.max(a.min[1], b.min[1]);
  const dz = Math.min(a.max[2], b.max[2]) - Math.max(a.min[2], b.min[2]);
  if (dx <= 0 || dy <= 0 || dz <= 0) return 0;
  return dx * dy * dz;
}

export function boundsReport(scene: Scene, options: { tolerance?: number; names?: string[] } = {}) {
  const tolerance = options.tolerance ?? 0.05;
  const matrices = worldMatrices(scene);
  const wanted = options.names?.map((name) => name.toLowerCase());
  const boxed = scene.objects
    .filter((object) => !wanted || wanted.includes(object.name.toLowerCase()) || wanted.includes(object.id))
    .map((object) => ({ object, bounds: localBounds(scene, object.id, matrices) }))
    .filter((entry): entry is { object: Scene['objects'][number]; bounds: Bounds } => entry.bounds !== null);

  const objects = boxed.map(({ object, bounds }) => ({
    name: object.name,
    id: object.id,
    min: bounds.min.map((value) => Math.round(value * 1000) / 1000),
    max: bounds.max.map((value) => Math.round(value * 1000) / 1000),
    size: [bounds.max[0] - bounds.min[0], bounds.max[1] - bounds.min[1], bounds.max[2] - bounds.min[2]].map(
      (value) => Math.round(value * 1000) / 1000,
    ),
    floorGap: Math.round((bounds.min[1] - 0) * 1000) / 1000,
    center: bounds.min.map((value, axis) => Math.round(((value + bounds.max[axis]) / 2) * 1000) / 1000),
  }));

  const overlaps: { a: string; b: string; volume: number }[] = [];
  for (let i = 0; i < boxed.length; i += 1) {
    for (let j = i + 1; j < boxed.length; j += 1) {
      const a = boxed[i];
      const b = boxed[j];
      if (a.object.parentId === b.object.id || b.object.parentId === a.object.id) continue;
      const volume = overlapVolume(a.bounds, b.bounds);
      if (volume > tolerance * tolerance * tolerance) {
        overlaps.push({ a: a.object.name, b: b.object.name, volume: Math.round(volume * 10000) / 10000 });
      }
    }
  }

  const overall = boxed.reduce(
    (acc, entry) => ({
      min: [Math.min(acc.min[0], entry.bounds.min[0]), Math.min(acc.min[1], entry.bounds.min[1]), Math.min(acc.min[2], entry.bounds.min[2])] as Vec3,
      max: [Math.max(acc.max[0], entry.bounds.max[0]), Math.max(acc.max[1], entry.bounds.max[1]), Math.max(acc.max[2], entry.bounds.max[2])] as Vec3,
    }),
    { min: [Infinity, Infinity, Infinity] as Vec3, max: [-Infinity, -Infinity, -Infinity] as Vec3 },
  );

  return {
    objects,
    count: objects.length,
    overlaps: overlaps.slice(0, 40),
    overlapCount: overlaps.length,
    scene: Number.isFinite(overall.min[0])
      ? {
          min: overall.min.map((v) => Math.round(v * 100) / 100),
          max: overall.max.map((v) => Math.round(v * 100) / 100),
          size: [overall.max[0] - overall.min[0], overall.max[1] - overall.min[1], overall.max[2] - overall.min[2]].map(
            (v) => Math.round(v * 100) / 100,
          ),
        }
      : null,
  };
}

export type SceneIssue = { kind: string; severity: 'error' | 'warning' | 'info'; message: string; object?: string };

export function sceneCheck(scene: Scene) {
  const issues: SceneIssue[] = [];
  const matrices = worldMatrices(scene);
  const ids = new Set(scene.objects.map((object) => object.id));

  for (const object of scene.objects) {
    const bounds = localBounds(scene, object.id, matrices);
    if (!bounds) continue;
    if (bounds.max[1] < -EPS) {
      issues.push({ kind: 'underground', severity: 'error', object: object.name, message: `${object.name} is completely below the floor (top at ${bounds.max[1].toFixed(2)}m).` });
    } else if (bounds.min[1] < -EPS) {
      issues.push({ kind: 'sunk', severity: 'warning', object: object.name, message: `${object.name} is sunk ${Math.abs(bounds.min[1]).toFixed(2)}m into the floor.` });
    }
    if (bounds.min[1] > 0.02 && !object.parentId) {
      issues.push({ kind: 'floating', severity: 'info', object: object.name, message: `${object.name} floats ${bounds.min[1].toFixed(2)}m above the floor.` });
    }
  }

  const report = boundsReport(scene, { tolerance: 0.08 });
  for (const entry of report.overlaps.slice(0, 10)) {
    issues.push({ kind: 'overlap', severity: 'info', object: entry.a, message: `${entry.a} and ${entry.b} overlap by ${entry.volume}m³.` });
  }

  for (const clip of scene.clips) {
    if (!clip.tracks.length) {
      issues.push({ kind: 'empty-clip', severity: 'warning', message: `Clip "${clip.name}" has no tracks.` });
    }
    for (const track of clip.tracks) {
      if (track.objectId !== '__camera' && !ids.has(track.objectId)) {
        issues.push({ kind: 'dangling-track', severity: 'error', message: `Clip "${clip.name}" animates ${track.objectId}, which no longer exists.` });
      }
      if (!track.keyframes.length) {
        issues.push({ kind: 'empty-track', severity: 'warning', message: `Clip "${clip.name}" has an empty ${track.property} track on ${track.objectId}.` });
      }
      if (clip.loop === 'repeat' && track.keyframes.length > 1) {
        const first = track.keyframes[0];
        const last = track.keyframes[track.keyframes.length - 1];
        const same = JSON.stringify(first.value) === JSON.stringify(last.value);
        if (!same && Math.abs(last.time - clip.duration) < 0.05) {
          issues.push({
            kind: 'no-return',
            severity: 'info',
            message: `Clip "${clip.name}" loops but ${track.property} on ${track.objectId} ends at a different value, so it jumps at the loop point.`,
          });
        }
      }
    }
  }

  const referenced = new Set<string>();
  for (const object of scene.objects) if (object.material.mapAssetId) referenced.add(object.material.mapAssetId);
  for (const track of scene.audio) if (track.assetId) referenced.add(track.assetId);

  return {
    ok: !issues.some((issue) => issue.severity === 'error'),
    issues,
    counts: {
      errors: issues.filter((issue) => issue.severity === 'error').length,
      warnings: issues.filter((issue) => issue.severity === 'warning').length,
      notes: issues.filter((issue) => issue.severity === 'info').length,
    },
    assetReferences: referenced.size,
    objects: scene.objects.length,
    clips: scene.clips.length,
  };
}

export function meshStats(mesh: { vertices: unknown[]; indices: unknown[] }) {
  return { vertices: mesh.vertices.length, triangles: mesh.indices.length };
}
