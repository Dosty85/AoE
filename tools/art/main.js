import * as THREE from 'three'
import { KEY, RES, pack, shoot, trim } from './studio.js'
import { foodBasket, goldPile, stonePile, woodPile } from './icons.js'
import { BUILDINGS, STYLES, buildingsOf, frameBox, frameName, framesOf, spots } from './buildings/index.js'
import { DIRS } from './buildings/pieces.js'
import { creatures, FLAMES, flame, puff } from './life.js'
import { relic } from './relic.js'
import { campfire, crater, meteor, wreck } from './gifts.js'
import { ANIMALS } from './units/animals.js'
import { ARCHERS } from './units/archers.js'
import { PROJECTILES, SIGHTS, UNITS } from './units/index.js'
import { INFANTRY } from './units/infantry.js'
import { VILLAGERS } from './units/villager.js'
import { BIOMES, GREEN, landscape, oak, stoneMine } from './nature.js'
import { GROUNDS, ground, isShared } from './ground.js'

const BLUE = 0x2456c8 // ikony v panelu
const RED = 0xc4261d
// Kolik px obrázku připadá na px hry při zoomu 1. Ve dvojnásobku by se budovy a stovky snímků jednotek nevešly do paměti.
const NATION_RES = 1.5
const UNIT_RES = 1.5
const HUGE_RES = 1.0 // vozy, stroje a lodě
const resOf = ({ box, res }) => res ?? (box.x1 - box.x0 > 380 ? HUGE_RES : UNIT_RES)
const url = (c, q = 0.9) => c.toDataURL('image/webp', q)

const ALPHA_STEP = 12
/** Průhlednost v hrubších schodech: na měkkém stínu to není vidět a soubor je o třetinu menší. */
const LEVELS = Uint8ClampedArray.from({ length: 256 }, (_, a) => (a > 249 ? 255 : a < 18 ? 0 : Math.round(a / ALPHA_STEP) * ALPHA_STEP))
function coarseAlpha(canvas) {
  const ctx = canvas.getContext('2d')
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = LEVELS[img.data[i]]
  ctx.putImageData(img, 0, 0)
  return canvas
}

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

/** Budova v klíčové barvě i s místy, kde hoří a kouří se z ní. */
function snapBuilding(id, civ, opts) {
  const { build, overlay, fires, smoke, chimney } = BUILDINGS[id]
  const g = build(KEY, civ, opts)
  const { box, reach } = frameBox(g, { ground: !overlay })
  const marks = { fires: spots(g, fires, opts), smoke: spots(g, chimney && STYLES[civ].chimney ? chimney(opts) : smoke, opts) }
  if (isWall(id) && opts.piece !== 'post') g.add(...neighbours(g, DIRS[opts.piece]))
  return { ...snap(g, box, { reach, ground: !overlay && !isWall(id), res: NATION_RES }), ...marks }
}
/** Neviditelné pokračování zdi na obě strany: zastíní konce ramene, jinak by na každém spoji svítil proužek. */
function neighbours(arm, [x, z]) {
  return [-0.5, 0.5].map((d) => {
    const g = arm.clone()
    g.traverse((o) => o.material && (o.material = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })))
    g.position.set(x * d, 0, z * d)
    return g
  })
}
/** Zdi mají stín zvlášť, hra ho kreslí pod celou řadu. Jinak by padal na sousední dílky. */
const isWall = (id) => id.endsWith('Wall')
function snapShade(id, civ, opts) {
  const g = BUILDINGS[id].build(KEY, civ, opts)
  const { box, reach } = frameBox(g)
  return snap(g, box, { reach, only: 'shadow', res: NATION_RES })
}

/** Místa z `snapBuilding` pro manifest: jméno snímku → [[x, y]] v px při zoomu 1 vůči kotvě. */
const marked = (shots, names, what) => {
  const found = names.filter((n) => shots[n][what]?.length)
  return found.length ? { [what]: Object.fromEntries(found.map((n) => [n, shots[n][what]])) } : {}
}

/** Atlasy: jméno → [část, vlastnosti, funkce, která nafotí snímky]. Každý se renderuje ve vlastní stránce. */
const ATLASES = {
  life: ['life', {}, () => {
    const f = {}
    for (const [name, model] of creatures()) f[name] = snap(model, { x0: -50, x1: 50, y0: -50, y1: 50 }, { ground: false, reach: 0.6 })
    for (let i = 0; i < 4; i++) f[`smoke_${i}`] = puff(i)
    for (let i = 0; i < FLAMES; i++) f[`flame_${i}`] = flame(i)
    return f
  }],
  relic: ['relic', {}, () => {
    const box = { x0: -60, x1: 90, y0: -80, y1: 50 }
    return { relic: snap(relic(), box), goldPile: snap(goldPile(), box) } // co leží na zemi a sbírá se
  }],
}
for (const biome of BIOMES)
  ATLASES[`nature_${biome}`] = ['nature', { biome }, () => {
    const f = {}
    for (const [name, model, box, reach] of landscape(biome)) f[name] = snap(model, box, { reach })
    return f
  }]
ATLASES.sites = ['sites', { nature: true }, () => ({
  wreck: snap(wreck(), { x0: -145, x1: 255, y0: -160, y1: 100 }, { reach: 2.4 }),
  meteor: snap(meteor(), { x0: -50, x1: 50, y0: -70, y1: 40 }, { reach: 1, ground: false }),
  crater: trim(crater()),
  campfire: snap(campfire(), { x0: -50, x1: 60, y0: -40, y1: 35 }, { reach: 1 }),
})]
/** Snímek jednotky nebo střely, `i` = pořadí v animaci. */
const frame = (u, anim, i, d) => {
  const { frames, once } = u.anims[anim]
  return snap(u.build(KEY, anim, i / (once ? Math.max(1, frames - 1) : frames), d), u.box, { passes: 30, reach: u.reach, ground: u.ground !== false, res: resOf(u), faint: 24 })
}
for (const civ of [undefined, ...Object.keys(STYLES)])
  ATLASES[`nation_${civ ?? 'shared'}`] = ['nations', { team: true, civ, resolution: NATION_RES }, () => {
    const f = {}
    for (const id of buildingsOf(civ))
      for (const [name, opts] of framesOf(id)) {
        f[frameName(name, civ)] = snapBuilding(id, civ ?? 'britons', opts)
        if (isWall(id)) f[frameName(name.replace('_', '_shade_'), civ)] = snapShade(id, civ ?? 'britons', opts)
      }
    return f
  }]
const MODELS = { ...UNITS, ...SIGHTS }
for (const [kind, u] of Object.entries(MODELS))
  ATLASES[kind] = ['units', { team: true, resolution: resOf(u) }, () => {
    const f = {}
    for (const anim of Object.keys(u.anims)) for (const d of u.anims[anim].faces ?? u.faces ?? [0, 1, 2, 3, 4, 5, 6, 7]) for (let i = 0; i < u.anims[anim].frames; i++) f[`${kind}_${anim}_${d}_${i}`] = frame(u, anim, i, d)
    return f
  }]
// střely letí doprava, hra je natočí: shot_arrow_0
ATLASES.projectiles = ['projectiles', { resolution: UNIT_RES }, () => {
  const f = {}
  for (const [name, u] of Object.entries(PROJECTILES)) for (let i = 0; i < u.anims.fly.frames; i++) f[`shot_${name}_${i}`] = frame(u, 'fly', i, 0)
  return f
}]

const PEDESTRIANS = ['piper', ...Object.keys({ ...VILLAGERS, ...INFANTRY, ...ARCHERS })]
const square = (cx, cy, r) => ({ x0: cx - r, x1: cx + r, y0: cy - r, y1: cy + r })
const PORTRAIT = 96 // px

/** Portrét do panelu: u pěšáka hlava a trup, u jezdce i kůň, stroj, loď a zvíře celé. */
function portrait(kind, u, anim = 'idle') {
  const foot = PEDESTRIANS.includes(kind)
  const lurks = kind === 'kraken' // v klidu je pod hladinou
  const model = u.build(KEY, lurks ? 'fight' : anim, 0, foot || lurks ? 0 : (u.faces?.[0] ?? 7))
  let view = kind === 'golem' ? square(0, -66, 38) : foot ? square(1, -47, 26) : square(4, -56, 50)
  if (lurks) view = square(0, -58, 66)
  else if (resOf(u) <= HUGE_RES || kind in ANIMALS || kind === 'merchant') {
    const { canvas, anchorX, anchorY } = trim(shoot(model, u.box, { passes: 1, ground: false, res: 1 }), 200)
    view = square(canvas.width / 2 - anchorX, canvas.height / 2 - anchorY, Math.max(canvas.width, canvas.height) * 0.52)
  }
  const { canvas } = shoot(model, view, { passes: 40, reach: u.reach, ground: false, res: PORTRAIT / (view.x1 - view.x0) })
  free(model)
  return { canvas, anchorX: PORTRAIT / 2, anchorY: PORTRAIT / 2 }
}
// jednotky se stahují, až když jsou potřeba, portrét ale panel chce hned
ATLASES.portraits = ['icons', { team: true, resolution: 2 }, () => Object.fromEntries(Object.entries(UNITS).flatMap(([kind, u]) =>
  u.looks ? u.looks.map((l) => [`portrait_${kind}${l[0].toUpperCase()}${l.slice(1)}`, portrait(kind, u, l)]) : [[`portrait_${kind}`, portrait(kind, u)]]))]

window.renderAtlas = (name) => {
  const [, opt, frames] = ATLASES[name]
  const q = name.startsWith('nature') ? 0.84 : 0.8
  const shots = frames()
  return pack(shots, 4096).map(({ atlas, frames }) => {
    const names = Object.keys(frames)
    const entry = { ...opt, resolution: opt.resolution ?? RES, frames, ...marked(shots, names, 'fires'), ...marked(shots, names, 'smoke') }
    return { data: url(name.startsWith('nature') ? atlas : coarseAlpha(atlas), q), size: [atlas.width, atlas.height], entry }
  })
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
  return {
    wood: icon(woodPile(), square(0, -9, 32)),
    food: icon(foodBasket(), square(0, -9, 24)),
    gold: icon(goldPile(), square(0, -7, 22)),
    stone: icon(stonePile(), square(0, -10, 33)),
    pop: icon(UNITS.villager.build(BLUE, 'idle', 0, 0), square(0, -54, 13), { ground: false }),
  }
}

/** Co všechno se dá vyrobit ([úloha, část, funkce, argumenty]) a popis animací. */
window.overview = () => ({
  all: [
    ...Object.entries(ATLASES).map(([name, [part]]) => [name, part, 'renderAtlas', name]),
    ...BIOMES.map((b) => [`grounds_${b}`, 'grounds', 'renderGrounds', b]),
    ['icons', 'icons', 'renderIcons'],
  ],
  units: Object.fromEntries(Object.entries(MODELS).map(([k, u]) => [k, Object.fromEntries(Object.entries(u.anims).map(([n, { frames, time, once }]) => [n, { frames, time, once: !!once }]))])),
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
    snap(BUILDINGS.townCenter.build(BLUE, 'britons'), LARGE, { reach: 3.8 }),
    snap(BUILDINGS.barracks.build(RED, 'britons'), LARGE, { reach: 3.4 }),
    snap(BUILDINGS.house.build(BLUE, 'britons'), LARGE, { reach: 1.6 }),
    snap(oak(11, 0, { greens: GREEN }), { x0: -90, x1: 210, y0: -230, y1: 70 }, { reach: 2.4 }),
    snap(stoneMine(15), tile, { reach: 1 }),
    snap(UNITS.villager.build(BLUE, 'chop', 0.3, 7), tile, { reach: 1.1 }),
    snap(UNITS.manAtArms.build(RED, 'fight', 0.3, 1), tile, { reach: 1.1 }),
  ]
  for (const s of shots) {
    ctx.drawImage(s.canvas, x, c.height - 10 - s.canvas.height)
    x += s.canvas.width + 10
  }
  return c.toDataURL('image/png')
}
