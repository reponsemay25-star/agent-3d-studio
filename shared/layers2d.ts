import { hexToRgb } from './color';
import { layoutText } from './fonts';
import type { CompositeSettings, Layer2D, Scene, TransitionKind, Vec2 } from './types';

/**
 * 2D layers live in frame space: one unit is half the frame height and (0,0) is
 * the centre, so a scene looks the same at any render size. The same painter is
 * used by the headless renderer and (in spirit) by the browser overlay, so what
 * the AI renders is what the viewer draws.
 */

export const DEFAULT_COMPOSITE: CompositeSettings = {
  transition: 'fade',
  direction: 'left',
  start: 0,
  duration: 0.8,
  color: '#0a0d12',
};

export function newLayer2D(patch: Partial<Layer2D> = {}): Layer2D {
  const kind = patch.kind ?? 'rect';
  return {
    id: patch.id ?? `l2_${Math.random().toString(36).slice(2, 10)}`,
    name: patch.name ?? kind,
    kind,
    depth: patch.depth ?? 'back',
    z: patch.z ?? 0,
    visible: patch.visible ?? true,
    position: patch.position ?? [0, 0],
    size: patch.size ?? (kind === 'text' ? [1.2, 0.3] : [0.8, 0.5]),
    rotation: patch.rotation ?? 0,
    opacity: patch.opacity ?? 1,
    color: patch.color ?? '#1b2430',
    stroke: patch.stroke ?? '#000000',
    strokeWidth: patch.strokeWidth ?? 0,
    radius: patch.radius ?? 0.04,
    points: patch.points ?? [],
    imageAssetId: patch.imageAssetId ?? null,
    text: patch.text ?? null,
    blend: patch.blend ?? 'normal',
    shadow: patch.shadow ?? false,
    ...(patch.tags ? { tags: patch.tags } : {}),
  };
}

type Override = Partial<{
  position: Vec2 | [number, number, number];
  rotation: number | [number, number, number];
  scale: Vec2 | [number, number, number];
  opacity: number;
  color: string;
  visible: boolean;
}>;

export type ResolvedLayer = {
  layer: Layer2D;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  opacity: number;
  color: string;
};

function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Applies animation overrides for the layer at the current time. */
export function resolveLayers(
  layers: Layer2D[],
  overrides: Map<string, unknown> | undefined,
): ResolvedLayer[] {
  return layers
    .filter((layer) => layer.visible)
    .map((layer) => {
      const patch = (overrides?.get(layer.id) ?? {}) as Override;
      if (patch.visible === false) return null;
      const position = patch.position;
      const x = position ? num(position[0], layer.position[0]) : layer.position[0];
      const y = position ? num(position[1], layer.position[1]) : layer.position[1];
      const scale = patch.scale;
      const sx = scale ? num(scale[0], 1) : 1;
      const sy = scale ? num((scale as number[])[1], 1) : 1;
      const rotation = patch.rotation === undefined
        ? layer.rotation
        : Array.isArray(patch.rotation)
          ? num(patch.rotation[2], layer.rotation)
          : patch.rotation;
      return {
        layer,
        x,
        y,
        w: layer.size[0] * sx,
        h: layer.size[1] * sy,
        rotation,
        opacity: Math.max(0, Math.min(1, patch.opacity ?? layer.opacity)),
        color: patch.color ?? layer.color,
      };
    })
    .filter((entry): entry is ResolvedLayer => entry !== null)
    .sort((a, b) => a.layer.z - b.layer.z);
}

type Target = { color: Uint8ClampedArray; width: number; height: number };

function blendPixel(target: Target, index: number, rgb: [number, number, number], alpha: number, mode: Layer2D['blend']) {
  if (alpha <= 0) return;
  const a = Math.min(1, alpha);
  const pixel = index * 4;
  let r = rgb[0] * 255;
  let g = rgb[1] * 255;
  let b = rgb[2] * 255;
  if (mode === 'multiply' || mode === 'screen') {
    const dr = target.color[pixel] / 255;
    const dg = target.color[pixel + 1] / 255;
    const db = target.color[pixel + 2] / 255;
    if (mode === 'multiply') {
      r = dr * (rgb[0]) * 255;
      g = dg * (rgb[1]) * 255;
      b = db * (rgb[2]) * 255;
    } else {
      r = (1 - (1 - dr) * (1 - rgb[0])) * 255;
      g = (1 - (1 - dg) * (1 - rgb[1])) * 255;
      b = (1 - (1 - db) * (1 - rgb[2])) * 255;
    }
  } else if (mode === 'add') {
    r = target.color[pixel] + rgb[0] * 255;
    g = target.color[pixel + 1] + rgb[1] * 255;
    b = target.color[pixel + 2] + rgb[2] * 255;
  }
  target.color[pixel] = target.color[pixel] * (1 - a) + Math.min(255, r) * a;
  target.color[pixel + 1] = target.color[pixel + 1] * (1 - a) + Math.min(255, g) * a;
  target.color[pixel + 2] = target.color[pixel + 2] * (1 - a) + Math.min(255, b) * a;
  target.color[pixel + 3] = 255;
}

/** Rotated, axis-aligned polygon fill using the even-odd rule with 2x2 sampling. */
function fillPolygon(target: Target, points: Vec2[], rgb: [number, number, number], alpha: number, mode: Layer2D['blend']) {
  if (points.length < 3) return;
  const { width, height, color } = target;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [px, py] of points) {
    minX = Math.min(minX, px);
    maxX = Math.max(maxX, px);
    minY = Math.min(minY, py);
    maxY = Math.max(maxY, py);
  }
  const x0 = Math.max(0, Math.floor(minX));
  const x1 = Math.min(width - 1, Math.ceil(maxX));
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(height - 1, Math.ceil(maxY));
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const px = x + 0.5;
      const py = y + 0.5;
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-9) + xi) inside = !inside;
      }
      if (inside) blendPixel(target, y * width + x, rgb, alpha, mode);
    }
  }
  void color;
}

function rotatePoint(cx: number, cy: number, x: number, y: number, radians: number): Vec2 {
  const dx = x - cx;
  const dy = y - cy;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
}

function roundedRectPoints(cx: number, cy: number, w: number, h: number, radius: number, steps = 4): Vec2[] {
  const hw = Math.abs(w) / 2;
  const hh = Math.abs(h) / 2;
  const r = Math.max(0, Math.min(radius, Math.min(hw, hh)));
  if (r <= 0.5) return [[cx - hw, cy - hh], [cx + hw, cy - hh], [cx + hw, cy + hh], [cx - hw, cy + hh]];
  const points: Vec2[] = [];
  const corners: [number, number, number][] = [
    [cx + hw - r, cy - hh + r, -Math.PI / 2],
    [cx + hw - r, cy + hh - r, 0],
    [cx - hw + r, cy + hh - r, Math.PI / 2],
    [cx - hw + r, cy - hh + r, Math.PI],
  ];
  for (const [ox, oy, start] of corners) {
    for (let i = 0; i <= steps; i += 1) {
      const angle = start + (Math.PI / 2) * (i / steps);
      points.push([ox + Math.cos(angle) * r, oy + Math.sin(angle) * r]);
    }
  }
  return points;
}

function ellipsePoints(cx: number, cy: number, rx: number, ry: number, steps = 48): Vec2[] {
  const points: Vec2[] = [];
  for (let i = 0; i < steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2;
    points.push([cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry]);
  }
  return points;
}

function thickPolyline(points: Vec2[], width: number): Vec2[] {
  if (points.length < 2) return [];
  const out: Vec2[] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * (width / 2);
    const ny = (dx / len) * (width / 2);
    // Each segment is its own quad; the fill rule of one polygon would self-intersect.
    fillPolygonQueue.push([[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]]);
  }
  void out;
  return [];
}

const fillPolygonQueue: Vec2[][] = [];

export type PainterTarget = Target;

/** Paints every layer in one depth band. Coordinates are frame units. */
export function paintLayers2D(target: Target, layers: Layer2D[], overrides: Map<string, unknown> | undefined, band: 'back' | 'front'): void {
  const { width, height } = target;
  const half = height / 2;
  const toPx = (x: number, y: number): Vec2 => [width / 2 + x * half, height / 2 - y * half];
  const resolved = resolveLayers(layers.filter((layer) => layer.depth === band), overrides);

  for (const entry of resolved) {
    const layer = entry.layer;
    const [cx, cy] = toPx(entry.x, entry.y);
    const radians = (-entry.rotation * Math.PI) / 180;
    const rgb = hexToRgb(entry.color);
    const wPx = entry.w * half;
    const hPx = entry.h * half;
    const opacity = entry.opacity;

    const drawPolygon = (points: Vec2[], colour: [number, number, number], alpha: number) => {
      fillPolygon(target, points, colour, alpha, layer.blend);
    };
    const rotated = (points: Vec2[]) => points.map(([x, y]) => rotatePoint(cx, cy, x, y, radians));

    switch (layer.kind) {
      case 'rect':
      case 'image': {
        const radius = layer.radius * half;
        drawPolygon(rotated(roundedRectPoints(cx, cy, wPx, hPx, radius)), rgb, opacity);
        if (layer.strokeWidth > 0) {
          const outer = rotated(roundedRectPoints(cx, cy, wPx, hPx, radius));
          const inner = rotated(roundedRectPoints(cx, cy, wPx - layer.strokeWidth * half * 2, hPx - layer.strokeWidth * half * 2, Math.max(0, radius - layer.strokeWidth * half)));
          // Stroke by drawing the outer shape then clearing the inner one to the
          // layer colour is not possible after the fact, so approximate with an
          // inner fill in the stroke colour.
          void outer;
          drawPolygon(inner, hexToRgb(layer.stroke), opacity);
        }
        break;
      }
      case 'ellipse': {
        drawPolygon(rotated(ellipsePoints(cx, cy, Math.abs(wPx) / 2, Math.abs(hPx) / 2)), rgb, opacity);
        break;
      }
      case 'gradient': {
        // Vertical linear gradient from colour to stroke colour.
        const top = hexToRgb(entry.color);
        const bottom = hexToRgb(layer.stroke);
        const steps = Math.max(32, Math.min(512, Math.ceil(hPx)));
        for (let i = 0; i < steps; i += 1) {
          const t = i / (steps - 1);
          const colour: [number, number, number] = [
            top[0] + (bottom[0] - top[0]) * t,
            top[1] + (bottom[1] - top[1]) * t,
            top[2] + (bottom[2] - top[2]) * t,
          ];
          const y0 = cy - hPx / 2 + (hPx / steps) * i;
          drawPolygon(rotated([[cx - wPx / 2, y0], [cx + wPx / 2, y0], [cx + wPx / 2, y0 + hPx / steps + 1], [cx - wPx / 2, y0 + hPx / steps + 1]]), colour, opacity);
        }
        break;
      }
      case 'polygon': {
        const points = layer.points.length >= 3 ? layer.points : [[-0.5, -0.5], [0.5, -0.5], [0, 0.5]];
        drawPolygon(rotated(points.map(([x, y]) => [cx + x * half, cy - y * half])), rgb, opacity);
        break;
      }
      case 'path': {
        if (layer.points.length >= 2) {
          const pts = layer.points.map(([x, y]) => [cx + x * half, cy - y * half] as Vec2);
          fillPolygonQueue.length = 0;
          thickPolyline(pts, Math.max(1, (layer.strokeWidth || 0.02) * half));
          for (const quad of fillPolygonQueue) drawPolygon(rotated(quad), hexToRgb(layer.stroke), opacity);
          fillPolygonQueue.length = 0;
        }
        break;
      }
      case 'text': {
        const spec = layer.text;
        if (!spec) break;
        // Text size is authored in frame units; the layout is in "text units".
        const layout = layoutText({ ...spec, size: spec.size * half, wrap: spec.wrap ?? 0 });
        for (const glyph of layout.glyphs) {
          const rows = glyph.rows;
          for (let gy = 0; gy < rows.length; gy += 1) {
            for (let gx = 0; gx < rows[gy].length; gx += 1) {
              if (rows[gy][gx] !== '#') continue;
              const x0 = cx + glyph.x + gx * glyph.cell;
              const y0 = cy - (glyph.y - gy * glyph.cell);
              drawPolygon(rotated([[x0, y0], [x0 + glyph.cell, y0], [x0 + glyph.cell, y0 - glyph.cell], [x0, y0 - glyph.cell]]), rgb, opacity);
            }
          }
        }
        break;
      }
      default:
        break;
    }
  }
}

/** True when the frame is inside a transition at this time. */
export function transitionProgress(composite: CompositeSettings | undefined, time: number): number | null {
  if (!composite || composite.transition === 'none' || composite.duration <= 0) return null;
  const start = composite.start;
  const end = start + composite.duration;
  if (time < start || time > end) return null;
  return Math.max(0, Math.min(1, (time - start) / composite.duration));
}

/** Paints the transition cover over the finished frame. */
export function paintTransition(
  target: Target,
  composite: CompositeSettings | undefined,
  time: number,
): void {
  const progress = transitionProgress(composite, time);
  if (progress === null || !composite) return;
  const rgb = hexToRgb(composite.color);
  const { width, height } = target;
  const kind: TransitionKind = composite.transition;
  // 0 -> 1 covers the frame, then 1 -> 0 reveals it again, so one setting works
  // for both 2D -> 3D and 3D -> 2D cuts.
  const cover = progress < 0.5 ? progress * 2 : (1 - progress) * 2;
  const px = (x: number, y: number) => y * width + x;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const u = x / width;
      const v = y / height;
      let inside = false;
      switch (kind) {
        case 'fade':
          inside = true;
          break;
        case 'wipe': {
          const horizontal = composite.direction === 'left' || composite.direction === 'right';
          if (horizontal) inside = composite.direction === 'left' ? u < cover : u > 1 - cover;
          else inside = composite.direction === 'up' ? v < cover : v > 1 - cover;
          break;
        }
        case 'slide':
          inside = u < cover;
          break;
        case 'iris': {
          const dx = u - 0.5;
          const dy = v - 0.5;
          inside = Math.hypot(dx, dy) < cover * 0.72;
          break;
        }
        case 'checker': {
          const cell = 0.1;
          const on = (Math.floor(u / cell) + Math.floor(v / cell)) % 2 === 0;
          inside = on ? v < cover : v > 1 - cover;
          break;
        }
        default:
          inside = false;
      }
      if (!inside) continue;
      const strength = kind === 'fade' ? cover : 1;
      blendPixel(target, px(x, y), rgb, strength, 'normal');
    }
  }
}

/** Small helper for tools and the viewer: layers in draw order. */
export function orderedLayers(scene: Scene): Layer2D[] {
  return [...(scene.layers2d ?? [])].sort((a, b) => a.z - b.z);
}
