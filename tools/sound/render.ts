// Vyrobí zvuky hry do client/public/sounds a jejich seznam do client/src/audio/bank.ts. Spuštění: npm run sound
// S parametrem --report složka navíc změří výsledek po dekódování a nakreslí spektrogramy. Potřebuje ffmpeg.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { measure } from './analyze'
import { MARK_AT, renderClips, tape } from './bank'
import { SR, Wave } from './synth'

const here = (p: string): string => fileURLToPath(new URL(p, import.meta.url))
const OUT = here('../../client/public/sounds/')
const ffmpeg = (args: string[], input: Uint8Array): Buffer =>
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...args], { input, maxBuffer: 1 << 28 })
const bytes = (w: Wave): Uint8Array => new Uint8Array(w.buffer, w.byteOffset, w.byteLength)
const RAW = ['-f', 'f32le', '-ar', String(SR), '-ac', '1']

const clips = renderClips()
const mp3 = ffmpeg([...RAW, '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '64k', '-f', 'mp3', '-'], bytes(tape(clips)))
const file = `zvuky-${createHash('sha1').update(mp3).digest('hex').slice(0, 8)}.mp3`

mkdirSync(OUT, { recursive: true })
for (const f of readdirSync(OUT)) rmSync(OUT + f)
writeFileSync(OUT + file, mp3)

const byName = new Map<string, string[]>()
for (const c of clips) byName.set(c.name, [...(byName.get(c.name) ?? []), `[${c.at}, ${+c.len.toFixed(4)}]`])
writeFileSync(
  here('../../client/src/audio/bank.ts'),
  `// Vyrobil \`npm run sound\`, neupravovat ručně. Zvuk = varianty [začátek, délka] v sekundách na pásu.\n` +
    `export const FILE = '${file}'\n` +
    `/** Kde na pásu leží značka pro srovnání posunu dekodéru. */\nexport const MARK_AT = ${MARK_AT}\n` +
    `export const BANK = {\n${[...byName].map(([n, v]) => `  ${n}: [${v.join(', ')}],`).join('\n')}\n} satisfies Record<string, [number, number][]>\n` +
    `export type SoundName = keyof typeof BANK\n`,
)
console.log(file, Math.round(mp3.length / 1024), 'kB,', clips.length, 'zvuků,', Math.round(clips[clips.length - 1].at), 's')

const arg = process.argv.indexOf('--report')
if (arg > 0) {
  const dir = process.argv[arg + 1]
  mkdirSync(dir, { recursive: true })
  const raw = ffmpeg(['-i', '-', ...RAW, '-'], mp3)
  const back = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
  const seen = new Map<string, number>()
  for (const c of clips) {
    const w = back.slice(Math.round(c.at * SR), Math.round((c.at + c.len) * SR))
    const m = measure(w)
    const i = seen.get(c.name) ?? 0
    seen.set(c.name, i + 1)
    console.log(
      `${c.name}_${i}`.padEnd(20),
      `${c.len.toFixed(2)} s`,
      `špička ${m.peak.toFixed(1)}`.padStart(13),
      `hlasitost ${m.loud.toFixed(1)}`,
      `těžiště ${Math.round(m.centroid)} Hz`.padStart(16),
      `ss ${m.dc.toFixed(5)}`,
      `kraj ${m.edge.toFixed(4)}`,
    )
    if (i === 0) ffmpeg([...RAW, '-i', '-', '-lavfi', `showspectrumpic=s=420x200:legend=0:scale=log:stop=12000`, '-y', `${dir}/${c.name}.png`], bytes(w))
  }
}
