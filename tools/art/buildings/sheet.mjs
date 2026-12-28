// Kontaktní arch budov pro kontrolu očima.
//   node tools/art/buildings/sheet.mjs arch.png house,mill_sails_0 britons,vikings [--zoom 0.5] [--res 2] [--passes 64] [--fires]
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { decode } from '../page.mjs'

const [out, names, civs, ...rest] = process.argv.slice(2)
if (!civs) throw new Error('Použití: sheet.mjs arch.png budova,budova národ,národ')
const num = (name, or) => (rest.includes(name) ? Number(rest[rest.indexOf(name) + 1]) : or)
const opt = { zoom: num('--zoom', 1), res: num('--res', 1), passes: num('--passes', 24), fires: rest.includes('--fires') }

const { outputFiles } = await build({ entryPoints: [fileURLToPath(new URL('./sheet.js', import.meta.url))], bundle: true, write: false, format: 'iife' })
const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error('chyba:', e.message))
  await page.goto('about:blank')
  await page.addScriptTag({ content: outputFiles[0].text })
  const rows = []
  for (const name of await page.evaluate((l) => window.frameNames(l), names.split(','))) {
    const row = []
    for (const civ of civs.split(',')) row.push(await page.evaluate((a) => window.shot(...a), [name, civ, opt]))
    rows.push(row)
  }
  const man = await page.evaluate((res) => window.villager(res), opt.res)
  writeFileSync(out, decode(await page.evaluate((a) => window.compose(...a), [rows, man, opt])))
} finally {
  await browser.close()
}
