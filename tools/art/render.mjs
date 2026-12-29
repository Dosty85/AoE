// Vyrenderuje grafiku do client/public/sprites.
//   npm run art                    celá sada, z jednotek jen ty, které už v ní jsou
//   npm run art -- nature units    jen vyjmenované části nebo atlasy (nature_snow, villager, icons…)
//   npm run art -- --preview x.png pár modelů vedle sebe
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { decode, openStudio } from './page.mjs'

const OUT = fileURLToPath(new URL('../../client/public/sprites/', import.meta.url))
const PARALLEL = Number(process.env.ART_JOBS ?? 2) // každá úloha je celý prohlížeč, víc naráz žere paměť
const save = (name, data) => writeFileSync(OUT + name, decode(data))

/** Každá úloha ve vlastním prohlížeči, ať běží opravdu souběžně. */
async function run(fn, ...args) {
  const { browser, page } = await openStudio()
  try {
    return await page.evaluate(([f, a]) => window[f](...a), [fn, args])
  } finally {
    await browser.close()
  }
}

const args = process.argv.slice(2)
if (args[0] === '--preview') {
  if (!args[1]) throw new Error('Použití: npm run art -- --preview soubor.png')
  writeFileSync(args[1], decode(await run('preview')))
  process.exit()
}

const { all, units } = await run('overview')
const old = existsSync(OUT + 'manifest.json') ? JSON.parse(readFileSync(OUT + 'manifest.json', 'utf8')) : { units: {}, atlases: {}, grounds: {} }
const wanted = all.filter(([name, part]) => (args.length ? args.includes(name) || args.includes(part) : part !== 'units' || name in old.units))
const unknown = args.filter((a) => !all.some(([name, part]) => a === name || a === part))
if (unknown.length) throw new Error(`Neznámá část: ${unknown.join(', ')}. Na výběr: ${[...new Set(all.flatMap(([n, p]) => [p, n]))].join(', ')}`)

mkdirSync(OUT + 'icons', { recursive: true })
const manifest = args.length ? old : { units: {}, atlases: {}, grounds: {} }
// co už se nevyrábí, ze sady zmizí
for (const [k, a] of Object.entries(manifest.atlases)) if (!all.some(([name]) => name === a.job)) delete manifest.atlases[k]
for (const k of Object.keys(manifest.units)) if (!(k in units)) delete manifest.units[k]

const store = {
  renderAtlas(name, sheets) {
    for (const [k, a] of Object.entries(manifest.atlases)) if (a.job === name) delete manifest.atlases[k]
    if (name in units) manifest.units[name] = units[name]
    sheets.forEach(({ data, size, entry }, i) => {
      const sheet = i ? `${name}_${i + 1}` : name
      save(`${sheet}.webp`, data)
      manifest.atlases[sheet] = { job: name, file: `${sheet}.webp`, ...entry }
      console.log(sheet, size.join('×'), Object.keys(entry.frames).length, 'snímků')
    })
  },
  renderGrounds(name, images) {
    const biome = name.slice('grounds_'.length)
    const files = {}
    for (const [k, data] of Object.entries(images)) {
      files[k] = `ground_${data ? biome : 'temperate'}_${k}.webp`
      if (data) save(files[k], data)
    }
    manifest.grounds[biome] = files
  },
  renderIcons(_, images) {
    for (const [k, data] of Object.entries(images)) save(`icons/${k}.webp`, data)
  },
}

const queue = [...wanted]
const worker = async () => {
  for (let j; (j = queue.shift()); ) store[j[2]](j[0], await run(j[2], ...j.slice(3)))
}
await Promise.all(Array.from({ length: PARALLEL }, worker))

const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)))
writeFileSync(OUT + 'manifest.json', JSON.stringify({ units: sorted(manifest.units), atlases: sorted(manifest.atlases), grounds: sorted(manifest.grounds) }))

const used = new Set([...Object.values(manifest.atlases).map((a) => a.file), ...Object.values(manifest.grounds).flatMap(Object.values)])
for (const f of readdirSync(OUT)) if (f.endsWith('.webp') && !used.has(f)) rmSync(OUT + f)
