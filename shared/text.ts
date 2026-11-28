import type { CustomMesh, TextSpec } from './types';
import { buildTextMesh as build, layoutBounds, layoutText, textIsEmpty } from './fonts';

/**
 * Extruded 3D text. The glyphs, style presets and variations live in
 * `shared/fonts.ts` so 2D layers use exactly the same type.
 */
export { layoutBounds as textBounds, textIsEmpty };
export { layoutText };

export function buildTextMesh(spec: TextSpec): CustomMesh {
  return build(spec);
}

/** Kept for older callers: text with the default style. */
export function defaultTextSpec(value: string, size = 0.6): TextSpec {
  return { value, size, depth: Math.max(0.02, size * 0.12), bevel: 0, wrap: 0 };
}
