import { execFileSync } from 'node:child_process'
import { SR, Wave } from './synth'

/** Pustí ffmpeg nad daty v paměti. */
export const ffmpeg = (args: string[], input: Uint8Array): Buffer =>
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...args], { input, maxBuffer: 1 << 28 })
export const bytes = (w: Wave): Uint8Array => new Uint8Array(w.buffer, w.byteOffset, w.byteLength)
/** Popis surových vzorků pro ffmpeg. */
export const RAW = ['-f', 'f32le', '-ar', String(SR), '-ac', '1']

export function decode(mp3: Uint8Array): Wave {
  const raw = ffmpeg(['-i', '-', ...RAW, '-'], mp3)
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
}
