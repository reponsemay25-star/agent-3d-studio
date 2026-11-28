/** Tiny GIF89a encoder (256-colour, animated) for headless video export. */

const LEVELS = [0, 51, 102, 153, 204, 255];

const PALETTE_RGB: number[][] = (() => {
  const table: number[][] = [];
  for (let r = 0; r < 6; r += 1) for (let g = 0; g < 6; g += 1) for (let b = 0; b < 6; b += 1) table.push([LEVELS[r], LEVELS[g], LEVELS[b]]);
  for (let i = 0; i < 40; i += 1) {
    const v = Math.round((i / 39) * 255);
    table.push([v, v, v]);
  }
  return table;
})();

/** 32x32x32 RGB bucket -> palette index, precomputed once. */
const PALETTE = (() => {
  const map = new Uint8Array(32768);
  for (let r = 0; r < 32; r += 1) {
    for (let g = 0; g < 32; g += 1) {
      for (let b = 0; b < 32; b += 1) {
        const target = [r * 8, g * 8, b * 8];
        let best = 0;
        let bestDistance = Infinity;
        for (let i = 0; i < 256; i += 1) {
          const entry = PALETTE_RGB[i];
          const distance = (entry[0] - target[0]) ** 2 + (entry[1] - target[1]) ** 2 + (entry[2] - target[2]) ** 2;
          if (distance < bestDistance) {
            bestDistance = distance;
            best = i;
          }
        }
        map[(r << 10) | (g << 5) | b] = best;
      }
    }
  }
  return map;
})();

class BitWriter {
  private bytes: number[] = [];
  private current = 0;
  private bits = 0;

  write(code: number, length: number): void {
    this.current |= code << this.bits;
    this.bits += length;
    while (this.bits >= 8) {
      this.bytes.push(this.current & 0xff);
      this.current >>>= 8;
      this.bits -= 8;
    }
  }

  flush(): number[] {
    if (this.bits > 0) this.bytes.push(this.current & 0xff);
    this.current = 0;
    this.bits = 0;
    return this.bytes;
  }
}

/** Standard GIF LZW: emit codes, grow the dictionary until 12 bits, then clear. */
function lzw(indices: Uint8Array, minCodeSize: number): number[] {
  const clearCode = 1 << minCodeSize;
  const endCode = clearCode + 1;
  const writer = new BitWriter();
  let codeSize = minCodeSize + 1;
  let next = endCode + 1;
  let dictionary = new Map<number, number>();

  writer.write(clearCode, codeSize);
  if (!indices.length) {
    writer.write(endCode, codeSize);
    return writer.flush();
  }
  let current = indices[0];
  for (let i = 1; i < indices.length; i += 1) {
    const byte = indices[i];
    const key = current * 256 + byte;
    const found = dictionary.get(key);
    if (found !== undefined) {
      current = found;
      continue;
    }
    writer.write(current, codeSize);
    if (next < 4096) {
      dictionary.set(key, next);
      next += 1;
      if (next > 1 << codeSize && codeSize < 12) codeSize += 1;
    } else {
      writer.write(clearCode, codeSize);
      dictionary = new Map();
      next = endCode + 1;
      codeSize = minCodeSize + 1;
    }
    current = byte;
  }
  writer.write(current, codeSize);
  writer.write(endCode, codeSize);
  return writer.flush();
}

function subBlocks(bytes: number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < bytes.length; i += 255) {
    const slice = bytes.slice(i, i + 255);
    out.push(slice.length, ...slice);
  }
  out.push(0);
  return out;
}

export function encodeGif(frames: Uint8ClampedArray[], width: number, height: number, delayMs = 80): Uint8Array {
  const out: number[] = [];
  const ascii = (text: string) => {
    for (const char of text) out.push(char.charCodeAt(0));
  };
  const short = (value: number) => out.push(value & 0xff, (value >> 8) & 0xff);

  ascii('GIF89a');
  short(width);
  short(height);
  out.push(0xf7, 0, 0); // global palette, 256 colours
  for (const rgb of PALETTE_RGB) out.push(rgb[0], rgb[1], rgb[2]);
  out.push(0x21, 0xff, 0x0b);
  ascii('NETSCAPE2.0');
  out.push(0x03, 0x01, 0, 0, 0x00); // loop forever

  const delay = Math.max(2, Math.round(delayMs / 10));
  for (const frame of frames) {
    out.push(0x21, 0xf9, 0x04, 0x00);
    short(delay);
    out.push(0x00, 0x00);
    out.push(0x2c);
    short(0);
    short(0);
    short(width);
    short(height);
    out.push(0x00);
    const indices = new Uint8Array(width * height);
    for (let i = 0; i < indices.length; i += 1) {
      const r = frame[i * 4] >> 3;
      const g = frame[i * 4 + 1] >> 3;
      const b = frame[i * 4 + 2] >> 3;
      indices[i] = PALETTE[(r << 10) | (g << 5) | b];
    }
    out.push(8);
    for (const byte of subBlocks(lzw(indices, 8))) out.push(byte);
  }
  out.push(0x3b);
  return Uint8Array.from(out);
}
