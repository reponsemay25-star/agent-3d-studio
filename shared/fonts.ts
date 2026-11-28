import type { CustomMesh, TextSpec, Vec3 } from './types';

/**
 * The studio's type system. One compact vector alphabet (5x7 cells) is turned
 * into many looks by real typographic controls — weight, slant, width,
 * tracking, outline and shadow — and a studio can also save its own glyph
 * sets, which are used for 3D text and for 2D layers alike.
 */

export const BASE_GLYPHS: Record<string, string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  a: ['.....', '.....', '.###.', '....#', '.####', '#...#', '.####'],
  b: ['#....', '#....', '####.', '#...#', '#...#', '#...#', '####.'],
  c: ['.....', '.....', '.###.', '#....', '#....', '#...#', '.###.'],
  d: ['....#', '....#', '.####', '#...#', '#...#', '#...#', '.####'],
  e: ['.....', '.....', '.###.', '#...#', '#####', '#....', '.###.'],
  f: ['..##.', '.#...', '.#...', '####.', '.#...', '.#...', '.#...'],
  g: ['.....', '.####', '#...#', '#...#', '.####', '....#', '.###.'],
  h: ['#....', '#....', '####.', '#...#', '#...#', '#...#', '#...#'],
  i: ['..#..', '.....', '.##..', '..#..', '..#..', '..#..', '.###.'],
  j: ['...#.', '.....', '..##.', '...#.', '...#.', '#..#.', '.##..'],
  k: ['#....', '#....', '#..#.', '#.#..', '##...', '#.#..', '#..#.'],
  l: ['.##..', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  m: ['.....', '.....', '##.#.', '#.#.#', '#.#.#', '#.#.#', '#...#'],
  n: ['.....', '.....', '####.', '#...#', '#...#', '#...#', '#...#'],
  o: ['.....', '.....', '.###.', '#...#', '#...#', '#...#', '.###.'],
  p: ['.....', '####.', '#...#', '#...#', '####.', '#....', '#....'],
  q: ['.....', '.####', '#...#', '#...#', '.####', '....#', '....#'],
  r: ['.....', '.....', '#.##.', '##..#', '#....', '#....', '#....'],
  s: ['.....', '.....', '.####', '#....', '.###.', '....#', '####.'],
  t: ['.#...', '.#...', '####.', '.#...', '.#...', '.#..#', '..##.'],
  u: ['.....', '.....', '#...#', '#...#', '#...#', '#...#', '.####'],
  v: ['.....', '.....', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  w: ['.....', '.....', '#...#', '#...#', '#.#.#', '#.#.#', '.#.#.'],
  x: ['.....', '.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  y: ['.....', '#...#', '#...#', '#...#', '.####', '....#', '.###.'],
  z: ['.....', '.....', '#####', '...#.', '..#..', '.#...', '#####'],
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '..##.', '..##.'],
  ',': ['.....', '.....', '.....', '.....', '..##.', '..##.', '.#...'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  ':': ['.....', '..##.', '..##.', '.....', '..##.', '..##.', '.....'],
  ';': ['.....', '..##.', '..##.', '.....', '..##.', '..##.', '.#...'],
  "'": ['..#..', '..#..', '.....', '.....', '.....', '.....', '.....'],
  '"': ['.#.#.', '.#.#.', '.....', '.....', '.....', '.....', '.....'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '_': ['.....', '.....', '.....', '.....', '.....', '.....', '#####'],
  '/': ['....#', '...#.', '...#.', '..#..', '.#...', '.#...', '#....'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '=': ['.....', '.....', '#####', '.....', '#####', '.....', '.....'],
  '&': ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#'],
  '*': ['.....', '#.#.#', '.###.', '#####', '.###.', '#.#.#', '.....'],
  '(': ['...#.', '..#..', '.#...', '.#...', '.#...', '..#..', '...#.'],
  ')': ['.#...', '..#..', '...#.', '...#.', '...#.', '..#..', '.#...'],
  '#': ['.#.#.', '#####', '.#.#.', '.#.#.', '#####', '.#.#.', '.....'],
  '@': ['.###.', '#...#', '#.###', '#.#.#', '#.###', '#....', '.###.'],
  '%': ['##..#', '##.#.', '...#.', '..#..', '.#...', '.#.##', '#..##'],
  '$': ['..#..', '.####', '#.#..', '.###.', '..#.#', '####.', '..#..'],
};

export const GLYPH_W = 5;
export const GLYPH_H = 7;

/** Saved glyph sets a studio can create with the font tools. */
export type CustomFont = {
  name: string;
  /** rows per character; each row uses any printable characters, # marks ink */
  glyphs: Record<string, string[]>;
  /** cap height in units of text size, default 1 */
  scale?: number;
  /** space between glyph cells, in cells */
  advance?: number;
};

export type FontStyle = {
  /** preset id, or `custom:<name>` */
  font: string;
  weight: number;
  italic: boolean;
  /** horizontal stretch, 1 = normal */
  width: number;
  /** extra cells between letters */
  tracking: number;
  outline: boolean;
  shadow: boolean;
};

export const FONT_STYLES = [
  { id: 'studio', label: 'Studio sans', weight: 400, italic: false, width: 1, tracking: 1, outline: false, shadow: false },
  { id: 'studio-bold', label: 'Studio bold', weight: 700, italic: false, width: 1, tracking: 1, outline: false, shadow: false },
  { id: 'studio-black', label: 'Studio black', weight: 900, italic: false, width: 1, tracking: 1, outline: false, shadow: false },
  { id: 'italic', label: 'Studio italic', weight: 400, italic: true, width: 1, tracking: 1, outline: false, shadow: false },
  { id: 'bold-italic', label: 'Studio bold italic', weight: 700, italic: true, width: 1, tracking: 1, outline: false, shadow: false },
  { id: 'condensed', label: 'Condensed', weight: 600, italic: false, width: 0.72, tracking: 0.5, outline: false, shadow: false },
  { id: 'expanded', label: 'Expanded', weight: 300, italic: false, width: 1.35, tracking: 2, outline: false, shadow: false },
  { id: 'outline', label: 'Outline', weight: 500, italic: false, width: 1, tracking: 1, outline: true, shadow: false },
  { id: 'block', label: 'Block shadow', weight: 900, italic: false, width: 1, tracking: 1, outline: false, shadow: true },
  { id: 'thin', label: 'Hairline', weight: 100, italic: false, width: 0.95, tracking: 2, outline: false, shadow: false },
  { id: 'mono', label: 'Monospace', weight: 400, italic: false, width: 1, tracking: 2, outline: false, shadow: false },
  { id: 'slab', label: 'Slab', weight: 700, italic: false, width: 1.05, tracking: 1, outline: false, shadow: false },
] as const;

export const FONT_IDS = FONT_STYLES.map((style) => style.id);

export function fontStyle(font: string | undefined, patch: Partial<FontStyle> = {}): FontStyle {
  const preset = FONT_STYLES.find((style) => style.id === font);
  const base: FontStyle = preset
    ? { ...preset, font: preset.id }
    : { font: font ?? 'studio', weight: 400, italic: false, width: 1, tracking: 1, outline: false, shadow: false };
  const defined = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)) as Partial<FontStyle>;
  return { ...base, ...defined, font: font ?? base.font };
}

function glyphsFor(font: string, custom?: CustomFont | null): Record<string, string[]> {
  if (custom) return { ...BASE_GLYPHS, ...custom.glyphs };
  if (font.startsWith('custom:')) return BASE_GLYPHS;
  return BASE_GLYPHS;
}

/** Handles a glyph grid of any width by padding rows to the widest one. */
function normalize(rows: string[]): string[] {
  const width = rows.reduce((max, row) => Math.max(max, row.length), 1);
  return rows.map((row) => row.padEnd(width, '.').slice(0, width));
}

/** Applies weight, slant and outline to one glyph grid. */
export function styleGlyph(rows: string[], style: FontStyle): string[] {
  let grid = normalize(rows).map((row) => row.split(''));
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  const bold = style.weight >= 600;
  const black = style.weight >= 850;
  const hairline = style.weight <= 200;

  if (bold) {
    const thicker = grid.map((row) => row.slice());
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (grid[y][x] !== '#') continue;
        if (x + 1 < w) thicker[y][x + 1] = '#';
        if (black && y + 1 < h) {
          thicker[y + 1][x] = '#';
          if (x + 1 < w) thicker[y + 1][x + 1] = '#';
        }
      }
    }
    grid = thicker;
  }

  if (hairline) {
    // Drop the middle of thick strokes so letters read as hairlines.
    const thin = grid.map((row) => row.slice());
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (grid[y][x] !== '#') continue;
        const left = x > 0 && grid[y][x - 1] === '#';
        const right = x + 1 < w && grid[y][x + 1] === '#';
        if (left && right) thin[y][x] = '.';
      }
    }
    grid = thin;
  }

  if (style.italic) {
    const slanted: string[][] = [];
    for (let y = 0; y < h; y += 1) {
      const shift = Math.round(((h - 1 - y) / Math.max(1, h - 1)) * 1.2);
      slanted.push(new Array(shift).fill('.').concat(grid[y]));
    }
    grid = slanted;
  }

  if (style.outline) {
    const hollow = grid.map((row) => row.slice());
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (grid[y][x] !== '#') continue;
        const up = y > 0 && grid[y - 1][x] === '#';
        const down = y + 1 < h && grid[y + 1][x] === '#';
        const left = x > 0 && grid[y][x - 1] === '#';
        const right = x + 1 < w && grid[y][x + 1] === '#';
        if (up && down && left && right) hollow[y][x] = '.';
      }
    }
    grid = hollow;
  }

  return grid.map((row) => row.join(''));
}

export type PlacedGlyph = {
  char: string;
  rows: string[];
  /** left edge of the first cell, in local units */
  x: number;
  /** top edge of the first cell, in local units */
  y: number;
  cell: number;
  width: number;
};

export type TextLayout = {
  glyphs: PlacedGlyph[];
  width: number;
  height: number;
  cell: number;
  lineHeight: number;
};

function wrapLines(value: string, wrap: number): string[] {
  const raw = value.replace(/\r/g, '');
  if (!wrap) return raw.split('\n').slice(0, 8);
  const rows: string[] = [];
  for (const line of raw.split('\n')) {
    let current = '';
    for (const word of line.split(' ')) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length > wrap && current) {
        rows.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    rows.push(current);
  }
  return rows.slice(0, 8);
}

/** Lays text out in glyph cells. Coordinates are centred on the text block. */
export function layoutText(spec: TextSpec, custom?: CustomFont | null, resolve?: (name: string) => CustomFont | null): TextLayout {
  const style = fontStyle(spec.font, {
    weight: spec.weight ?? undefined,
    italic: spec.italic ?? undefined,
    width: spec.width ?? undefined,
    tracking: spec.tracking ?? undefined,
    outline: spec.outline ?? undefined,
  } as Partial<FontStyle>);
  const baked = spec.glyphs ? { ...BASE_GLYPHS, ...spec.glyphs } : null;
  const glyphSet =
    baked ?? glyphsFor(style.font, custom ?? (style.font.startsWith('custom:') && resolve ? resolve(style.font.slice(7)) : null));
  const rows = wrapLines(spec.value, spec.wrap ?? 0);
  const tracking = style.tracking;
  const cell = spec.size / GLYPH_H;
  const cellX = cell * style.width;
  const lineHeight = (GLYPH_H + 2) * cell;
  const placed: PlacedGlyph[] = [];
  const widths = rows.map((row) => {
    const cells = [...row].reduce((total, char) => total + (GLYPH_W + tracking) * cellX, 0);
    return cells;
  });
  const blockWidth = Math.max(1, ...widths);
  const blockHeight = rows.length * (GLYPH_H * cell) + (rows.length - 1) * 2 * cell;

  rows.forEach((row, rowIndex) => {
    const originX = -blockWidth / 2;
    const topY = blockHeight / 2 - rowIndex * lineHeight;
    let cursor = 0;
    for (const char of row) {
      const glyph = styleGlyph(glyphSet[char] ?? glyphSet[char.toUpperCase()] ?? glyphSet['?'], style);
      placed.push({
        char,
        rows: glyph,
        x: originX + cursor * cellX,
        y: topY,
        cell,
        width: glyph[0].length * cellX,
      });
      cursor += GLYPH_W + tracking;
    }
  });

  return { glyphs: placed, width: blockWidth, height: blockHeight, cell, lineHeight };
}

export function layoutBounds(spec: TextSpec, custom?: CustomFont | null): { width: number; height: number } {
  const layout = layoutText(spec, custom);
  return { width: layout.width, height: layout.height };
}

/** Builds a closed, extruded mesh for the text, using any font and variation. */
export function buildTextMesh(spec: TextSpec, custom?: CustomFont | null): CustomMesh {
  const layout = layoutText(spec, custom);
  const depth = spec.depth ?? 0.1;
  const vertices: Vec3[] = [];
  const indices: Vec3[] = [];
  const map = new Map<string, number>();
  const push = (v: Vec3): number => {
    const key = `${v[0].toFixed(4)},${v[1].toFixed(4)},${v[2].toFixed(4)}`;
    const existing = map.get(key);
    if (existing !== undefined) return existing;
    vertices.push(v);
    map.set(key, vertices.length - 1);
    return vertices.length - 1;
  };
  const quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3) => {
    const ia = push(a);
    const ib = push(b);
    const ic = push(c);
    const id = push(d);
    indices.push([ia, ib, ic]);
    indices.push([ia, ic, id]);
  };

  const shadowOffset = spec.shadow ? layout.cell * 0.9 : 0;
  const layers = shadowOffset ? [shadowOffset, 0] : [0];

  for (const offset of layers) {
    for (const glyph of layout.glyphs) {
      const rows = glyph.rows;
      const h = rows.length;
      const w = glyph.rows[0]?.length ?? 0;
      for (let gy = 0; gy < h; gy += 1) {
        for (let gx = 0; gx < w; gx += 1) {
          if (rows[gy][gx] !== '#') continue;
          const x0 = glyph.x + gx * (glyph.cell * (spec.width ?? 1)) + offset;
          const x1 = x0 + glyph.cell * (spec.width ?? 1);
          const y1 = glyph.y - gy * glyph.cell;
          const y0 = y1 - glyph.cell;
          const z0 = -depth / 2;
          const z1 = depth / 2;
          if (offset && spec.shadow) {
            // Shadow letters are pushed back and only need their front face.
            const zo = z0 - layout.cell * 0.6;
            quad([x0, y0, zo], [x1, y0, zo], [x1, y1, zo], [x0, y1, zo]);
            continue;
          }
          quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
          quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
          const filled = (px: number, py: number) => px >= 0 && px < w && py >= 0 && py < h && rows[py][px] === '#';
          if (!filled(gx, gy - 1)) quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
          if (!filled(gx, gy + 1)) quad([x1, y0, z1], [x0, y0, z1], [x0, y0, z0], [x1, y0, z0]);
          if (!filled(gx - 1, gy)) quad([x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0]);
          if (!filled(gx + 1, gy)) quad([x1, y1, z1], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0]);
        }
      }
    }
  }

  return { vertices, indices };
}

export function textIsEmpty(value: string): boolean {
  return value.replace(/\s/g, '').length === 0;
}
