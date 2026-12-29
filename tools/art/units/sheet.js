import { shoot, trim } from '../studio.js'
import { PROJECTILES, SIGHTS, UNITS } from './index.js'

const ALL = { ...UNITS, ...SIGHTS, ...PROJECTILES }

// Kontrolní archy: vybrané jednotky, animace, směry a snímky vedle sebe na trávě.

const RES = 1.5
const free = (g) => g.traverse((o) => (o.geometry?.dispose(), o.material?.dispose()))
const frameTime = ({ frames, once }, i) => i / (once ? Math.max(1, frames - 1) : frames)

function photo(id, team, anim, i, dir) {
  const u = ALL[id]
  const g = u.build(team, anim, frameTime(u.anims[anim], i), dir)
  const s = trim(shoot(g, u.box, { passes: 30, reach: u.reach, res: RES, ground: u.ground !== false, faint: 24 }), 24)
  free(g)
  return s
}

/** `rows` = řádky po snímcích [jednotka, animace, snímek, směr]. Vrací PNG. */
window.sheet = (rows, team, zoom) => {
  const shots = rows.map((r) => r.map((a) => ({ name: a.join(' '), ...photo(a[0], team, a[1], a[2], a[3]) })))
  const k = zoom / RES
  const size = (s) => [s.anchorX, s.canvas.width - s.anchorX, s.anchorY, s.canvas.height - s.anchorY]
  const pad = 6
  const heights = shots.map((r) => [2, 3].map((i) => Math.max(...r.map((s) => size(s)[i])) * k))
  const widths = shots.map((r) => r.reduce((n, s) => n + s.canvas.width * k + pad, 0))
  const c = document.createElement('canvas')
  c.width = Math.ceil(Math.max(...widths))
  c.height = Math.ceil(heights.reduce((n, [a, b]) => n + a + b + pad + 10, 0))
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#6f8440'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.font = '10px sans-serif'
  let y = 0
  shots.forEach((r, i) => {
    let x = 0
    for (const s of r) {
      ctx.drawImage(s.canvas, x, y + heights[i][0] - s.anchorY * k + 10, s.canvas.width * k, s.canvas.height * k)
      ctx.fillStyle = '#fff'
      ctx.fillText(s.name, x + 2, y + 9)
      x += s.canvas.width * k + pad
    }
    y += heights[i][0] + heights[i][1] + pad + 10
  })
  return c.toDataURL('image/png')
}

/** Kolik px zabere jednotka v atlasu při dané hustotě: změří každý druhý směr a zbytek dopočítá. */
window.area = (id) => {
  let n = 0
  for (const [anim, spec] of Object.entries(ALL[id].anims))
    for (const d of [0, 1, 2, 5]) for (const i of new Set([0, spec.frames >> 1])) n += (({ canvas }) => (canvas.width + 6) * (canvas.height + 6))(photo(id, 0xaa00aa, anim, i, d)) * ((spec.frames * 8) / (4 * new Set([0, spec.frames >> 1]).size))
  return n
}
window.units = () => Object.fromEntries(Object.entries(ALL).map(([k, u]) => [k, u.anims]))
