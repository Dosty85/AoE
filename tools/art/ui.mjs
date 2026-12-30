// Obrázky stránky kolem hry: ikona v prohlížeči (PNG z favicon.svg) a obrázky do nápovědy (výřezy z hotových spritů).
// Použití: node tools/art/ui.mjs
import { chromium } from 'playwright'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../..')
const sprites = resolve(root, 'client/public/sprites')
const CELL = 112 // px, na stránce je to polovina
const COLS = 6

const svg = (body) => ({ svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL}" height="${CELL}" viewBox="0 0 56 56" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</svg>` })
const cloud = (y, fill) => `<path d="M14 ${y}a8 8 0 0 1 1-16 12 12 0 0 1 22-3 10 10 0 0 1 5 19z" fill="${fill}" stroke="#1d1209" stroke-width="2"/>`
const arc = (r, color) => `<path d="M${28 - r} 42a${r} ${r} 0 0 1 ${2 * r} 0" stroke="${color}" stroke-width="4.500"/>`

/** Pořadí je stejné jako v client/src/ui/helpText.ts (PICTURES). `top` = stačí horní díl postavy. */
const PICTURES = {
  storm: svg(cloud(30, '#8e97a8') + '<path d="M30 27l-9 13h7l-4 12 13-16h-7l5-9z" fill="#ffd94a" stroke="#1d1209" stroke-width="2"/>'),
  fire: svg('<path d="M28 5c3 9 15 14 15 28a15 15 0 0 1-30 0c0-7 4-10 6-15 2 3 3 5 5 6 2-6 1-12 4-19z" fill="#f0762b" stroke="#1d1209" stroke-width="2"/><path d="M28 27c2 5 7 7 7 13a7 7 0 0 1-14 0c0-5 5-7 7-13z" fill="#ffd94a"/>'),
  fog: svg('<path d="M10 17h28M18 26h30M8 35h32M16 44h26" stroke="#1d1209" stroke-width="8"/><path d="M10 17h28M18 26h30M8 35h32M16 44h26" stroke="#dfe5ea" stroke-width="4.500"/>'),
  pack: { from: 'wolf', frame: 'wolf_idle_7_0' },
  raid: { from: 'portraits', frame: 'portrait_mangudai' },
  tornado: svg('<path d="M8 12c10 5 30 5 40 0M13 21c8 4 23 4 30 0M19 30c6 3 15 3 19 0M23 38c4 2 9 2 12 0M27 46c2 1 4 1 5 0" stroke="#1d1209" stroke-width="8"/><path d="M8 12c10 5 30 5 40 0M13 21c8 4 23 4 30 0M19 30c6 3 15 3 19 0M23 38c4 2 9 2 12 0M27 46c2 1 4 1 5 0" stroke="#c9d0d6" stroke-width="4.500"/>'),
  kraken: { from: 'kraken', frame: 'kraken_idle_0_0' },
  rainbow: svg(arc(22, '#e2503a') + arc(18, '#f2a52e') + arc(14, '#f5dc4c') + arc(10, '#58b356') + arc(6, '#4a90d0')),
  herd: { from: 'deer', frame: 'deer_idle_7_0' },
  pilgrims: { from: 'portraits', frame: 'portrait_villager' },
  wreck: { from: 'sites', frame: 'wreck' },
  whale: { from: 'whale', frame: 'whale_idle_2_0' },
  merchant: { from: 'merchant', frame: 'merchant_idle_7_0' },
  mercenary: { from: 'portraits', frame: 'portrait_manAtArms' },
  meteor: { from: 'sites', frame: 'meteor' },
  altar: { from: 'altar', frame: 'altar_perun_0_0' },
  giant: { from: 'giantPerun', frame: 'giantPerun_idle_0_0' },
  horse: { from: 'trojanHorse', frame: 'trojanHorse_idle_7_0' },
  sword: { from: 'sword', frame: 'sword_idle_0_0' },
  henge: { from: 'henge', frame: 'henge_idle_0_0' },
  lair: { from: 'lair', frame: 'lair_idle_0_0' },
  piper: { from: 'piper', frame: 'piper_idle_0_0' },
  sights: { from: 'icarus', frame: 'icarus_fly_7_0' },
}

const { atlases } = JSON.parse(readFileSync(resolve(sprites, 'manifest.json'), 'utf8'))
const items = Object.entries(PICTURES).map(([id, p]) => {
  if (p.svg) return { src: `data:image/svg+xml;base64,${Buffer.from(p.svg).toString('base64')}`, frame: [0, 0, CELL, CELL] }
  const { file, frames } = atlases[p.from]
  if (!frames[p.frame]) throw new Error(`${id}: chybí obrázek ${p.frame}`)
  return { src: `data:image/webp;base64,${readFileSync(resolve(sprites, file)).toString('base64')}`, frame: frames[p.frame] }
})

const browser = await chromium.launch()
const page = await browser.newPage()
const save = (path, url) => writeFileSync(resolve(root, path), Buffer.from(url.split(',')[1], 'base64'))

const sheet = await page.evaluate(
  async ({ items, CELL, COLS }) => {
    const c = Object.assign(document.createElement('canvas'), { width: CELL * COLS, height: CELL * Math.ceil(items.length / COLS) })
    const ctx = c.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    for (const [i, { src, frame: [x, y, w, h] }] of items.entries()) {
      const img = Object.assign(new Image(), { src })
      await img.decode()
      const k = (CELL - 4) / Math.max(w, h)
      const [left, top] = [(i % COLS) * CELL + (CELL - w * k) / 2, Math.floor(i / COLS) * CELL + (CELL - h * k) / 2]
      ctx.drawImage(img, x, y, w, h, left, top, w * k, h * k)
    }
    // purpurová je barva hráče, tady ať je nenápadně hnědá jako u neutrálních
    const data = ctx.getImageData(0, 0, c.width, c.height)
    for (let i = 0; i < data.data.length; i += 4) {
      const over = Math.min(data.data[i], data.data[i + 2]) - data.data[i + 1]
      if (over > 20) data.data[i + 2] -= over
    }
    ctx.putImageData(data, 0, 0)
    return c.toDataURL('image/webp', 0.88)
  },
  { items, CELL, COLS },
)
save('client/src/ui/help.webp', sheet)

const icon = `data:image/svg+xml;base64,${readFileSync(resolve(root, 'client/public/favicon.svg')).toString('base64')}`
for (const [size, path] of [[48, 'client/public/favicon.png'], [180, 'client/public/apple-touch-icon.png']]) {
  const url = await page.evaluate(
    async ({ icon, size }) => {
      const img = Object.assign(new Image(), { src: icon })
      await img.decode()
      const c = Object.assign(document.createElement('canvas'), { width: size, height: size })
      const ctx = c.getContext('2d')
      if (size > 100) { // na ploše telefonu průhledné pozadí zčerná
        ctx.fillStyle = '#3a2614'
        ctx.fillRect(0, 0, size, size)
      }
      const pad = size > 100 ? 16 : 0
      ctx.drawImage(img, pad, pad, size - 2 * pad, size - 2 * pad)
      return c.toDataURL('image/png')
    },
    { icon, size },
  )
  save(path, url)
}
await browser.close()
