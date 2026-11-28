import type { ObjectInput, Vec3 } from './types';

/**
 * Blockout characters with a joint hierarchy: each limb is a pivot group with a
 * mesh child, so rotating "upperArm.L" swings the arm (and the forearm with it)
 * exactly like a rig would.
 */

export const CHARACTER_PRESETS = ['humanoid', 'stylized', 'robot', 'chibi'] as const;

type Options = { position?: Vec3; color?: string; height?: number };

function limb(name: string, from: Vec3, length: number, radius: number, color: string, extra: Partial<ObjectInput> = {}): ObjectInput {
  return {
    primitive: 'group',
    name,
    position: from,
    ...extra,
    children: [
      {
        primitive: 'cylinder',
        name: `${name} mesh`,
        position: [0, -length / 2, 0],
        params: { radiusTop: radius, radiusBottom: radius * 0.92, height: length },
        color,
        roughness: 0.6,
      },
    ],
  };
}

export function buildCharacter(preset: string, options: Options = {}): ObjectInput {
  const height = Math.max(0.5, Math.min(4, options.height ?? 1.8));
  const unit = height / 1.8;
  const skin = options.color ?? '#d9b08c';
  const cloth = preset === 'robot' ? '#8fa1b8' : '#4b6a8f';
  const accent = preset === 'robot' ? '#57e3d3' : '#b6f36b';
  const headSize = (preset === 'chibi' ? 0.44 : 0.26) * unit;

  const hips: ObjectInput = {
    primitive: 'group',
    name: 'hips',
    position: options.position ?? [0, 0, 0],
    children: [
      {
        primitive: 'box',
        name: 'pelvis',
        position: [0, height * 0.5, 0],
        params: { width: 0.34 * unit, height: 0.2 * unit, depth: 0.22 * unit },
        color: cloth,
        roughness: 0.7,
      },
      {
        primitive: 'group',
        name: 'spine',
        position: [0, height * 0.58, 0],
        children: [
          {
            primitive: 'box',
            name: 'chest',
            position: [0, height * 0.11, 0],
            params: { width: 0.4 * unit, height: 0.3 * unit, depth: 0.22 * unit },
            color: cloth,
            roughness: 0.7,
          },
          {
            primitive: 'group',
            name: 'neck',
            position: [0, height * 0.28, 0],
            children: [
              {
                primitive: 'cylinder',
                name: 'neck mesh',
                position: [0, -0.12 * unit, 0],
                params: { radiusTop: 0.05 * unit, radiusBottom: 0.065 * unit, height: 0.26 * unit },
                color: skin,
                roughness: 0.6,
              },
              {
                primitive: 'group',
                name: 'head',
                position: [0, headSize * 0.5, 0],
                children: [
                  {
                    primitive: 'sphere',
                    name: 'head mesh',
                    params: { radius: headSize },
                    position: [0, headSize * 0.6, 0],
                    color: preset === 'robot' ? cloth : skin,
                    roughness: 0.5,
                  },
                  {
                    primitive: 'sphere',
                    name: 'eye.L',
                    position: [-headSize * 0.34, headSize * 0.75, headSize * 0.82],
                    params: { radius: headSize * 0.13 },
                    color: '#101418',
                    roughness: 0.2,
                  },
                  {
                    primitive: 'sphere',
                    name: 'eye.R',
                    position: [headSize * 0.34, headSize * 0.75, headSize * 0.82],
                    params: { radius: headSize * 0.13 },
                    color: '#101418',
                    roughness: 0.2,
                  },
                ],
              },
            ],
          },
          {
            primitive: 'group',
            name: 'shoulder.L',
            position: [-0.24 * unit, height * 0.2, 0],
            children: [
              limb('upperArm.L', [0, 0, 0], 0.29 * unit, 0.062 * unit, cloth, {
                children: [
                  {
                    primitive: 'group',
                    name: 'forearm.L',
                    position: [0, -0.29 * unit, 0],
                    children: [
                      {
                        primitive: 'cylinder',
                        name: 'forearm.L mesh',
                        position: [0, -0.13 * unit, 0],
                        params: { radiusTop: 0.055 * unit, radiusBottom: 0.045 * unit, height: 0.26 * unit },
                        color: preset === 'robot' ? accent : skin,
                        roughness: 0.6,
                      },
                      {
                        primitive: 'sphere',
                        name: 'hand.L',
                        position: [0, -0.29 * unit, 0],
                        params: { radius: 0.055 * unit },
                        color: preset === 'robot' ? accent : skin,
                      },
                    ],
                  },
                ],
              }),
            ],
          },
          {
            primitive: 'group',
            name: 'shoulder.R',
            position: [0.24 * unit, height * 0.2, 0],
            children: [
              limb('upperArm.R', [0, 0, 0], 0.29 * unit, 0.062 * unit, cloth, {
                children: [
                  {
                    primitive: 'group',
                    name: 'forearm.R',
                    position: [0, -0.29 * unit, 0],
                    children: [
                      {
                        primitive: 'cylinder',
                        name: 'forearm.R mesh',
                        position: [0, -0.13 * unit, 0],
                        params: { radiusTop: 0.055 * unit, radiusBottom: 0.045 * unit, height: 0.26 * unit },
                        color: preset === 'robot' ? accent : skin,
                      },
                      {
                        primitive: 'sphere',
                        name: 'hand.R',
                        position: [0, -0.29 * unit, 0],
                        params: { radius: 0.055 * unit },
                        color: preset === 'robot' ? accent : skin,
                      },
                    ],
                  },
                ],
              }),
            ],
          },
        ],
      },
      {
        primitive: 'group',
        name: 'hip.L',
        position: [-0.11 * unit, height * 0.42, 0],
        children: [
          limb('thigh.L', [0, 0, 0], 0.3 * unit, 0.078 * unit, cloth, {
            children: [
              {
                primitive: 'group',
                name: 'shin.L',
                position: [0, -0.3 * unit, 0],
                children: [
                  {
                    primitive: 'cylinder',
                    name: 'shin.L mesh',
                    position: [0, -0.14 * unit, 0],
                    params: { radiusTop: 0.07 * unit, radiusBottom: 0.05 * unit, height: 0.28 * unit },
                    color: cloth,
                  },
                  {
                    primitive: 'box',
                    name: 'foot.L',
                    position: [0, -0.29 * unit, 0.06 * unit],
                    params: { width: 0.11 * unit, height: 0.06 * unit, depth: 0.22 * unit },
                    color: '#2b3340',
                  },
                ],
              },
            ],
          }),
        ],
      },
      {
        primitive: 'group',
        name: 'hip.R',
        position: [0.11 * unit, height * 0.42, 0],
        children: [
          limb('thigh.R', [0, 0, 0], 0.3 * unit, 0.078 * unit, cloth, {
            children: [
              {
                primitive: 'group',
                name: 'shin.R',
                position: [0, -0.3 * unit, 0],
                children: [
                  {
                    primitive: 'cylinder',
                    name: 'shin.R mesh',
                    position: [0, -0.14 * unit, 0],
                    params: { radiusTop: 0.07 * unit, radiusBottom: 0.05 * unit, height: 0.28 * unit },
                    color: cloth,
                  },
                  {
                    primitive: 'box',
                    name: 'foot.R',
                    position: [0, -0.29 * unit, 0.06 * unit],
                    params: { width: 0.11 * unit, height: 0.06 * unit, depth: 0.22 * unit },
                    color: '#2b3340',
                  },
                ],
              },
            ],
          }),
        ],
      },
    ],
  };
  return hips;
}

/** Ready-made poses for a character built by buildCharacter (degrees per joint). */
export const CHARACTER_POSES: Record<string, Record<string, Vec3>> = {
  idle: {
    'upperArm.L': [0, 0, 8],
    'upperArm.R': [0, 0, -8],
    'forearm.L': [-8, 0, 0],
    'forearm.R': [-8, 0, 0],
  },
  walk: {
    'thigh.L': [28, 0, 0],
    'thigh.R': [-28, 0, 0],
    'shin.L': [-16, 0, 0],
    'shin.R': [10, 0, 0],
    'upperArm.L': [-24, 0, 8],
    'upperArm.R': [24, 0, -8],
    'forearm.L': [-20, 0, 0],
    'forearm.R': [-20, 0, 0],
  },
  run: {
    'thigh.L': [46, 0, 0],
    'thigh.R': [-40, 0, 0],
    'shin.L': [-50, 0, 0],
    'shin.R': [20, 0, 0],
    'upperArm.L': [-46, 0, 10],
    'upperArm.R': [46, 0, -10],
    'forearm.L': [-70, 0, 0],
    'forearm.R': [-70, 0, 0],
    spine: [8, 0, 0],
  },
  wave: {
    'upperArm.R': [0, 0, -120],
    'forearm.R': [0, 0, -40],
    head: [0, 0, -6],
  },
};
