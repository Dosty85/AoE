import { KEY, RES, pack, shoot, trim } from './studio.js'
import * as buildings from './buildings.js'
import { creatures } from './life.js'
import { PROJECTILES, UNITS } from './units/index.js'
import { BIOMES, GREEN, landscape, oak, stoneMine } from './nature.js'
import { GROUNDS, ground, isShared } from './ground.js'

const BLUE = 0x2456c8 // ikony v panelu
const RED = 0xc4261d
const KINDS = { ...UNITS, soldier: UNITS.manAtArms } // `soldier` = jméno z první verze hry
const UNIT_RES = 1.5 // jednotek jsou stovky snímků, dvojnásobek by zabral moc paměti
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

const LARGE = { x0: -230, x1: 380, y0: -350, y1: 130 }
const SMALL = { x0: -110, x1: 170, y0: -190, y1: 70 }

/** Budovy v barvě hráče: jméno → [model, výřez, dosah stínu]. Novou stačí přidat sem. */
const BUILDINGS = {
  house: [buildings.house, SMALL, 1.6],
  barracks: [buildings.barracks, LARGE, 3.4],
  townCenter: [buildings.townCenter, LARGE, 3.8],
}

/** Atlasy: jméno → [část, vlastnosti, funkce, která nafotí snímky]. Každý se renderuje ve vlastní stránce. */
const ATLASES = {
  buildings: ['buildings', { team: true }, () => {
    const f = {}
    for (const [kind, [model, box, reach]] of Object.entries(BUILDINGS)) f[kind] = snap(model(KEY), box, { reach })
    ;[1, 3].forEach((size, i) => {
      f[`site_${i}`] = snap(buildings.site(size), LARGE, { reach: 1 + size * 0.8 })
      f[`rubble_${i}`] = snap(buildings.rubble(size), LARGE, { reach: 1 + size * 0.8 })
    })
    return f
  }],
  life: ['life', {}, () => {
    const f = {}
    for (const [name, model] of creatures()) f[name] = snap(model, { x0: -50, x1: 50, y0: -50, y1: 50 }, { ground: false, reach: 0.6 })
    return f
  }],
}
for (const biome of BIOMES)
  ATLASES[`nature_${biome}`] = ['nature', { biome }, () => {
    const f = {}
    for (const [name, model, box, reach] of landscape(biome)) f[name] = snap(model, box, { reach })
    return f
  }]
/** Snímek jednotky nebo střely, `i` = pořadí v animaci. */
const frame = (u, anim, i, d) => {
  const { frames, once } = u.anims[anim]
  return snap(u.build(KEY, anim, i / (once ? Math.max(1, frames - 1) : frames), d), u.box, { passes: 30, reach: u.reach, ground: u.ground !== false, res: UNIT_RES, faint: 24 })
}
for (const [kind, u] of Object.entries(KINDS))
  ATLASES[kind] = ['units', { team: true, resolution: UNIT_RES }, () => {
    const f = {}
    for (const anim of Object.keys(u.anims)) for (let d = 0; d < 8; d++) for (let i = 0; i < u.anims[anim].frames; i++) f[`${kind}_${anim}_${d}_${i}`] = frame(u, anim, i, d)
    return f
  }]
// střely letí doprava, hra je natočí: shot_arrow_0
ATLASES.projectiles = ['projectiles', { resolution: UNIT_RES }, () => {
  const f = {}
  for (const [name, u] of Object.entries(PROJECTILES)) for (let i = 0; i < u.anims.fly.frames; i++) f[`shot_${name}_${i}`] = frame(u, 'fly', i, 0)
  return f
}]

window.renderAtlas = (name) => {
  const [, opt, frames] = ATLASES[name]
  const q = name.startsWith('nature') ? 0.84 : 0.9
  return pack(frames(), 4096).map(({ atlas, frames }) => ({ data: url(atlas, q), size: [atlas.width, atlas.height], entry: { ...opt, resolution: opt.resolution ?? RES, frames } }))
}

/** Povrchy krajiny. Co má společné s mírným pásem, na to jen odkáže. */
window.renderGrounds = (biome) => Object.fromEntries(GROUNDS[biome].map((k) => [k, isShared(biome, k) ? null : url(ground(biome, k), 0.8)]))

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
    stone: icon(buildings.stonePile(), sq(0, -10, 33)),
    pop: icon(KINDS.villager.build(BLUE, 'idle', 0, 0), sq(0, -54, 13), { ground: false }),
    villager: icon(KINDS.villager.build(BLUE, 'idle', 0, 0), sq(0, -45, 22), { ground: false }),
    soldier: icon(KINDS.soldier.build(BLUE, 'idle', 0, 0), sq(2, -45, 22), { ground: false }),
    house: icon(buildings.house(BLUE), sq(4, -48, 80)),
    barracks: icon(buildings.barracks(BLUE), sq(0, -45, 185), { reach: 3.4 }),
  }
}

/** Co všechno se dá vyrobit ([úloha, část, funkce, argumenty]) a popis animací. */
window.overview = () => ({
  all: [
    ...Object.entries(ATLASES).map(([name, [part]]) => [name, part, 'renderAtlas', name]),
    ...BIOMES.map((b) => [`grounds_${b}`, 'grounds', 'renderGrounds', b]),
    ['icons', 'icons', 'renderIcons'],
  ],
  units: Object.fromEntries(Object.entries(KINDS).map(([k, u]) => [k, Object.fromEntries(Object.entries(u.anims).map(([n, { frames, time, once }]) => [n, { frames, time, once: !!once }]))])),
})

/** Náhled vybraných modelů vedle sebe: `npm run art -- --preview`. */
window.preview = () => {
  const c = document.createElement('canvas')
  c.width = 2300
  c.height = 760
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#6f8440'
  ctx.fillRect(0, 0, c.width, c.height)
  let x = 10
  const tile = { x0: -90, x1: 130, y0: -110, y1: 70 }
  const shots = [
    snap(buildings.townCenter(BLUE), LARGE, { reach: 3.8 }),
    snap(buildings.barracks(RED), LARGE, { reach: 3.4 }),
    snap(buildings.house(BLUE), LARGE, { reach: 1.6 }),
    snap(oak(11, 0, { greens: GREEN }), { x0: -90, x1: 210, y0: -230, y1: 70 }, { reach: 2.4 }),
    snap(stoneMine(15), tile, { reach: 1 }),
    snap(KINDS.villager.build(BLUE, 'chop', 0.3, 7), tile, { reach: 1.1 }),
    snap(KINDS.soldier.build(RED, 'fight', 0.3, 1), tile, { reach: 1.1 }),
  ]
  for (const s of shots) {
    ctx.drawImage(s.canvas, x, c.height - 10 - s.canvas.height)
    x += s.canvas.width + 10
  }
  return c.toDataURL('image/png')
}
