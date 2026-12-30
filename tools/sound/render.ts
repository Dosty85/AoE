// Vyrobí zvuky hry do client/public/sounds a jejich seznam do client/src/audio/bank.ts. Spuštění: npm run sound
// S parametrem --report složka navíc změří výsledek po dekódování a nakreslí spektrogramy. Potřebuje ffmpeg.
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { tapeShift } from '../../client/src/audio/tapeShift'
import { measure } from './analyze'
import { Clip, renderClips, tape } from './bank'
import { RAW, bytes, decode, ffmpeg } from './ffmpeg'
import { SR } from './synth'

const here = (p: string): string => fileURLToPath(new URL(p, import.meta.url))
const OUT = here('../../client/public/sounds/')

// co zní pořád, dostane víc místa, ostatním stačí pásmo do 14 kHz
const SMALL = ['-ar', '32000', '-b:a', '48k']
const QUALITY: Record<string, string[]> = { zaklad: ['-b:a', '56k'], priroda: ['-ar', '22050', '-b:a', '32k'] } // hrom je hlavně hluboký

const clips = renderClips()
const tapes = [...new Set(clips.map((c) => c.tape))].map((name) => {
  const mine = clips.filter((c) => c.tape === name)
  const mp3 = ffmpeg([...RAW, '-i', '-', '-map_metadata', '-1', ...(QUALITY[name] ?? SMALL), '-c:a', 'libmp3lame', '-f', 'mp3', '-'], bytes(tape(mine)))
  return { name, clips: mine, mp3, file: `${name}-${createHash('sha1').update(mp3).digest('hex').slice(0, 8)}.mp3` }
})

mkdirSync(OUT, { recursive: true })
for (const f of readdirSync(OUT)) rmSync(OUT + f)
for (const t of tapes) writeFileSync(OUT + t.file, t.mp3)

function listing(list: Clip[]): string {
  const byName = new Map<string, string[]>()
  for (const c of list) byName.set(c.name, [...(byName.get(c.name) ?? []), `[${c.at}, ${+c.len.toFixed(4)}]`])
  return [...byName].map(([n, v]) => `      ${n}: [${v.join(', ')}],\n`).join('')
}
writeFileSync(
  here('../../client/src/audio/bank.ts'),
  `// Vyrobil \`npm run sound\`, neupravovat ručně. Zvuk = varianty [začátek, délka] v sekundách na pásu.\n` +
    `export const TAPES = {\n${tapes.map((t) => `  ${t.name}: {\n    file: '${t.file}',\n    clips: {\n${listing(t.clips)}    },\n  },\n`).join('')}} ` +
    `satisfies Record<string, { file: string; clips: Record<string, [number, number][]> }>\n` +
    `export type TapeName = keyof typeof TAPES\n` +
    `export type SoundName = { [T in TapeName]: keyof (typeof TAPES)[T]['clips'] }[TapeName]\n`,
)
for (const t of tapes) console.log(t.file.padEnd(24), `${Math.round(t.mp3.length / 1024)} kB`.padStart(8), `${t.clips.length} zvuků`.padStart(11), `${Math.round(t.clips.at(-1)!.at)} s`.padStart(6))
console.log('celkem', Math.round(tapes.reduce((sum, t) => sum + t.mp3.length, 0) / 1024), 'kB')

const arg = process.argv.indexOf('--report')
if (arg > 0) {
  const dir = process.argv[arg + 1]
  mkdirSync(dir, { recursive: true })
  for (const t of tapes) {
    const raw = decode(t.mp3)
    const back = raw.subarray(Math.round(tapeShift(raw, SR) * SR))
    const seen = new Map<string, number>()
    for (const c of t.clips) {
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
        `ticho ${m.hush.toFixed(2)}`,
      )
    }
    ffmpeg([...RAW, '-i', '-', '-lavfi', 'showspectrumpic=s=4000x300:legend=0:scale=log:stop=12000', '-y', `${dir}/${t.name}.png`], bytes(raw))
  }
}
