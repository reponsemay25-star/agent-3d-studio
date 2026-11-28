import type { Bone, Vec3 } from './types';

/** Small quaternion/matrix helpers for FK + CCD inverse kinematics (no three.js). */

type Quat = [number, number, number, number];

const DEG = Math.PI / 180;

function quatFromEuler(deg: Vec3): Quat {
  const [x, y, z] = deg.map((d) => (d * DEG) / 2);
  const cx = Math.cos(x), sx = Math.sin(x);
  const cy = Math.cos(y), sy = Math.sin(y);
  const cz = Math.cos(z), sz = Math.sin(z);
  return [
    sx * cy * cz + cx * sy * sz,
    cx * sy * cz - sx * cy * sz,
    cx * cy * sz + sx * sy * cz,
    cx * cy * cz - sx * sy * sz,
  ];
}

function mul(a: Quat, b: Quat): Quat {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

function conjugate(q: Quat): Quat {
  return [-q[0], -q[1], -q[2], q[3]];
}

function rotate(q: Quat, v: Vec3): Vec3 {
  const [x, y, z, w] = q;
  const ix = w * v[0] + y * v[2] - z * v[1];
  const iy = w * v[1] + z * v[0] - x * v[2];
  const iz = w * v[2] + x * v[1] - y * v[0];
  const iw = -x * v[0] - y * v[1] - z * v[2];
  return [
    ix * w + iw * -x + iy * -z - iz * -y,
    iy * w + iw * -y + iz * -x - ix * -z,
    iz * w + iw * -z + ix * -y - iy * -x,
  ];
}

function quatFromAxisAngle(axis: Vec3, angle: number): Quat {
  const length = Math.hypot(axis[0], axis[1], axis[2]) || 1;
  const half = angle / 2;
  const s = Math.sin(half);
  return [(axis[0] / length) * s, (axis[1] / length) * s, (axis[2] / length) * s, Math.cos(half)];
}

/** Inverse of quatFromEuler using the same XYZ convention as three.js. */
function quatToEuler(q: Quat): Vec3 {
  const [x, y, z, w] = q;
  const sinp = 2 * (x * z + w * y);
  let ry: number;
  let rx: number;
  let rz: number;
  if (Math.abs(sinp) < 0.9999999) {
    ry = Math.asin(Math.max(-1, Math.min(1, sinp)));
    rx = Math.atan2(-2 * (y * z - w * x), 1 - 2 * (x * x + y * y));
    rz = Math.atan2(-2 * (x * y - w * z), 1 - 2 * (y * y + z * z));
  } else {
    ry = Math.sign(sinp) * (Math.PI / 2);
    rx = Math.atan2(2 * (y * z + w * x), 1 - 2 * (x * x + z * z));
    rz = 0;
  }
  return [rx / DEG, ry / DEG, rz / DEG];
}

type Joint = { index: number; world: Vec3; local: Quat; worldQuat: Quat };

/** Forward kinematics: world position + world rotation per bone. */
export function forwardKinematics(bones: Bone[]): { positions: Vec3[]; quats: Quat[]; ends: Vec3[] } {
  const byName = new Map(bones.map((bone, index) => [bone.name, index]));
  const localQuats = bones.map((bone) => quatFromEuler(bone.rotation));
  const positions: Vec3[] = [];
  const quats: Quat[] = [];
  const ends: Vec3[] = [];
  const resolve = (index: number, depth = 0): { position: Vec3; quat: Quat } => {
    if (positions[index] && depth < 32) return { position: positions[index], quat: quats[index] };
    const bone = bones[index];
    const parentIndex = bone.parent ? byName.get(bone.parent) : undefined;
    const parent = parentIndex !== undefined ? resolve(parentIndex, depth + 1) : { position: [0, 0, 0] as Vec3, quat: [0, 0, 0, 1] as Quat };
    const rotated = rotate(parent.quat, bone.position);
    const position: Vec3 = [parent.position[0] + rotated[0], parent.position[1] + rotated[1], parent.position[2] + rotated[2]];
    const quat = mul(parent.quat, localQuats[index]);
    positions[index] = position;
    quats[index] = quat;
    ends[index] = [position[0] + rotate(quat, [0, bone.length, 0])[0], position[1] + rotate(quat, [0, bone.length, 0])[1], position[2] + rotate(quat, [0, bone.length, 0])[2]];
    return { position, quat };
  };
  bones.forEach((_, index) => resolve(index));
  return { positions, quats, ends };
}

export type IKResult = { bones: Bone[]; reached: boolean; distance: number; iterations: number };

/**
 * Cyclic-coordinate-descent IK: rotates the named chain (root → tip) so the tip
 * bone's end lands on `target`. Returns updated bone rotations in degrees.
 */
export function solveIK(bones: Bone[], chain: string[], target: Vec3, iterations = 12): IKResult {
  const byName = new Map(bones.map((bone, index) => [bone.name, index]));
  const chainIndices = chain.map((name) => byName.get(name)).filter((index): index is number => index !== undefined);
  if (!chainIndices.length) throw new Error(`None of the bones in the chain exist. Bones: ${bones.map((b) => b.name).join(', ')}.`);
  let working = bones.map((bone) => ({ ...bone, rotation: [...bone.rotation] as Vec3 }));
  const tip = chainIndices[chainIndices.length - 1];
  let used = 0;

  for (let iteration = 0; iteration < Math.max(1, Math.min(40, iterations)); iteration += 1) {
    used = iteration + 1;
    for (let c = chainIndices.length - 1; c >= 0; c -= 1) {
      const boneIndex = chainIndices[c];
      const fk = forwardKinematics(working);
      const end = fk.ends[tip];
      const joint = fk.positions[boneIndex];
      const toEnd: Vec3 = [end[0] - joint[0], end[1] - joint[1], end[2] - joint[2]];
      const toTarget: Vec3 = [target[0] - joint[0], target[1] - joint[1], target[2] - joint[2]];
      const endLength = Math.hypot(...toEnd) || 1;
      const targetLength = Math.hypot(...toTarget) || 1;
      const dot = Math.max(-1, Math.min(1, (toEnd[0] * toTarget[0] + toEnd[1] * toTarget[1] + toEnd[2] * toTarget[2]) / (endLength * targetLength)));
      if (dot > 0.9999) continue;
      const axis: Vec3 = [
        toEnd[1] * toTarget[2] - toEnd[2] * toTarget[1],
        toEnd[2] * toTarget[0] - toEnd[0] * toTarget[2],
        toEnd[0] * toTarget[1] - toEnd[1] * toTarget[0],
      ];
      const angle = Math.acos(dot);
      if (!Number.isFinite(angle) || angle < 1e-4) continue;
      const delta = quatFromAxisAngle(axis, angle);
      const bone = working[boneIndex];
      const parentIndex = bone.parent ? byName.get(bone.parent) : undefined;
      const parentQuat: Quat = parentIndex !== undefined ? fk.quats[parentIndex] : [0, 0, 0, 1];
      const local = mul(conjugate(parentQuat), mul(delta, fk.quats[boneIndex]));
      working[boneIndex] = { ...bone, rotation: quatToEuler(local) };
    }
    const fk = forwardKinematics(working);
    const end = fk.ends[tip];
    const distance = Math.hypot(end[0] - target[0], end[1] - target[1], end[2] - target[2]);
    if (distance < 0.05) {
      return { bones: working, reached: true, distance, iterations: used };
    }
  }
  const fk = forwardKinematics(working);
  const end = fk.ends[tip];
  return {
    bones: working,
    reached: false,
    distance: Math.hypot(end[0] - target[0], end[1] - target[1], end[2] - target[2]),
    iterations: used,
  };
}

/** A default humanoid-ish arm chain used when the agent only names a skeleton. */
export function defaultArm(): Bone[] {
  return [
    { name: 'root', parent: null, position: [0, 1.4, 0], rotation: [0, 0, 0], length: 0.2 },
    { name: 'shoulder', parent: 'root', position: [0.35, 0, 0], rotation: [0, 0, -60], length: 0.35 },
    { name: 'elbow', parent: 'shoulder', position: [0.35, 0, 0], rotation: [0, 0, 0], length: 0.32 },
    { name: 'hand', parent: 'elbow', position: [0.32, 0, 0], rotation: [0, 0, 0], length: 0.12 },
  ];
}

export type { Joint };
