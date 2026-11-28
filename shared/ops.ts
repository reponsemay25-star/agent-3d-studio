import { normalizeHex } from './color';
import { resolveParams } from './geometry';
import { DEFAULT_COMPOSITE, newLayer2D } from './layers2d';
import {
  DEFAULT_CAMERA,
  DEFAULT_LIGHT,
  DEFAULT_MATERIAL,
  DEFAULT_PHYSICS,
  DEFAULT_POST,
  DEFAULT_QUALITY,
  DEFAULT_SETTINGS,
  EASINGS,
  ENVIRONMENTS,
  HDRI_PRESETS,
  LIGHT_TYPES,
  PRIMITIVES,
  PROCEDURAL_TEXTURES,
  SHADERS,
  TRACK_PROPERTIES,
  type Clip,
  type Keyframe,
  type KeyframeValue,
  type LightInput,
  type Material,
  type ObjectInput,
  type ObjectPatch,
  type Op,
  type Scene,
  type SceneLight,
  type SceneObject,
  type SceneSettings,
  type QualitySettings,
  type TextSpec,
  type MorphTarget,
  type Skeleton,
  type AnimationState,
  type ParticleSystem,
  type AudioTrack,
  type TimelineEvent,
  type SceneComment,
  type HdriPreset,
  type Layer2D,
  type CompositeSettings,
  type Track,
  type TrackProperty,
  type Vec2,
  type Vec3,
} from './types';

export class OpError extends Error {}

export const LIMITS = {
  objects: 500,
  clips: 24,
  clipSeconds: 120,
  keysPerTrack: 300,
  customVertices: 20000,
  customTriangles: 12000,
  childrenPerObject: 80,
  treeDepth: 5,
  lights: 16,
  pathPoints: 256,
  profilePoints: 256,
};

let idCounter = 0;
export function newId(prefix: string): string {
  idCounter = (idCounter + 1) % 1296;
  return `${prefix}${Math.random().toString(36).slice(2, 7)}${idCounter.toString(36)}`;
}

function num(value: unknown, fallback = 0): number {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

function vec(value: unknown, fallback: Vec3): Vec3 {
  if (!Array.isArray(value) || value.length !== 3) return fallback;
  return [num(value[0], fallback[0]), num(value[1], fallback[1]), num(value[2], fallback[2])];
}

function vec2(value: unknown, fallback: Vec2): Vec2 {
  if (!Array.isArray(value) || value.length !== 2) return fallback;
  return [num(value[0], fallback[0]), num(value[1], fallback[1])];
}

function cleanName(value: unknown, fallback: string): string {
  const s = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  return (s || fallback).slice(0, 64);
}

function materialFrom(input: Record<string, unknown>): Material {
  const shader = typeof input.shader === 'string' && SHADERS.includes(input.shader as never)
    ? (input.shader as Material['shader'])
    : DEFAULT_MATERIAL.shader;
  return {
    color: normalizeHex(input.color, DEFAULT_MATERIAL.color),
    metalness: clamp(num(input.metalness, DEFAULT_MATERIAL.metalness), 0, 1),
    roughness: clamp(num(input.roughness, DEFAULT_MATERIAL.roughness), 0, 1),
    emissive: normalizeHex(input.emissive, DEFAULT_MATERIAL.emissive),
    emissiveIntensity: clamp(num(input.emissiveIntensity, DEFAULT_MATERIAL.emissiveIntensity), 0, 8),
    opacity: clamp(num(input.opacity, DEFAULT_MATERIAL.opacity), 0, 1),
    flatShading: input.flatShading === undefined ? DEFAULT_MATERIAL.flatShading : Boolean(input.flatShading),
    wireframe: input.wireframe === undefined ? DEFAULT_MATERIAL.wireframe : Boolean(input.wireframe),
    shader,
    transmission: clamp(num(input.transmission, DEFAULT_MATERIAL.transmission), 0, 1),
    thickness: clamp(num(input.thickness, DEFAULT_MATERIAL.thickness), 0, 20),
    ior: clamp(num(input.ior, DEFAULT_MATERIAL.ior), 1, 2.5),
    clearcoat: clamp(num(input.clearcoat, DEFAULT_MATERIAL.clearcoat), 0, 1),
    envMapIntensity: clamp(num(input.envMapIntensity, DEFAULT_MATERIAL.envMapIntensity), 0, 5),
    mapAssetId: typeof input.mapAssetId === 'string' && input.mapAssetId ? input.mapAssetId.slice(0, 64) : null,
    mapRepeat: clamp(num(input.mapRepeat, DEFAULT_MATERIAL.mapRepeat), 0.1, 64),
    procedural:
      typeof input.procedural === 'string' && PROCEDURAL_TEXTURES.includes(input.procedural as never)
        ? (input.procedural as Material['procedural'])
        : null,
  };
}

function patchMaterial(base: Material, patch: Partial<Material>): Material {
  return materialFrom({ ...base, ...patch } as Record<string, unknown>);
}

function normalizeValue(property: TrackProperty, value: unknown, fallback: KeyframeValue): KeyframeValue {
  switch (property) {
    case 'position':
    case 'rotation':
    case 'scale':
      return vec(value, Array.isArray(fallback) ? (fallback as Vec3) : [0, 0, 0]);
    case 'color':
    case 'emissive':
      return normalizeHex(value, typeof fallback === 'string' ? fallback : '#ffffff');
    case 'opacity':
      return clamp(num(value, 1), 0, 1);
    case 'emissiveIntensity':
      return clamp(num(value, 0), 0, 8);
    case 'metalness':
    case 'roughness':
    case 'transmission':
      return clamp(num(value, 0), 0, 1);
    case 'morph':
      if (typeof value === 'string') return value.slice(0, 32);
      return clamp(num(value, 0), 0, 1);
    case 'target':
      return vec(value, [0, 0, 0]);
    case 'fov':
      return clamp(num(value, 42), 8, 110);
    case 'visible':
      if (typeof value === 'boolean') return value;
      if (typeof value === 'number') return value > 0.5;
      if (typeof value === 'string') return value !== 'false' && value !== '0';
      return true;
  }
}

export const LAYER2D_TRACKS = ['position', 'rotation', 'scale', 'opacity', 'color', 'visible'] as const;

function defaultLayerValue(property: TrackProperty, layer: Layer2D): KeyframeValue {
  switch (property) {
    case 'position':
      return [layer.position[0], layer.position[1], 0];
    case 'rotation':
      return [0, 0, layer.rotation];
    case 'scale':
      return [1, 1, 1];
    case 'color':
      return layer.color;
    case 'opacity':
      return layer.opacity;
    case 'visible':
      return layer.visible;
    default:
      return 0;
  }
}

function defaultValueFor(property: TrackProperty, object: SceneObject | undefined): KeyframeValue {
  switch (property) {
    case 'position':
      return object?.position ?? [0, 0, 0];
    case 'rotation':
      return object?.rotation ?? [0, 0, 0];
    case 'scale':
      return object?.scale ?? [1, 1, 1];
    case 'color':
      return object?.material.color ?? '#ffffff';
    case 'emissive':
      return object?.material.emissive ?? '#000000';
    case 'opacity':
      return object?.material.opacity ?? 1;
    case 'emissiveIntensity':
      return object?.material.emissiveIntensity ?? 0;
    case 'visible':
      return true;
    case 'metalness':
      return object?.material.metalness ?? 0.15;
    case 'roughness':
      return object?.material.roughness ?? 0.45;
    case 'transmission':
      return object?.material.transmission ?? 0;
    case 'morph':
      return object?.morphs?.[0]?.name ?? '';
    case 'target':
      return [0, 0, 0];
    case 'fov':
      return 42;
  }
}

export function createEmptyScene(name = 'Untitled space'): Scene {
  const scene: Scene = {
    version: 1,
    revision: 1,
    name: cleanName(name, 'Untitled space'),
    settings: { ...DEFAULT_SETTINGS },
    objects: [],
    clips: [],
    lights: [],
    camera: { ...DEFAULT_CAMERA },
    post: { ...DEFAULT_POST },
    quality: { ...DEFAULT_QUALITY },
    hdri: { preset: 'studio', intensity: 1 },
    particles: [],
    physics: { ...DEFAULT_PHYSICS },
    audio: [],
    events: [],
    comments: [],
    skeletons: [],
    states: [],
    activeState: null,
    layers2d: [],
    composite: { ...DEFAULT_COMPOSITE },
  };
  scene.objects.push({
    id: newId('o'),
    name: 'Cube',
    primitive: 'box',
    parentId: null,
    position: [0, 0.5, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    visible: true,
    material: materialFrom({ color: '#7f8ea3', metalness: 0.25, roughness: 0.35 }),
  });
  return scene;
}

/** Fills in anything an older scene is missing so new fields never break loading. */
export function migrateScene(scene: Scene): Scene {
  const raw = scene as Partial<Scene>;
  const objects = Array.isArray(raw.objects) ? raw.objects : [];
  const clips = Array.isArray(raw.clips) ? raw.clips : [];
  return {
    version: 1,
    revision: num(raw.revision, 1),
    name: typeof raw.name === 'string' ? raw.name : 'Untitled space',
    settings: { ...DEFAULT_SETTINGS, ...(raw.settings ?? {}) },
    lights: Array.isArray(raw.lights) ? raw.lights : [],
    camera: { ...DEFAULT_CAMERA, ...(raw.camera ?? {}) },
    post: { ...DEFAULT_POST, ...(raw.post ?? {}) },
    quality: { ...DEFAULT_QUALITY, ...(raw.quality ?? {}) },
    hdri: { preset: 'studio', intensity: 1, ...(raw.hdri ?? {}) },
    particles: Array.isArray(raw.particles) ? (raw.particles as ParticleSystem[]) : [],
    physics: { ...DEFAULT_PHYSICS, ...(raw.physics ?? {}) },
    audio: Array.isArray(raw.audio) ? (raw.audio as AudioTrack[]) : [],
    events: Array.isArray(raw.events) ? (raw.events as TimelineEvent[]) : [],
    comments: Array.isArray(raw.comments) ? (raw.comments as SceneComment[]) : [],
    skeletons: Array.isArray(raw.skeletons) ? (raw.skeletons as Skeleton[]) : [],
    states: Array.isArray(raw.states) ? (raw.states as AnimationState[]) : [],
    activeState: typeof raw.activeState === 'string' ? raw.activeState : null,
    layers2d: Array.isArray(raw.layers2d)
      ? (raw.layers2d as Layer2D[]).slice(0, 400).map((layer) => newLayer2D({ ...layer, id: layer.id }))
      : [],
    composite: { ...DEFAULT_COMPOSITE, ...(raw.composite ?? {}) },
    objects: objects.map((object) => ({
      ...object,
      material: { ...DEFAULT_MATERIAL, ...(object.material ?? {}) },
      params: object.params ? resolveParams(object.primitive, object.params) : undefined,
    })),
    clips: clips.map((clip) => ({
      ...clip,
      tracks: (clip.tracks ?? []).map((track) => ({
        ...track,
        keyframes: (track.keyframes ?? []).map((key) => ({ ...key, easing: key.easing ?? 'linear' })),
      })),
    })),
  };
}

function descendants(objects: SceneObject[], id: string): string[] {
  const out: string[] = [];
  const stack = [id];
  while (stack.length) {
    const current = stack.pop() as string;
    for (const o of objects) {
      if (o.parentId === current) {
        out.push(o.id);
        stack.push(o.id);
      }
    }
  }
  return out;
}

function wouldCycle(objects: SceneObject[], id: string, parentId: string): boolean {
  let cursor: string | null = parentId;
  const seen = new Set<string>();
  while (cursor) {
    if (cursor === id) return true;
    if (seen.has(cursor)) return true;
    seen.add(cursor);
    cursor = objects.find((o) => o.id === cursor)?.parentId ?? null;
  }
  return false;
}

function mergeKeys(existing: Keyframe[], incoming: Keyframe[], duration: number): Keyframe[] {
  const byTime = new Map<string, Keyframe>();
  for (const key of existing) byTime.set(key.time.toFixed(3), key);
  for (const key of incoming) byTime.set(key.time.toFixed(3), key);
  return [...byTime.values()]
    .map((k) => ({ ...k, time: clamp(k.time, 0, duration) }))
    .sort((a, b) => a.time - b.time)
    .slice(0, LIMITS.keysPerTrack);
}

function requirePrimitive(primitive: unknown): SceneObject['primitive'] {
  if (typeof primitive !== 'string' || !PRIMITIVES.includes(primitive as never)) {
    throw new OpError(`Unknown primitive "${String(primitive)}". Use one of: ${PRIMITIVES.join(', ')}.`);
  }
  return primitive as SceneObject['primitive'];
}

function readPath(input: { path?: number[][] }): Vec3[] | undefined {
  if (!Array.isArray(input.path)) return undefined;
  return input.path.slice(0, LIMITS.pathPoints).map((p) => vec(p, [0, 0, 0]));
}

function readProfile(input: { profile?: number[][] }): Vec2[] | undefined {
  if (!Array.isArray(input.profile)) return undefined;
  return input.profile.slice(0, LIMITS.profilePoints).map((p) => vec2(p, [0, 0]));
}

function readMesh(input: { mesh?: { vertices: number[][]; indices: number[][] } }): SceneObject['mesh'] | undefined {
  if (!input.mesh || !Array.isArray(input.mesh.vertices) || !Array.isArray(input.mesh.indices)) return undefined;
  if (input.mesh.vertices.length < 3) throw new OpError('custom mesh needs at least 3 vertices.');
  if (input.mesh.vertices.length > LIMITS.customVertices) {
    throw new OpError(`custom mesh max ${LIMITS.customVertices} vertices.`);
  }
  if (input.mesh.indices.length > LIMITS.customTriangles) {
    throw new OpError(`custom mesh max ${LIMITS.customTriangles} triangles.`);
  }
  const vertices = input.mesh.vertices.map((v) => vec(v, [0, 0, 0]));
  const indices = input.mesh.indices.map((t) => {
    const tri = vec(t, [0, 0, 0]).map((i) => Math.max(0, Math.min(vertices.length - 1, Math.round(i)))) as Vec3;
    return tri;
  });
  return { vertices, indices };
}

function createObject(input: ObjectInput, parentId: string | null, existing: SceneObject[]): SceneObject {
  const primitive = requirePrimitive(input.primitive);
  const object: SceneObject = {
    id: newId('o'),
    name: cleanName(input.name, `${primitive} ${existing.length + 1}`),
    primitive,
    parentId,
    position: vec(input.position, [0, 0.5, 0]),
    rotation: vec(input.rotation, [0, 0, 0]),
    scale: vec(input.scale, [1, 1, 1]),
    visible: input.visible === undefined ? true : Boolean(input.visible),
    material: materialFrom(input as unknown as Record<string, unknown>),
  };
  if (primitive !== 'group') object.params = resolveParams(primitive, input.params);
  if (primitive === 'tube') {
    const path = readPath(input);
    if (!path || path.length < 2) {
      throw new OpError('tube objects need path: [[x, y, z], ...] with at least 2 points.');
    }
    object.path = path;
  }
  if (primitive === 'lathe') {
    const profile = readProfile(input);
    if (!profile || profile.length < 2) {
      throw new OpError('lathe objects need profile: [[radius, y], ...] with at least 2 points.');
    }
    object.profile = profile;
  }
  if (primitive === 'extrude') {
    const profile = readProfile(input);
    if (!profile || profile.length < 3) {
      throw new OpError('extrude objects need profile: an XY polygon with at least 3 points, e.g. [[0,0],[1,0],[1,0.4],[0,0.4]].');
    }
    object.profile = profile;
  }
  if (primitive === 'custom') {
    const mesh = readMesh(input);
    if (!mesh) throw new OpError('custom objects need mesh: { vertices: [[x,y,z], ...], indices: [[a,b,c], ...] }.');
    object.mesh = mesh;
  }
  if (primitive === 'text') object.text = readText(input.text);
  if (typeof input.bevel === 'number' && input.bevel > 0) object.bevel = clamp(input.bevel, 0.001, 0.5);
  if (input.physics !== undefined) object.physics = input.physics;
  if (Array.isArray(input.morphs)) object.morphs = readMorphs(input.morphs);
  if (input.bone !== undefined) object.bone = input.bone;
  if (input.castShadow !== undefined) object.castShadow = Boolean(input.castShadow);
  if (input.receiveShadow !== undefined) object.receiveShadow = Boolean(input.receiveShadow);
  if (Array.isArray(input.tags)) object.tags = input.tags.slice(0, 12).map((t) => String(t).slice(0, 24));
  return object;
}

function readText(input: Partial<TextSpec> | string | undefined): TextSpec {
  const raw: Partial<TextSpec> = typeof input === 'string' ? { value: input } : (input ?? {});
  const spec: TextSpec = {
    value: String(raw.value ?? 'TEXT').slice(0, 120),
    size: clamp(num(raw.size, 0.5), 0.05, 4),
    depth: clamp(num(raw.depth, 0.12), 0.02, 2),
    bevel: clamp(num(raw.bevel, 0.015), 0, 0.2),
    wrap: Math.round(clamp(num(raw.wrap, 0), 0, 80)),
  };
  if (typeof raw.font === 'string' && raw.font.length <= 40) spec.font = raw.font.slice(0, 40);
  if (raw.weight !== undefined) spec.weight = Math.round(clamp(num(raw.weight, 400), 100, 900));
  if (raw.italic !== undefined) spec.italic = Boolean(raw.italic);
  if (raw.width !== undefined) spec.width = clamp(num(raw.width, 1), 0.4, 2);
  if (raw.tracking !== undefined) spec.tracking = clamp(num(raw.tracking, 1), 0, 6);
  if (raw.outline !== undefined) spec.outline = Boolean(raw.outline);
  if (raw.shadow !== undefined) spec.shadow = Boolean(raw.shadow);
  if (raw.glyphs && typeof raw.glyphs === 'object') {
    const glyphs: Record<string, string[]> = {};
    for (const [char, rows] of Object.entries(raw.glyphs).slice(0, 200)) {
      if (char.length !== 1 || !Array.isArray(rows) || rows.length < 3 || rows.length > 11) continue;
      glyphs[char] = rows.map((row) => String(row).slice(0, 9));
    }
    if (Object.keys(glyphs).length) spec.glyphs = glyphs;
  }
  return spec;
}

function readMorphs(input: unknown): MorphTarget[] {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 12).map((raw, index) => {
    const entry = raw as MorphTarget;
    const target: MorphTarget = { name: cleanName(entry?.name, `morph ${index + 1}`) };
    if (Array.isArray(entry?.delta)) {
      target.delta = entry.delta.slice(0, LIMITS.customVertices).map((v) => vec(v, [0, 0, 0]));
    }
    if (Array.isArray(entry?.scale)) target.scale = vec(entry.scale, [1, 1, 1]);
    if (!target.delta && !target.scale) target.scale = [1.1, 0.9, 1.1];
    return target;
  });
}

function createTree(
  input: ObjectInput,
  parentId: string | null,
  list: SceneObject[],
  depth = 0,
): SceneObject {
  if (depth > LIMITS.treeDepth) throw new OpError(`children nests deeper than ${LIMITS.treeDepth} levels.`);
  if (list.length >= LIMITS.objects) throw new OpError(`Object limit reached (${LIMITS.objects}).`);
  if (parentId && !list.some((o) => o.id === parentId)) throw new OpError(`parentId "${parentId}" does not exist.`);
  const object = createObject(input, parentId, list);
  list.push(object);
  if (Array.isArray(input.children) && input.children.length) {
    const children = input.children.slice(0, LIMITS.childrenPerObject);
    for (const child of children) createTree(child, object.id, list, depth + 1);
  }
  return object;
}

function lightFrom(input: LightInput): SceneLight {
  if (!LIGHT_TYPES.includes(input.type)) {
    throw new OpError(`Unknown light type "${String(input.type)}". Use ${LIGHT_TYPES.join(', ')}.`);
  }
  return {
    id: newId('l'),
    name: cleanName(input.name, `${input.type} light`),
    type: input.type,
    color: normalizeHex(input.color, DEFAULT_LIGHT.color),
    intensity: clamp(num(input.intensity, DEFAULT_LIGHT.intensity), 0, 100),
    position: vec(input.position, DEFAULT_LIGHT.position),
    target: vec(input.target, DEFAULT_LIGHT.target),
    distance: clamp(num(input.distance, DEFAULT_LIGHT.distance), 0, 200),
    angle: clamp(num(input.angle, DEFAULT_LIGHT.angle), 1, 89),
    penumbra: clamp(num(input.penumbra, DEFAULT_LIGHT.penumbra), 0, 1),
    castShadow: input.castShadow === undefined ? DEFAULT_LIGHT.castShadow : Boolean(input.castShadow),
  };
}

export type ApplyResult = { scene: Scene; warnings: string[] };

/** Applies a batch of operations atomically: any invalid op throws and nothing is written. */
export function applyOps(rawScene: Scene, ops: Op[]): ApplyResult {
  if (!Array.isArray(ops) || ops.length === 0) throw new OpError('No operations supplied.');
  if (ops.length > 200000) throw new OpError('Too many operations in one batch (max 200000).');

  const next = migrateScene(structuredClone(rawScene));
  const warnings: string[] = [];

  for (const raw of ops) {
    const op = raw as Op;
    switch (op.type) {
      case 'add_object': {
        if (!op.object) throw new OpError('add_object needs an `object`.');
        createTree(op.object, op.object.parentId ?? null, next.objects);
        break;
      }

      case 'update_object': {
        const patch = (op.patch ?? {}) as ObjectPatch;
        const object = next.objects.find((o) => o.id === op.id);
        if (!object) throw new OpError(`No object with id "${op.id}".`);
        if (patch.name !== undefined) object.name = cleanName(patch.name, object.name);
        if (patch.position !== undefined) object.position = vec(patch.position, object.position);
        if (patch.rotation !== undefined) object.rotation = vec(patch.rotation, object.rotation);
        if (patch.scale !== undefined) object.scale = vec(patch.scale, object.scale);
        if (patch.visible !== undefined) object.visible = Boolean(patch.visible);
        if (patch.parentId !== undefined) {
          const parentId = patch.parentId;
          if (parentId && !next.objects.some((o) => o.id === parentId)) {
            throw new OpError(`parentId "${parentId}" does not exist.`);
          }
          if (parentId && wouldCycle(next.objects, object.id, parentId)) {
            throw new OpError('That parent would create a cycle in the hierarchy.');
          }
          object.parentId = parentId ?? null;
        }
        if (patch.material) object.material = patchMaterial(object.material, patch.material);
        if (patch.params !== undefined) object.params = resolveParams(object.primitive, patch.params);
        if (patch.bevel !== undefined) object.bevel = clamp(num(patch.bevel, 0.02), 0.001, 0.5);
        if (patch.text !== undefined) object.text = readText(patch.text);
        if (patch.physics !== undefined) object.physics = patch.physics;
        if (patch.morphs !== undefined) object.morphs = readMorphs(patch.morphs);
        if (patch.bone !== undefined) object.bone = patch.bone;
        if (patch.castShadow !== undefined) object.castShadow = Boolean(patch.castShadow);
        if (patch.receiveShadow !== undefined) object.receiveShadow = Boolean(patch.receiveShadow);
        if (patch.tags !== undefined) {
          object.tags = Array.isArray(patch.tags) ? patch.tags.slice(0, 12).map((t) => String(t).slice(0, 24)) : [];
        }
        if (patch.path !== undefined) {
          const path = readPath(patch as { path?: number[][] });
          if (path && path.length >= 2) object.path = path;
          else throw new OpError('path needs at least 2 points.');
        }
        if (patch.profile !== undefined) {
          const profile = readProfile(patch as { profile?: number[][] });
          const minimum = object.primitive === 'extrude' ? 3 : 2;
          if (profile && profile.length >= minimum) object.profile = profile;
          else throw new OpError(`profile needs at least ${minimum} points.`);
        }
        if (patch.mesh !== undefined) {
          const mesh = readMesh(patch as { mesh?: { vertices: number[][]; indices: number[][] } });
          if (!mesh) throw new OpError('mesh needs vertices and indices.');
          object.mesh = mesh;
        }
        break;
      }

      case 'delete_object': {
        const exists = next.objects.some((o) => o.id === op.id);
        if (!exists) throw new OpError(`No object with id "${op.id}".`);
        const doomed = new Set([op.id, ...descendants(next.objects, op.id)]);
        next.objects = next.objects.filter((o) => !doomed.has(o.id));
        for (const clip of next.clips) clip.tracks = clip.tracks.filter((t) => !doomed.has(t.objectId));
        break;
      }

      case 'add_clip': {
        if (next.clips.length >= LIMITS.clips) throw new OpError(`Clip limit reached (${LIMITS.clips}).`);
        const clip: Clip = {
          id: newId('c'),
          name: cleanName(op.name, `Clip ${next.clips.length + 1}`),
          duration: clamp(num(op.duration, 4), 0.1, LIMITS.clipSeconds),
          loop: op.loop === 'once' ? 'once' : 'repeat',
          tracks: [],
        };
        next.clips.push(clip);
        break;
      }

      case 'update_clip': {
        const clip = next.clips.find((c) => c.id === op.id);
        if (!clip) throw new OpError(`No clip with id "${op.id}".`);
        if (op.patch.name !== undefined) clip.name = cleanName(op.patch.name, clip.name);
        if (op.patch.duration !== undefined) clip.duration = clamp(num(op.patch.duration, clip.duration), 0.1, LIMITS.clipSeconds);
        if (op.patch.loop !== undefined) clip.loop = op.patch.loop === 'once' ? 'once' : 'repeat';
        break;
      }

      case 'delete_clip': {
        if (!next.clips.some((c) => c.id === op.id)) throw new OpError(`No clip with id "${op.id}".`);
        next.clips = next.clips.filter((c) => c.id !== op.id);
        break;
      }

      case 'delete_track': {
        const clip = next.clips.find((c) => c.id === op.clipId);
        if (!clip) throw new OpError(`No clip with id "${op.clipId}".`);
        clip.tracks = clip.tracks.filter((t) => !(t.objectId === op.objectId && t.property === op.property));
        break;
      }

      case 'set_track': {
        const clip = next.clips.find((c) => c.id === op.clipId);
        if (!clip) throw new OpError(`No clip with id "${op.clipId}".`);
        const layer = next.layers2d.find((entry) => entry.id === op.objectId);
        if (layer && !(LAYER2D_TRACKS as readonly string[]).includes(op.property)) {
          throw new OpError(`2D layers animate ${LAYER2D_TRACKS.join(', ')}, not "${op.property}".`);
        }
        const object =
          op.objectId === '__camera'
            ? ({ id: '__camera', material: DEFAULT_MATERIAL } as unknown as SceneObject)
            : next.objects.find((o) => o.id === op.objectId);
        if (!object && !layer) throw new OpError(`No object or 2D layer with id "${op.objectId}".`);
        if (op.objectId === '__camera' && op.property !== 'position' && op.property !== 'target' && op.property !== 'fov') {
          throw new OpError('Camera tracks support position, target and fov.');
        }
        if (!TRACK_PROPERTIES.includes(op.property)) {
          throw new OpError(`Unknown animation property "${String(op.property)}". Use ${TRACK_PROPERTIES.join(', ')}.`);
        }
        if (!Array.isArray(op.keyframes) || op.keyframes.length === 0) {
          throw new OpError('set_track needs at least one keyframe.');
        }
        const fallback = layer ? defaultLayerValue(op.property, layer) : defaultValueFor(op.property, object);
        const incoming: Keyframe[] = op.keyframes.map((k) => ({
          time: clamp(num(k.time, 0), 0, clip.duration),
          value: normalizeValue(op.property, k.value, fallback),
          easing:
            k.easing && EASINGS.includes(k.easing as never) ? (k.easing as never) : 'linear',
          ...(k.curve ? { curve: k.curve as [number, number, number, number] } : {}),
        }));
        const existing = clip.tracks.find((t) => t.objectId === op.objectId && t.property === op.property);
        const keys = op.append && existing ? mergeKeys(existing.keyframes, incoming, clip.duration) : mergeKeys([], incoming, clip.duration);
        if (existing) existing.keyframes = keys;
        else {
          const track: Track = { objectId: op.objectId, property: op.property, keyframes: keys };
          clip.tracks.push(track);
        }
        break;
      }

      case 'set_settings': {
        const patch = op.patch ?? {};
        const settings: SceneSettings = { ...next.settings };
        if (patch.background !== undefined) settings.background = normalizeHex(patch.background, settings.background);
        if (patch.backgroundTop !== undefined) settings.backgroundTop = normalizeHex(patch.backgroundTop, settings.backgroundTop);
        if (patch.ground !== undefined) settings.ground = Boolean(patch.ground);
        if (patch.groundColor !== undefined) settings.groundColor = normalizeHex(patch.groundColor, settings.groundColor);
        if (patch.grid !== undefined) settings.grid = Boolean(patch.grid);
        if (patch.gridColor !== undefined) settings.gridColor = normalizeHex(patch.gridColor, settings.gridColor);
        if (patch.ambient !== undefined) settings.ambient = clamp(num(patch.ambient, settings.ambient), 0, 1);
        if (patch.keyLight !== undefined) settings.keyLight = clamp(num(patch.keyLight, settings.keyLight), 0, 3);
        if (patch.exposure !== undefined) settings.exposure = clamp(num(patch.exposure, settings.exposure), 0.2, 3);
        if (patch.fog !== undefined) settings.fog = Boolean(patch.fog);
        if (patch.fogColor !== undefined) settings.fogColor = normalizeHex(patch.fogColor, settings.fogColor);
        if (patch.fogNear !== undefined) settings.fogNear = clamp(num(patch.fogNear, settings.fogNear), 0, 200);
        if (patch.fogFar !== undefined) settings.fogFar = clamp(num(patch.fogFar, settings.fogFar), 1, 400);
        next.settings = settings;
        break;
      }

      case 'set_environment': {
        const preset = ENVIRONMENTS[op.preset];
        if (!preset) throw new OpError(`Unknown environment "${op.preset}". Use ${Object.keys(ENVIRONMENTS).join(', ')}.`);
        next.settings = { ...next.settings, ...preset, ...(op.patch ?? {}), environment: op.preset };
        break;
      }

      case 'add_light': {
        if (next.lights.length >= LIMITS.lights) throw new OpError(`Light limit reached (${LIMITS.lights}).`);
        next.lights.push(lightFrom(op.light));
        break;
      }

      case 'update_light': {
        const light = next.lights.find((l) => l.id === op.id);
        if (!light) throw new OpError(`No light with id "${op.id}".`);
        const patch = op.patch ?? {};
        if (patch.name !== undefined) light.name = cleanName(patch.name, light.name);
        if (patch.color !== undefined) light.color = normalizeHex(patch.color, light.color);
        if (patch.intensity !== undefined) light.intensity = clamp(num(patch.intensity, light.intensity), 0, 100);
        if (patch.position !== undefined) light.position = vec(patch.position, light.position);
        if (patch.target !== undefined) light.target = vec(patch.target, light.target);
        if (patch.distance !== undefined) light.distance = clamp(num(patch.distance, light.distance), 0, 200);
        if (patch.angle !== undefined) light.angle = clamp(num(patch.angle, light.angle), 1, 89);
        if (patch.penumbra !== undefined) light.penumbra = clamp(num(patch.penumbra, light.penumbra), 0, 1);
        if (patch.castShadow !== undefined) light.castShadow = Boolean(patch.castShadow);
        break;
      }

      case 'delete_light': {
        if (!next.lights.some((l) => l.id === op.id)) throw new OpError(`No light with id "${op.id}".`);
        next.lights = next.lights.filter((l) => l.id !== op.id);
        break;
      }

      case 'set_name': {
        next.name = cleanName(op.name, next.name);
        break;
      }

      case 'set_camera': {
        const patch = op.patch ?? {};
        const camera = { ...next.camera };
        if (patch.position !== undefined) camera.position = vec(patch.position, camera.position);
        if (patch.target !== undefined) camera.target = vec(patch.target, camera.target);
        if (patch.fov !== undefined) camera.fov = clamp(num(patch.fov, camera.fov), 8, 110);
        if (patch.focus !== undefined) camera.focus = clamp(num(patch.focus, camera.focus), 0, 500);
        next.camera = camera;
        break;
      }

      case 'set_post': {
        const patch = op.patch ?? {};
        const post = { ...next.post };
        if (patch.bloom !== undefined) post.bloom = Boolean(patch.bloom);
        if (patch.bloomStrength !== undefined) post.bloomStrength = clamp(num(patch.bloomStrength, post.bloomStrength), 0, 3);
        if (patch.bloomRadius !== undefined) post.bloomRadius = clamp(num(patch.bloomRadius, post.bloomRadius), 0, 1);
        if (patch.bloomThreshold !== undefined) post.bloomThreshold = clamp(num(patch.bloomThreshold, post.bloomThreshold), 0, 1);
        if (patch.dof !== undefined) post.dof = Boolean(patch.dof);
        if (patch.dofAperture !== undefined) post.dofAperture = clamp(num(patch.dofAperture, post.dofAperture), 0, 0.05);
        if (patch.motionBlur !== undefined) post.motionBlur = Boolean(patch.motionBlur);
        if (patch.motionBlurDamp !== undefined) post.motionBlurDamp = clamp(num(patch.motionBlurDamp, post.motionBlurDamp), 0, 0.98);
        if (patch.vignette !== undefined) post.vignette = clamp(num(patch.vignette, post.vignette), 0, 1);
        if (patch.grade !== undefined) post.grade = clamp(num(patch.grade, post.grade), 0, 1);
        next.post = post;
        break;
      }

      case 'set_quality': {
        const patch = op.patch ?? {};
        const quality = { ...next.quality };
        if (patch.shadows !== undefined) quality.shadows = Boolean(patch.shadows);
        if (patch.softShadows !== undefined) quality.softShadows = Boolean(patch.softShadows);
        if (patch.shadowMapSize !== undefined) {
          const size = clamp(Math.round(num(patch.shadowMapSize, quality.shadowMapSize)), 512, 4096);
          quality.shadowMapSize = (size <= 512 ? 512 : size <= 1024 ? 1024 : size <= 2048 ? 2048 : 4096) as QualitySettings['shadowMapSize'];
        }
        if (patch.pixelRatio !== undefined) quality.pixelRatio = clamp(num(patch.pixelRatio, quality.pixelRatio), 0.5, 3);
        if (patch.antialias !== undefined) quality.antialias = Boolean(patch.antialias);
        if (patch.cullDistance !== undefined) quality.cullDistance = clamp(num(patch.cullDistance, quality.cullDistance), 5, 2000);
        next.quality = quality;
        break;
      }

      case 'set_hdri': {
        if (!HDRI_PRESETS.includes(op.preset)) {
          throw new OpError(`Unknown HDRI preset "${String(op.preset)}". Use ${HDRI_PRESETS.join(', ')}.`);
        }
        next.hdri = { preset: op.preset as HdriPreset, intensity: clamp(num(op.intensity, next.hdri.intensity), 0, 4) };
        break;
      }

      case 'set_physics': {
        const patch = op.patch ?? {};
        const physics = { ...next.physics };
        if (patch.enabled !== undefined) physics.enabled = Boolean(patch.enabled);
        if (patch.gravity !== undefined) physics.gravity = clamp(num(patch.gravity, physics.gravity), -60, 60);
        if (patch.bounce !== undefined) physics.bounce = clamp(num(patch.bounce, physics.bounce), 0, 1);
        if (patch.friction !== undefined) physics.friction = clamp(num(patch.friction, physics.friction), 0, 1);
        next.physics = physics;
        break;
      }

      case 'add_particles': {
        if (next.particles.length >= 24) throw new OpError('Particle system limit reached (24).');
        const input = op.system ?? {};
        const system: ParticleSystem = {
          id: newId('p'),
          name: cleanName(input.name, `particles ${next.particles.length + 1}`),
          count: Math.round(clamp(num(input.count, 400), 1, 20000)),
          position: vec(input.position, [0, 1, 0]),
          spread: vec(input.spread, [4, 3, 4]),
          color: normalizeHex(input.color, '#b6f36b'),
          size: clamp(num(input.size, 0.06), 0.005, 2),
          speed: clamp(num(input.speed, 1), 0, 40),
          gravity: clamp(num(input.gravity, -1.5), -50, 50),
          wind: vec(input.wind, [0, 0, 0]),
          life: clamp(num(input.life, 3), 0, 60),
          shape: input.shape === 'sphere' || input.shape === 'disc' ? input.shape : 'box',
          additive: Boolean(input.additive),
        };
        next.particles.push(system);
        break;
      }

      case 'update_particles': {
        const system = next.particles.find((p) => p.id === op.id);
        if (!system) throw new OpError(`No particle system with id "${op.id}".`);
        const patch = op.patch ?? {};
        if (patch.name !== undefined) system.name = cleanName(patch.name, system.name);
        if (patch.count !== undefined) system.count = Math.round(clamp(num(patch.count, system.count), 1, 20000));
        if (patch.position !== undefined) system.position = vec(patch.position, system.position);
        if (patch.spread !== undefined) system.spread = vec(patch.spread, system.spread);
        if (patch.color !== undefined) system.color = normalizeHex(patch.color, system.color);
        if (patch.size !== undefined) system.size = clamp(num(patch.size, system.size), 0.005, 2);
        if (patch.speed !== undefined) system.speed = clamp(num(patch.speed, system.speed), 0, 40);
        if (patch.gravity !== undefined) system.gravity = clamp(num(patch.gravity, system.gravity), -50, 50);
        if (patch.wind !== undefined) system.wind = vec(patch.wind, system.wind);
        if (patch.life !== undefined) system.life = clamp(num(patch.life, system.life), 0, 60);
        if (patch.additive !== undefined) system.additive = Boolean(patch.additive);
        if (patch.shape !== undefined && ['box', 'sphere', 'disc'].includes(patch.shape)) system.shape = patch.shape;
        break;
      }

      case 'delete_particles': {
        if (!next.particles.some((p) => p.id === op.id)) throw new OpError(`No particle system with id "${op.id}".`);
        next.particles = next.particles.filter((p) => p.id !== op.id);
        break;
      }

      case 'add_audio': {
        if (next.audio.length >= 16) throw new OpError('Audio track limit reached (16).');
        const input = op.audio ?? {};
        next.audio.push({
          id: newId('a'),
          name: cleanName(input.name, `audio ${next.audio.length + 1}`),
          assetId: typeof input.assetId === 'string' ? input.assetId.slice(0, 64) : null,
          start: clamp(num(input.start, 0), 0, LIMITS.clipSeconds),
          duration: clamp(num(input.duration, 4), 0.1, LIMITS.clipSeconds),
          volume: clamp(num(input.volume, 1), 0, 1),
        });
        break;
      }

      case 'update_audio': {
        const track = next.audio.find((a) => a.id === op.id);
        if (!track) throw new OpError(`No audio track with id "${op.id}".`);
        const patch = op.patch ?? {};
        if (patch.name !== undefined) track.name = cleanName(patch.name, track.name);
        if (patch.assetId !== undefined) track.assetId = patch.assetId ? String(patch.assetId).slice(0, 64) : null;
        if (patch.start !== undefined) track.start = clamp(num(patch.start, track.start), 0, LIMITS.clipSeconds);
        if (patch.duration !== undefined) track.duration = clamp(num(patch.duration, track.duration), 0.1, LIMITS.clipSeconds);
        if (patch.volume !== undefined) track.volume = clamp(num(patch.volume, track.volume), 0, 1);
        break;
      }

      case 'delete_audio': {
        if (!next.audio.some((a) => a.id === op.id)) throw new OpError(`No audio track with id "${op.id}".`);
        next.audio = next.audio.filter((a) => a.id !== op.id);
        break;
      }

      case 'add_event': {
        const input = op.event ?? {};
        next.events.push({
          id: newId('e'),
          time: clamp(num(input.time, 0), 0, LIMITS.clipSeconds),
          name: cleanName(input.name, 'event'),
          payload: typeof input.payload === 'string' ? input.payload.slice(0, 120) : undefined,
        });
        next.events.sort((a, b) => a.time - b.time);
        break;
      }

      case 'delete_event': {
        if (!next.events.some((e) => e.id === op.id)) throw new OpError(`No event with id "${op.id}".`);
        next.events = next.events.filter((e) => e.id !== op.id);
        break;
      }

      case 'add_layer2d': {
        if (next.layers2d.length >= 400) throw new OpError('2D layer limit reached (400).');
        const input = op.layer ?? {};
        const layer = newLayer2D({ ...input, id: input.id ?? newLayer2D().id, name: input.name ?? input.kind ?? 'layer' });
        next.layers2d.push(layer);
        next.layers2d.sort((a, b) => a.z - b.z);
        break;
      }

      case 'update_layer2d': {
        const layer = next.layers2d.find((entry) => entry.id === op.id);
        if (!layer) throw new OpError(`No 2D layer with id "${op.id}".`);
        const patch = op.patch ?? {};
        const merged = { ...layer, ...patch, id: layer.id };
        merged.position = [num(merged.position[0], layer.position[0]), num(merged.position[1], layer.position[1])];
        merged.size = [num(merged.size[0], layer.size[0]), num(merged.size[1], layer.size[1])];
        merged.opacity = clamp(num(merged.opacity, layer.opacity), 0, 1);
        merged.rotation = num(merged.rotation, layer.rotation);
        merged.z = num(merged.z, layer.z);
        Object.assign(layer, merged);
        next.layers2d.sort((a, b) => a.z - b.z);
        break;
      }

      case 'delete_layer2d': {
        if (!next.layers2d.some((entry) => entry.id === op.id)) throw new OpError(`No 2D layer with id "${op.id}".`);
        next.layers2d = next.layers2d.filter((entry) => entry.id !== op.id);
        for (const clip of next.clips) clip.tracks = clip.tracks.filter((track) => track.objectId !== op.id);
        break;
      }

      case 'set_composite': {
        next.composite = { ...next.composite, ...(op.patch ?? {}) } as CompositeSettings;
        break;
      }

      case 'add_comment': {
        if (next.comments.length >= 200) throw new OpError('Comment limit reached (200).');
        const input = op.comment ?? {};
        next.comments.push({
          id: newId('m'),
          text: String(input.text ?? '').slice(0, 600) || 'note',
          author: String(input.author ?? 'agent').slice(0, 40),
          objectId: typeof input.objectId === 'string' ? input.objectId : null,
          time: clamp(num(input.time, 0), 0, LIMITS.clipSeconds),
          resolved: Boolean(input.resolved),
          createdAt: Date.now(),
        });
        break;
      }

      case 'update_comment': {
        const comment = next.comments.find((m) => m.id === op.id);
        if (!comment) throw new OpError(`No comment with id "${op.id}".`);
        const patch = op.patch ?? {};
        if (patch.text !== undefined) comment.text = String(patch.text).slice(0, 600);
        if (patch.resolved !== undefined) comment.resolved = Boolean(patch.resolved);
        if (patch.time !== undefined) comment.time = clamp(num(patch.time, comment.time), 0, LIMITS.clipSeconds);
        if (patch.objectId !== undefined) comment.objectId = patch.objectId;
        break;
      }

      case 'delete_comment': {
        if (!next.comments.some((m) => m.id === op.id)) throw new OpError(`No comment with id "${op.id}".`);
        next.comments = next.comments.filter((m) => m.id !== op.id);
        break;
      }

      case 'set_skeletons': {
        next.skeletons = (op.skeletons ?? []).slice(0, 8).map((raw, index) => ({
          id: typeof raw.id === 'string' && raw.id ? raw.id : newId('k'),
          name: cleanName(raw.name, `skeleton ${index + 1}`),
          bones: (raw.bones ?? []).slice(0, 48).map((bone) => ({
            name: cleanName(bone.name, 'bone'),
            parent: typeof bone.parent === 'string' ? bone.parent : null,
            position: vec(bone.position, [0, 0, 0]),
            rotation: vec(bone.rotation, [0, 0, 0]),
            length: clamp(num(bone.length, 0.3), 0.02, 5),
          })),
          ik: raw.ik ?? null,
        }));
        break;
      }

      case 'set_states': {
        for (const state of op.states ?? []) {
          if (!next.clips.some((c) => c.id === state.clipId)) {
            throw new OpError(`State "${state.name}" points at clip "${state.clipId}", which does not exist.`);
          }
        }
        next.states = (op.states ?? []).slice(0, 12).map((state) => ({
          name: cleanName(state.name, 'state'),
          clipId: state.clipId,
          weight: clamp(num(state.weight, 1), 0, 1),
          loop: state.loop !== false,
        }));
        break;
      }

      case 'set_morphs': {
        const object = next.objects.find((o) => o.id === op.id);
        if (!object) throw new OpError(`No object with id "${op.id}".`);
        object.morphs = readMorphs(op.morphs);
        break;
      }

      case 'set_objects': {
        // Advanced replacement used by procedural generators; validated by the caller.
        const incoming = (op.objects ?? []).slice(0, LIMITS.objects);
        for (const object of incoming) requirePrimitive(object.primitive);
        next.objects = incoming;
        break;
      }

      default:
        throw new OpError(`Unknown op type "${(op as { type?: string }).type}".`);
    }
  }

  next.revision = migrateScene(rawScene).revision + 1;
  return { scene: next, warnings };
}
