// Kontrolní arch jednotek: node tools/art/units/sheet.mjs arch.png --units knight,hussar [--anims idle,fight] [--dirs 7,1] [--frames 0,3 | all] [--zoom 1] [--cols 12]
// Odhad paměti: node tools/art/units/sheet.mjs --area [--units …]
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { chromium } from 'playwright'

const args = process.argv.slice(2)
const opt = (name, def) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : def)
const list = (name, def) => opt(name, def).split(',')

const bundle = await build({ entryPoints: [fileURLToPath(new URL('./sheet.js', import.meta.url))], bundle: true, write: false, format: 'iife' })
const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error('chyba:', e.message))
  await page.goto('about:blank')
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  const all = await page.evaluate(() => window.units())
  const ids = opt('units') ? list('units') : Object.keys(all)
  if (args.includes('--area')) {
    let sum = 0
    for (const id of ids) {
      const px = await page.evaluate((k) => window.area(k), id)
      sum += px
      console.log(id.padEnd(22), String(Object.values(all[id]).reduce((n, a) => n + a.frames * 8, 0)).padStart(4), 'snímků', (px / 1e6).toFixed(1), 'Mpx', ((px * 4) / 1048576).toFixed(0), 'MB')
    }
    console.log('celkem', (sum / 1e6).toFixed(0), 'Mpx', ((sum * 4) / 1048576).toFixed(0), 'MB')
  } else {
    const shots = ids.flatMap((id) =>
      list('anims', 'idle').filter((a) => all[id][a]).flatMap((a) =>
        list('dirs', '7').flatMap((d) => {
          const frames = opt('frames') === 'all' ? [...Array(all[id][a].frames).keys()] : list('frames', '0').map(Number).filter((f) => f < all[id][a].frames)
          return frames.map((f) => [id, a, f, +d])
        }),
      ),
    )
    const cols = +opt('cols', 12)
    const rows = Array.from({ length: Math.ceil(shots.length / cols) }, (_, i) => shots.slice(i * cols, (i + 1) * cols))
    const png = await page.evaluate(([r, t, z]) => window.sheet(r, t, z), [rows, +opt('team', 0x2456c8), +opt('zoom', 1)])
    writeFileSync(args[0], Buffer.from(png.split(',')[1], 'base64'))
  }
} finally {
  await browser.close()
}
