import { Biome } from '@shared/match'
import { GameMap, MapTile, tileAt } from '@shared/types'

// Co kde roste. Vybírá z modelů v tools/art/nature.js, stejná mapa vypadá vždy stejně.

/** Druh, počet variant a jak je častý. */
type Plant = [kind: string, variants: number, weight: number]

interface Land {
  trees: { edge: Plant[]; deep: Plant[] } // kraj a vnitřek lesa
  under: Plant[] // podrost: mezi stromy a na kraji lesa
  meadow: Plant[] // louky
  rocky: Plant[] // kamenitá místa
  open: Plant[] // zbytek plání
  shore: Plant[] // souš u vody
  water: Plant[] // voda u břehu
  wet: number // jak hustě u břehu roste
}

const LANDS: Record<Biome, Land> = {
  temperate: {
    trees: {
      edge: [['tree_oak', 4, 4], ['tree_beech', 3, 3], ['tree_birch', 3, 3], ['tree_pine', 3, 2], ['tree_spruce', 4, 3], ['tree_dead', 2, 0.4]],
      deep: [['tree_oak', 4, 3], ['tree_beech', 3, 4], ['tree_pine', 3, 1], ['tree_spruce', 4, 5]],
    },
    under: [['fern', 3, 5], ['bush', 3, 4], ['mushrooms', 3, 1.5], ['log', 2, 1], ['tallgrass', 3, 2], ['rocks', 3, 0.6]],
    meadow: [['flowers', 4, 6], ['tallgrass', 3, 2], ['tuft', 3, 2]],
    rocky: [['rocks', 3, 2], ['pebbles', 3, 4], ['tallgrass', 3, 1]],
    open: [['tuft', 3, 6], ['pebbles', 3, 1], ['bush', 3, 0.5], ['tallgrass', 3, 1]],
    shore: [['reeds', 3, 3], ['tallgrass', 3, 3], ['pebbles', 3, 2], ['driftwood', 1, 0.6]],
    water: [['reeds', 3, 4], ['lilies', 2, 4]],
    wet: 1.1,
  },
  autumn: {
    trees: {
      edge: [['tree_oak', 4, 4], ['tree_birch', 3, 4], ['tree_beech', 3, 4], ['tree_pine', 2, 1], ['tree_spruce', 3, 1.5], ['tree_dead', 2, 0.6]],
      deep: [['tree_beech', 3, 5], ['tree_oak', 4, 4], ['tree_spruce', 3, 2]],
    },
    under: [['leaves', 3, 6], ['fern', 3, 3], ['bush', 3, 3], ['mushrooms', 3, 2.5], ['log', 2, 1]],
    meadow: [['tallgrass', 3, 5], ['flowers', 2, 4], ['tuft', 3, 2]],
    rocky: [['rocks', 3, 2], ['pebbles', 3, 4], ['bush', 3, 1]],
    open: [['tuft', 3, 5], ['tallgrass', 3, 2], ['pebbles', 3, 1], ['bush', 3, 0.6]],
    shore: [['reeds', 3, 4], ['tallgrass', 3, 3], ['pebbles', 3, 2], ['driftwood', 1, 0.8]],
    water: [['reeds', 3, 1]],
    wet: 0.6,
  },
  mediterranean: {
    trees: {
      edge: [['tree_olive', 4, 5], ['tree_oak', 3, 2], ['tree_cypress', 4, 3], ['tree_umbrella', 3, 3], ['tree_palm', 2, 0.8], ['tree_dead', 2, 0.3]],
      deep: [['tree_umbrella', 3, 4], ['tree_oak', 3, 4], ['tree_cypress', 4, 3]],
    },
    under: [['bush', 3, 4], ['drybush', 3, 3], ['tallgrass', 3, 3], ['rocks', 3, 1], ['lavender', 2, 1]],
    meadow: [['flowers', 2, 4], ['lavender', 2, 3], ['tallgrass', 3, 2]],
    rocky: [['rocks', 3, 3], ['pebbles', 3, 4], ['cactus', 3, 1.5], ['agave', 2, 2], ['drybush', 3, 1]],
    open: [['tuft', 3, 4], ['tallgrass', 3, 3], ['drybush', 3, 1.5], ['pebbles', 3, 2], ['agave', 2, 0.4]],
    shore: [['shells', 2, 3], ['driftwood', 1, 1], ['pebbles', 3, 2], ['tallgrass', 3, 2]],
    water: [['reeds', 3, 1]],
    wet: 0.35,
  },
  jungle: {
    trees: {
      edge: [['tree_palm', 4, 5], ['tree_broad', 4, 4], ['tree_bamboo', 3, 2], ['tree_kapok', 4, 2], ['tree_dead', 1, 0.2]],
      deep: [['tree_broad', 4, 5], ['tree_kapok', 4, 5], ['tree_bamboo', 3, 1.5], ['tree_palm', 4, 1]],
    },
    under: [['bigleaf', 3, 6], ['fern', 3, 6], ['bush', 3, 3], ['log', 2, 1], ['mushrooms', 2, 0.8], ['flowers', 3, 1]],
    meadow: [['flowers', 3, 5], ['tallgrass', 2, 3], ['bigleaf', 3, 1]],
    rocky: [['rocks', 3, 3], ['pebbles', 2, 2], ['fern', 3, 3]],
    open: [['tuft', 3, 5], ['fern', 3, 2], ['bush', 3, 1.5], ['bigleaf', 3, 1], ['tallgrass', 2, 2]],
    shore: [['reeds', 3, 1.5], ['shells', 2, 2], ['driftwood', 1, 1], ['bigleaf', 3, 2], ['fern', 3, 2]],
    water: [['lilies', 3, 5], ['reeds', 3, 3]],
    wet: 1.2,
  },
  snow: {
    trees: {
      edge: [['tree_spruce', 4, 6], ['tree_pine', 3, 3], ['tree_birch', 3, 2.5], ['tree_oak', 3, 1.2], ['tree_dead', 1, 0.5]],
      deep: [['tree_spruce', 4, 7], ['tree_pine', 3, 3]],
    },
    under: [['drift', 3, 3], ['bush', 3, 4], ['drybush', 3, 3], ['log', 2, 1.2], ['rocks', 3, 0.8]],
    meadow: [['tallgrass', 2, 4], ['tuft', 3, 5], ['drybush', 3, 1]],
    rocky: [['rocks', 3, 3], ['pebbles', 2, 3], ['drift', 3, 1]],
    open: [['tuft', 3, 3], ['drift', 3, 2], ['drybush', 3, 1], ['pebbles', 2, 1]],
    shore: [['reeds', 3, 3], ['driftwood', 1, 0.8], ['rocks', 3, 1], ['drift', 3, 2]],
    water: [['floe', 3, 3], ['reeds', 3, 1]],
    wet: 0.8,
  },
}
export const BIOMES = Object.keys(LANDS) as Biome[]

const kinds = (lists: Plant[][]): [string, number][] => lists.flat().map(([kind, n]) => [kind, n])
export const treeKinds = (b: Biome): [string, number][] => kinds(Object.values(LANDS[b].trees))
export const decorKinds = (b: Biome): [string, number][] => {
  const { trees: _, wet: __, ...zones } = LANDS[b]
  return kinds(Object.values(zones))
}

/** Stabilní pseudonáhoda 0–1 pro dlaždici. */
export function hash(gx: number, gy: number, salt = 0): number {
  let h = Math.imul(gx + 1, 374761393) ^ Math.imul(gy + 1, 668265263) ^ Math.imul(salt + 1, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Plynulý šum 0–1 s vlnou dlouhou `scale` dlaždic: kde jsou louky a kde kamení. */
function noise(gx: number, gy: number, scale: number, salt: number): number {
  const [x, y] = [gx / scale, gy / scale]
  const [ix, iy] = [Math.floor(x), Math.floor(y)]
  const ease = (t: number): number => t * t * (3 - 2 * t)
  const [fx, fy] = [ease(x - ix), ease(y - iy)]
  const row = (j: number): number => hash(ix, iy + j, salt) * (1 - fx) + hash(ix + 1, iy + j, salt) * fx
  return row(0) * (1 - fy) + row(1) * fy
}

/** Vybere druh podle váhy, `h` = 0–1. */
function choose(list: Plant[], h: number): Plant {
  let left = h * list.reduce((n, [, , w]) => n + w, 0)
  return list.find(([, , w]) => (left -= w) < 0) ?? list[0]
}
const pick = (kind: string, n: number, h: number): string => `${kind}_${Math.floor(h * n)}`
export const variant = (kind: string, n: number, gx: number, gy: number): string => pick(kind, n, hash(gx, gy, 6))

function around(map: GameMap, gx: number, gy: number, is: (t: MapTile) => boolean): number {
  let n = 0
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const t = dx || dy ? tileAt(map, gx + dx, gy + dy) : undefined
      if (t && is(t)) n++
    }
  return n
}
const isWood = (t: MapTile): boolean => t.resource === 'wood'
const isWater = (t: MapTile): boolean => t.terrain === 'water'

export interface Placed {
  name: string
  x: number // posun od středu dlaždice, ať nic nestojí v řadách
  y: number
}
export interface ResourcePlaced extends Placed {
  tint: number
  scale: number
}

/** Strom, ložisko nebo keř na dlaždici se surovinou. */
/** Hejno ryb. Skutečné snímky mu střídá DecorLayer. */
export const FISH = 'shoal_0'

export function resourceSprite(map: GameMap, gx: number, gy: number): ResourcePlaced {
  const { resource, terrain } = tileAt(map, gx, gy)!
  const shift = (by: number) => ({ x: (hash(gx, gy, 1) - 0.5) * by * 2, y: (hash(gx, gy, 2) - 0.5) * by })
  if (resource === 'food' && terrain === 'water') return { name: FISH, x: 0, y: 0, tint: 0xffffff, scale: 1 }
  if (resource !== 'wood') {
    const kind = resource === 'food' ? 'berry' : resource!
    return { name: variant(kind, 3, gx, gy), ...shift(5), tint: 0xffffff, scale: 1 }
  }
  const deep = around(map, gx, gy, isWood) >= 7
  const list = LANDS[map.biome].trees[deep ? 'deep' : 'edge']
  // háj jednoho druhu, tu a tam přimíšený jiný
  const [cx, cy] = [gx + noise(gx, gy, 3, 8) * 5, gy + noise(gx, gy, 3, 9) * 5]
  const stray = hash(gx, gy, 4) < 0.3
  const [kind, n] = choose(list, stray ? hash(gx, gy, 12) : hash(Math.floor(cx / 6), Math.floor(cy / 6), 3))
  const light = Math.round(255 * ((deep ? 0.8 : 0.93) + hash(gx, gy, 10) * 0.07))
  return { name: pick(kind, n, hash(gx, gy, 5)), ...shift(14), tint: (light << 16) | (light << 8) | light, scale: 0.9 + hash(gx, gy, 11) * 0.2 }
}

/** Která skupina rostlin na dlaždici patří a kolik kusů se tam v průměru vejde. */
function zone(map: GameMap, gx: number, gy: number, t: MapTile): [keyof Omit<Land, 'trees' | 'wet'>, number] | null {
  if (t.terrain === 'shallow') return ['water', around(map, gx, gy, (n) => n.terrain !== 'shallow' && !isWater(n)) ? 0.12 : 0]
  if (isWater(t)) {
    const land = around(map, gx, gy, (n) => !isWater(n) && n.terrain !== 'shallow')
    return land ? ['water', noise(gx, gy, 4, 20) > 0.45 ? LANDS[map.biome].wet : 0.1] : null
  }
  if (t.resource) return isWood(t) ? ['under', 0.45] : null
  if (around(map, gx, gy, isWater)) return ['shore', noise(gx, gy, 4, 20) > 0.45 ? 1 : 0.35]
  const trees = around(map, gx, gy, isWood)
  if (trees) return ['under', 0.75 + trees * 0.17]
  const flowers = noise(gx, gy, 6, 21)
  if (flowers > 0.68) return ['meadow', 1.2 + (flowers - 0.68) * 5]
  if (noise(gx, gy, 5, 22) > 0.74) return ['rocky', 0.7]
  // i na pláni drží rostliny pohromadě a mezi nimi je volno
  return ['open', noise(gx, gy, 3, 24) > 0.6 ? 0.65 : 0.09]
}

/** Okrasa na dlaždici: hustá u lesa, na loukách a u vody, jinde jen tu a tam. */
export function decorFor(map: GameMap, gx: number, gy: number): Placed[] {
  const at = zone(map, gx, gy, tileAt(map, gx, gy)!)
  if (!at) return []
  const [name, mean] = at
  const out: Placed[] = []
  for (let i = 0; i < Math.ceil(mean); i++) {
    if (hash(gx, gy, 30 + i) > mean - i) continue
    const [kind, n] = choose(LANDS[map.biome][name], hash(gx, gy, 40 + i))
    // květiny jedné barvy rostou pohromadě
    const v = kind === 'flowers' ? hash(Math.floor(gx / 7), Math.floor(gy / 7), 23) : hash(gx, gy, 50 + i)
    out.push({ name: pick(kind, n, v), x: (hash(gx, gy, 60 + i) - 0.5) * 84, y: (hash(gx, gy, 70 + i) - 0.5) * 42 })
  }
  return out
}
