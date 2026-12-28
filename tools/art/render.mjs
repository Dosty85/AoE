// Vyrenderuje celou sadu grafiky do client/public/sprites. Spuštění: npm run art
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { decode, openStudio } from './page.mjs'

const OUT = fileURLToPath(new URL('../../client/public/sprites/', import.meta.url))
const save = (name, data) => writeFileSync(OUT + name, decode(data))

/** Každá úloha ve vlastní stránce, ať běží souběžně. */
async function job(fn, ...args) {
  const { browser, page } = await openStudio()
  try {
    return await page.evaluate(([f, a]) => window[f](...a), [fn, args])
  } finally {
    await browser.close()
  }
}

if (process.argv.includes('--preview')) {
  const file = process.argv.at(-1)
  if (file === '--preview') throw new Error('Použití: npm run art -- --preview soubor.png')
  writeFileSync(file, decode(await job('preview')))
  process.exit()
}

mkdirSync(OUT + 'icons', { recursive: true })
const kinds = ['villager', 'soldier']
const [units, world, grounds, icons, ...sheets] = await Promise.all([
  job('unitInfo'),
  job('renderWorld'),
  job('renderGrounds'),
  job('renderIcons'),
  ...kinds.flatMap((k) => [0, 1].map((t) => job('renderUnits', k, t))),
])

const manifest = { units, atlases: {}, grounds: {} }
const atlas = (name, { data, frames, resolution, size }) => {
  save(`${name}.webp`, data)
  manifest.atlases[name] = { file: `${name}.webp`, resolution, frames }
  console.log(name, size.join('×'), Object.keys(frames).length, 'snímků')
}
atlas('world', world)
sheets.forEach((s, i) => atlas(`${kinds[i >> 1]}_${i % 2}`, s))
for (const [k, data] of Object.entries(grounds)) {
  save(`ground_${k}.webp`, data)
  manifest.grounds[k] = `ground_${k}.webp`
}
for (const [k, data] of Object.entries(icons)) save(`icons/${k}.webp`, data)
writeFileSync(OUT + 'manifest.json', JSON.stringify(manifest))
