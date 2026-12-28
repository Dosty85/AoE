import { RES, pack, shoot, trim } from './studio.js'
import * as nature from './nature.js'
import * as buildings from './buildings.js'
import { ANIMS, unit } from './units.js'
import { GROUNDS, ground } from './ground.js'

const TEAMS = [0x2456c8, 0xc4261d]
const UNIT_RES = 1.5 // jednotek jsou stovky snímků, dvojnásobek by zabral přes 250 MB paměti
const url = (c, q = 0.9) => c.toDataURL('image/webp', q)

function free(group) {
  group.traverse((o) => {
    o.geometry?.dispose()
    o.dispose?.()
  })
}
const snap = (group, box, opt) => {
  const s = trim(shoot(group, box, opt), opt?.faint)
  free(group)
  return s
}

const TREE = { x0: -90, x1: 210, y0: -230, y1: 70 }
const TILE = { x0: -90, x1: 130, y0: -110, y1: 70 }
const LARGE = { x0: -230, x1: 380, y0: -350, y1: 130 }

/** Budovy, příroda a okrasa v jednom atlasu. */
window.renderWorld = () => {
  const f = {}
  TEAMS.forEach((team, i) => {
    f[`house_${i}`] = snap(buildings.house(team), { x0: -110, x1: 170, y0: -190, y1: 70 }, { reach: 1.6 })
    f[`barracks_${i}`] = snap(buildings.barracks(team), LARGE, { reach: 3.4 })
    f[`townCenter_${i}`] = snap(buildings.townCenter(team), LARGE, { reach: 3.8 })
  })
  ;[1, 3].forEach((size, i) => {
    f[`site_${i}`] = snap(buildings.site(size), LARGE, { reach: 1 + size * 0.8 })
    f[`rubble_${i}`] = snap(buildings.rubble(size), LARGE, { reach: 1 + size * 0.8 })
  })
  const greens = [undefined, [0x4d7030, 0x5c7f35, 0x41622a, 0x6d8c3e], [0x6c7d2e, 0x7d8c36, 0x5c6e28, 0x8f9a42], undefined]
  greens.forEach((g, i) => (f[`oak_${i}`] = snap(nature.oak(11 + i * 5, 1.62 + i * 0.09, g), TREE, { reach: 2.4 })))
  for (let i = 0; i < 3; i++) f[`pine_${i}`] = snap(nature.pine(31 + i * 7, 1.8 + i * 0.16), TREE, { reach: 2.4 })
  for (let i = 0; i < 2; i++) f[`stump_${i}`] = snap(nature.stump(3 + i), TILE, { reach: 0.8 })
  for (let i = 0; i < 3; i++) {
    f[`gold_${i}`] = snap(nature.goldMine(5 + i), TILE, { reach: 1 })
    f[`berry_${i}`] = snap(nature.berryBush(6 + i), TILE, { reach: 1 })
    f[`tuft_${i}`] = snap(nature.grassTuft(2 + i), TILE, { reach: 0.6 })
    f[`flowers_${i}`] = snap(nature.flowers(1 + i), TILE, { reach: 0.6 })
    f[`pebbles_${i}`] = snap(nature.pebbles(8 + i), TILE, { reach: 0.6 })
  }
  const { atlas, frames } = pack(f, 4096)
  return { data: url(atlas), frames, resolution: RES, size: [atlas.width, atlas.height] }
}

/** Jeden druh jednotky v jedné barvě, všechny animace a směry. */
window.renderUnits = (kind, team) => {
  const f = {}
  for (const [anim, { frames }] of Object.entries(ANIMS[kind]))
    for (let d = 0; d < 8; d++)
      for (let i = 0; i < frames; i++) {
        const once = ANIMS[kind][anim].once
        const g = unit(kind, TEAMS[team], anim, i / (once ? frames - 1 : frames), d)
        f[`${kind}_${team}_${anim}_${d}_${i}`] = snap(g, { x0: -75, x1: 95, y0: -105, y1: 60 }, { passes: 30, reach: 1.1, res: UNIT_RES, faint: 24 })
      }
  const { atlas, frames } = pack(f, 4096)
  return { data: url(atlas), frames, resolution: UNIT_RES, size: [atlas.width, atlas.height] }
}

window.renderGrounds = () => Object.fromEntries(GROUNDS.map((k) => [k, url(ground(k), 0.86)]))

/** Čtvercové ikony do panelu. */
window.renderIcons = () => {
  const icon = (group, box, opt = {}) => {
    const { canvas } = shoot(group, box, { passes: 48, shadow: 0.3, reach: 2, ...opt })
    free(group)
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const ctx = c.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(canvas, 0, 0, 128, 128)
    return url(c)
  }
  const sq = (cx, cy, r) => ({ x0: cx - r, x1: cx + r, y0: cy - r, y1: cy + r })
  return {
    wood: icon(buildings.woodPile(), sq(0, -9, 32)),
    food: icon(buildings.foodBasket(), sq(0, -9, 24)),
    gold: icon(buildings.goldPile(), sq(0, -7, 22)),
    pop: icon(unit('villager', TEAMS[0], 'idle', 0, 0), sq(0, -54, 13), { ground: false }),
    villager: icon(unit('villager', TEAMS[0], 'idle', 0, 0), sq(0, -45, 22), { ground: false }),
    soldier: icon(unit('soldier', TEAMS[0], 'idle', 0, 0), sq(2, -45, 22), { ground: false }),
    house: icon(buildings.house(TEAMS[0]), sq(4, -48, 80)),
    barracks: icon(buildings.barracks(TEAMS[0]), sq(0, -45, 185), { reach: 3.4 }),
  }
}

window.unitInfo = () =>
  Object.fromEntries(Object.entries(ANIMS).map(([k, a]) => [k, Object.fromEntries(Object.entries(a).map(([n, { frames, time, once }]) => [n, { frames, time, once: !!once }]))]))

/** Náhled vybraných modelů vedle sebe: `npm run art -- --preview`. */
window.preview = () => {
  const c = document.createElement('canvas')
  c.width = 2300
  c.height = 760
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#6f8440'
  ctx.fillRect(0, 0, c.width, c.height)
  let x = 10
  const shots = [
    snap(buildings.townCenter(TEAMS[0]), LARGE, { reach: 3.8 }),
    snap(buildings.barracks(TEAMS[1]), LARGE, { reach: 3.4 }),
    snap(buildings.house(TEAMS[0]), LARGE, { reach: 1.6 }),
    snap(nature.oak(11), TREE, { reach: 2.4 }),
    snap(unit('villager', TEAMS[0], 'chop', 0.3, 7), TILE, { reach: 1.1 }),
    snap(unit('soldier', TEAMS[1], 'fight', 0.3, 1), TILE, { reach: 1.1 }),
  ]
  for (const s of shots) {
    ctx.drawImage(s.canvas, x, c.height - 10 - s.canvas.height)
    x += s.canvas.width + 10
  }
  return c.toDataURL('image/png')
}
