import { lerpColor } from './color';
import type { Clip, Easing, Keyframe, KeyframeValue, Track, TrackProperty, Vec3 } from './types';

export type ObjectOverride = {
  position?: Vec3;
  rotation?: Vec3;
  scale?: Vec3;
  color?: string;
  opacity?: number;
  visible?: boolean;
  emissive?: string;
  emissiveIntensity?: number;
  metalness?: number;
  roughness?: number;
  transmission?: number;
  /** active morph target name, or a 0..1 weight on the first target */
  morph?: string | number;
  /** camera look-at point (objectId "__camera") */
  target?: Vec3;
  /** camera field of view (objectId "__camera") */
  fov?: number;
};

function isVec(v: KeyframeValue): v is Vec3 {
  return Array.isArray(v) && v.length === 3;
}

/** Cubic bezier easing, the shape a graph editor draws: [x1, y1, x2, y2]. */
export function cubicBezier(curve: [number, number, number, number], t: number): number {
  const [x1, y1, x2, y2] = curve;
  const bezier = (a: number, b: number, u: number) => {
    const v = 1 - u;
    return 3 * v * v * u * a + 3 * v * u * u * b + u * u * u;
  };
  let lo = 0;
  let hi = 1;
  let u = t;
  for (let i = 0; i < 24; i += 1) {
    const x = bezier(x1, x2, u);
    if (Math.abs(x - t) < 0.0001) break;
    if (x < t) lo = u;
    else hi = u;
    u = (lo + hi) / 2;
  }
  return bezier(y1, y2, u);
}

export function ease(easing: Easing, t: number, curve?: [number, number, number, number]): number {
  if (easing === 'custom') return cubicBezier(curve ?? [0.42, 0, 0.58, 1], t);
  switch (easing) {
    case 'step':
      return 0;
    case 'easeIn':
      return t * t * t;
    case 'easeOut':
      return 1 - Math.pow(1 - t, 3);
    case 'easeInOut':
      return t * t * (3 - 2 * t);
    case 'easeInQuad':
      return t * t;
    case 'easeOutQuad':
      return 1 - (1 - t) * (1 - t);
    case 'easeInOutQuad':
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    case 'easeInElastic': {
      if (t === 0 || t === 1) return t;
      const c4 = (2 * Math.PI) / 3;
      return -Math.pow(2, 10 * t - 10) * Math.sin((t * 10 - 10.75) * c4);
    }
    case 'easeOutElastic': {
      if (t === 0 || t === 1) return t;
      const c4 = (2 * Math.PI) / 3;
      return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
    }
    case 'easeOutBack': {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    }
    case 'bounce': {
      const n1 = 7.5625;
      const d1 = 2.75;
      let x = t;
      if (x < 1 / d1) return n1 * x * x;
      if (x < 2 / d1) {
        x -= 1.5 / d1;
        return n1 * x * x + 0.75;
      }
      if (x < 2.5 / d1) {
        x -= 2.25 / d1;
        return n1 * x * x + 0.9375;
      }
      x -= 2.625 / d1;
      return n1 * x * x + 0.984375;
    }
    default:
      return t;
  }
}

function lerpValue(a: KeyframeValue, b: KeyframeValue, t: number): KeyframeValue {
  if (isVec(a) && isVec(b)) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  if (typeof a === 'string' && typeof b === 'string') return lerpColor(a, b, t);
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
  return t < 0.5 ? a : b;
}

export function sampleTrack(track: Track, time: number): KeyframeValue | null {
  const keys = track.keyframes;
  if (!keys.length) return null;
  const first = keys[0];
  const last = keys[keys.length - 1];
  if (time <= first.time) return first.value;
  if (time >= last.time) return last.value;
  let lo = 0;
  let hi = keys.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (keys[mid].time <= time) lo = mid;
    else hi = mid;
  }
  const a: Keyframe = keys[lo];
  const b: Keyframe = keys[hi];
  const span = b.time - a.time;
  const t = span <= 0 ? 0 : (time - a.time) / span;
  const eased = ease(a.easing, t, a.curve);
  // Rotation is stored as Euler angles: go the short way round, so 155° -> -180°
  // turns through 25° instead of 335°.
  if (track.property === 'rotation' && isVec(a.value) && isVec(b.value)) {
    return shortestRotation(a.value, b.value, eased);
  }
  return lerpValue(a.value, b.value, eased);
}

/** Interpolates Euler angles along the shortest arc, per axis. */
export function shortestRotation(a: Vec3, b: Vec3, t: number): Vec3 {
  const out: Vec3 = [0, 0, 0];
  for (let axis = 0; axis < 3; axis += 1) {
    const delta = ((((b[axis] - a[axis]) % 360) + 540) % 360) - 180;
    out[axis] = a[axis] + delta * t;
  }
  return out;
}

/** Rewrites rotation keys so consecutive values never jump more than 180°. */
export function unwrapRotationKeys(keys: { time: number; value: unknown }[]): void {
  let previous: Vec3 | null = null;
  for (const key of keys) {
    if (!Array.isArray(key.value) || key.value.length !== 3) continue;
    const value = key.value as Vec3;
    if (previous) {
      for (let axis = 0; axis < 3; axis += 1) {
        const delta = ((((value[axis] - previous[axis]) % 360) + 540) % 360) - 180;
        value[axis] = previous[axis] + delta;
      }
    }
    previous = value;
  }
}

const EMPTY_SLOT: ObjectOverride = {};

function resetSlot(slot: ObjectOverride): void {
  slot.position = undefined;
  slot.rotation = undefined;
  slot.scale = undefined;
  slot.color = undefined;
  slot.opacity = undefined;
  slot.visible = undefined;
  slot.emissive = undefined;
  slot.emissiveIntensity = undefined;
  slot.metalness = undefined;
  slot.roughness = undefined;
  slot.transmission = undefined;
  slot.morph = undefined;
  slot.target = undefined;
  slot.fov = undefined;
}

/**
 * Every animated property of every object at `time`.
 * Pass a reusable map as `out` to avoid allocating one per frame.
 */
export function evaluateClip(
  clip: Clip | null,
  time: number,
  out?: Map<string, ObjectOverride>,
): Map<string, ObjectOverride> {
  const target = out ?? new Map<string, ObjectOverride>();
  if (!clip || clip.tracks.length === 0) {
    if (target.size) target.clear();
    return target;
  }
  for (const slot of target.values()) resetSlot(slot);

  const touched = new Set<string>();
  for (const track of clip.tracks) {
    const value = sampleTrack(track, time);
    if (value === null) continue;
    let slot = target.get(track.objectId);
    if (!slot) {
      slot = { ...EMPTY_SLOT };
      target.set(track.objectId, slot);
    }
    touched.add(track.objectId);
    switch (track.property as TrackProperty) {
      case 'position':
        if (isVec(value)) slot.position = value;
        break;
      case 'rotation':
        if (isVec(value)) slot.rotation = value;
        break;
      case 'scale':
        if (isVec(value)) slot.scale = value;
        break;
      case 'color':
        if (typeof value === 'string') slot.color = value;
        break;
      case 'emissive':
        if (typeof value === 'string') slot.emissive = value;
        break;
      case 'opacity':
        if (typeof value === 'number') slot.opacity = value;
        break;
      case 'emissiveIntensity':
        if (typeof value === 'number') slot.emissiveIntensity = value;
        break;
      case 'visible':
        slot.visible = typeof value === 'number' ? value > 0.5 : Boolean(value);
        break;
      case 'metalness':
        if (typeof value === 'number') slot.metalness = value;
        break;
      case 'roughness':
        if (typeof value === 'number') slot.roughness = value;
        break;
      case 'transmission':
        if (typeof value === 'number') slot.transmission = value;
        break;
      case 'morph':
        if (typeof value === 'string' || typeof value === 'number') slot.morph = value;
        break;
      case 'target':
        if (isVec(value)) slot.target = value;
        break;
      case 'fov':
        if (typeof value === 'number') slot.fov = value;
        break;
    }
  }

  if (target.size !== touched.size) {
    for (const key of [...target.keys()]) {
      if (!touched.has(key)) target.delete(key);
    }
  }
  return target;
}

export function trackLabel(property: TrackProperty): string {
  switch (property) {
    case 'position':
      return 'position';
    case 'rotation':
      return 'rotation';
    case 'scale':
      return 'scale';
    case 'color':
      return 'color';
    case 'opacity':
      return 'opacity';
    case 'emissive':
      return 'glow color';
    case 'emissiveIntensity':
      return 'glow';
    case 'metalness':
      return 'metalness';
    case 'roughness':
      return 'roughness';
    case 'transmission':
      return 'transparency';
    case 'morph':
      return 'shape';
    case 'target':
      return 'aim';
    case 'fov':
      return 'lens';
    case 'visible':
      return 'visibility';
  }
}
