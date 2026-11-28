/** Tiny WAV synthesiser: a built-in sound library with no external files. */

export type SoundKind = 'chime' | 'click' | 'whoosh' | 'rain' | 'wind' | 'thud';

const SAMPLE_RATE = 22050;

function noise(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return (state / 0xffffffff) * 2 - 1;
  };
}

export function synthSound(kind: string, duration = 1.2): Uint8Array {
  const samples = Math.max(1, Math.round(SAMPLE_RATE * Math.min(10, Math.max(0.05, duration))));
  const data = new Float32Array(samples);
  const rand = noise(kind.length * 977 + 13);
  let lowpass = 0;

  for (let i = 0; i < samples; i += 1) {
    const t = i / SAMPLE_RATE;
    const progress = i / samples;
    switch (kind as SoundKind) {
      case 'click':
        data[i] = (rand() * 0.5 + Math.sin(t * 2 * Math.PI * 1800) * 0.5) * Math.max(0, 1 - progress * 12);
        break;
      case 'chime': {
        const envelope = Math.exp(-t * 4);
        data[i] =
          envelope *
          (Math.sin(t * 2 * Math.PI * 880) * 0.6 +
            Math.sin(t * 2 * Math.PI * 1320) * 0.25 +
            Math.sin(t * 2 * Math.PI * 1760) * 0.15);
        break;
      }
      case 'whoosh': {
        lowpass = lowpass * 0.92 + rand() * 0.08;
        const sweep = 0.4 + 0.6 * Math.sin(progress * Math.PI);
        data[i] = lowpass * sweep * 1.6;
        break;
      }
      case 'rain': {
        lowpass = lowpass * 0.55 + rand() * 0.45;
        data[i] = lowpass * 0.55 * (0.8 + 0.2 * Math.sin(t * 3));
        break;
      }
      case 'wind': {
        lowpass = lowpass * 0.985 + rand() * 0.015;
        data[i] = lowpass * 6 * (0.6 + 0.4 * Math.sin(t * 0.9));
        break;
      }
      case 'thud':
      default: {
        const envelope = Math.exp(-t * 9);
        data[i] = envelope * Math.sin(t * 2 * Math.PI * (70 + 40 * Math.exp(-t * 12))) * 0.9;
        break;
      }
    }
  }

  // Fade the edges so nothing clicks.
  const fade = Math.min(256, Math.floor(samples / 20));
  for (let i = 0; i < fade; i += 1) {
    const gain = i / fade;
    data[i] *= gain;
    data[samples - 1 - i] *= gain;
  }

  const bytes = new Uint8Array(44 + samples * 2);
  const view = new DataView(bytes.buffer);
  const ascii = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) bytes[offset + i] = value.charCodeAt(i);
  };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + samples * 2, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, samples * 2, true);
  for (let i = 0; i < samples; i += 1) {
    const clamped = Math.max(-1, Math.min(1, data[i]));
    view.setInt16(44 + i * 2, clamped * 0x7fff, true);
  }
  return bytes;
}
