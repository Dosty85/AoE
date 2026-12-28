// Stránka pro kontaktní archy, spouští ji sheet.mjs.
import { shoot, trim } from '../studio.js'
import { unit } from '../units.js'
import { BUILDINGS, frameBox, framesOf, spots } from './index.js'

const TEAM = 0x2456c8
const free = (g) => g.traverse((o) => (o.geometry?.dispose(), o.dispose?.()))
const idOf = (name) => Object.keys(BUILDINGS).filter((b) => framesOf(b).some(([n]) => n === name))[0]

/** Z názvů budov nebo snímků udělá seznam snímků. */
window.frameNames = (ids) => ids.flatMap((id) => (BUILDINGS[id] ? framesOf(id).map(([n]) => n) : [id]))

window.shot = (name, civ, { passes, res }) => {
  const id = idOf(name)
  const { overlay, fires, smoke } = BUILDINGS[id]
  const start = performance.now()
  const [, opts] = framesOf(id).find(([n]) => n === name)
  const g = BUILDINGS[id].build(TEAM, civ, opts)
  const { box, reach } = frameBox(g, { ground: !overlay })
  const parts = g.children.reduce((n, m) => n + m.count, 0)
  const marks = spots(g, [...fires, ...smoke], opts)
  const s = trim(shoot(g, box, { passes, res, reach, ground: !overlay }))
  free(g)
  return { url: s.canvas.toDataURL('image/png'), w: s.canvas.width, h: s.canvas.height, ax: s.anchorX, ay: s.anchorY, marks, note: `${name} ${civ} ${parts} dílů ${Math.round(performance.now() - start)} ms` }
}

window.villager = (res) => {
  const g = unit('villager', TEAM, 'idle', 0, 0)
  const s = trim(shoot(g, { x0: -40, x1: 60, y0: -90, y1: 30 }, { passes: 24, res, reach: 1.1 }))
  free(g)
  return s.canvas.toDataURL('image/png')
}

const load = (url) =>
  new Promise((ok) => {
    const img = new Image()
    img.onload = () => ok(img)
    img.src = url
  })

/** Mřížka: řádky budovy, sloupce národy, u každé stojí vesničan pro měřítko. */
window.compose = async (rows, man, { zoom, res, fires }) => {
  const f = zoom / res
  const widths = rows[0].map((_, c) => Math.max(...rows.map((r) => r[c].w * f)) + 24 + 30 * zoom)
  const heights = rows.map((r) => Math.max(...r.map((s) => s.h * f)) + 26)
  const c = document.createElement('canvas')
  c.width = widths.reduce((a, b) => a + b, 0)
  c.height = heights.reduce((a, b) => a + b, 0)
  const ctx = c.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = '#6f8440'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.font = '12px sans-serif'
  const m = await load(man)
  let y = 0
  for (const [r, row] of rows.entries()) {
    let x = 0
    for (const [i, s] of row.entries()) {
      const top = y + heights[r] - 6 - s.h * f
      ctx.drawImage(await load(s.url), x + 6, top, s.w * f, s.h * f)
      ctx.fillStyle = '#ff2'
      if (fires) for (const [px, py] of s.marks) ctx.fillRect(x + 3 + s.ax * f + px * zoom, top + s.ay * f + py * zoom - 3, 7, 7)
      ctx.drawImage(m, x + widths[i] - 34 * zoom, y + heights[r] - 4 - m.height * f, m.width * f, m.height * f)
      ctx.fillStyle = '#fff'
      ctx.fillText(s.note, x + 6, y + 13)
      x += widths[i]
    }
    y += heights[r]
  }
  return c.toDataURL('image/png')
}
