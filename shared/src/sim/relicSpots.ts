import { RELICS, arenaShift } from '../data/maps'
import { MapSize, MapType, isCrowded } from '../match'
import type { GameMap } from '../types'
import { imagesOf, rotate } from './mapgen'
import { explore, groundOf } from './pathfinding'
import { RNG } from './rng'
import { GameState, Vec, footprintDist } from './state'

const TRIES = 600
const CROWDED_TRIES = 6000 // stejné volné místo u osmi základen se v hustém lese hledá dlouho
const OWN_REACH = 22 // v plné hře leží vlastní relikvie nejdál tolik dlaždic do strany
const ON_ISLAND = 8 // na ostrově stačí kousek za městem
const EVEN = [1.12, 1.25, 1.5, 2.2] // o kolik smí mít jeden dál než druhý k té, o kterou se perou uprostřed; volněji, jen když to jinak nejde
/** Na jaké místo smí. Další řádek platí, jen když se podle předchozího na mapu nevejdou, hlavně na malou pro čtyři. */
const RULES = [
  { gap: 14, fair: 1.25, apart: 9, all: true },
  { gap: 13, fair: 1.25, apart: 9, all: true },
  { gap: 12, fair: 1.5, apart: 6, all: true },
  { gap: 12, fair: 1.5, apart: 6, all: false },
] as const
// gap = nejmíň dlaždic od každého Town Center, fair = o kolik smí být ke své nejbližší jeden dál než druhý,
// apart = nejmíň dlaždic mezi dvěma, all = ke každé dojdou hned všichni, jinak stačí každý ke své

/** Jak daleko to má každý hráč pěšky na každou dlaždici. Totéž potřebují i legendární místa, proto se to počítá jen jednou. */
export const waysFrom = (map: GameMap): Float64Array[] =>
  map.starts.map((s, k) => explore(groundOf(map, k), s.x + rotate([2, 0], s.turn)[0], s.y + rotate([2, 0], s.turn)[1]).cost)

/**
 * Rozloží relikvie z vlastních náhodných čísel, takže zbytek mapy nepohne. Každému hráči vyjde stejně daleko:
 * buď má každý roh svoji, nebo leží ve stejné vzdálenosti od všech. Na Ostrovech má každý svoje.
 */
export function placeRelics(state: GameState, seed: number, type: MapType, ways: readonly Float64Array[]): void {
  const { map } = state
  const { size, starts } = map
  const rng = new RNG(seed ^ 0x7e11c)
  const shift = arenaShift(type, map)
  const away = (x: number, y: number): number => Math.min(...starts.map((s) => Math.sqrt((s.x - x) ** 2 + (s.y - y) ** 2)))
  const free = (x: number, y: number): boolean => {
    if (x < 2 || y < 2 || x > size - 3 || y > size - 3) return false
    const t = map.tiles[y * size + x]
    if (t.blocked || t.resource || t.terrain === 'shallow') return false
    return !state.entities.some((e) => footprintDist(e, x, y) < 1.5)
  }
  const even = (far: readonly number[], most: number): boolean => Math.max(...far) < Infinity && Math.max(...far) <= Math.min(...far) * most
  const spread = (spots: readonly Vec[], apart: number): boolean => {
    const all = [...state.relics, ...spots]
    return all.every((a, i) => all.every((b, j) => j <= i || Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2) >= apart))
  }
  /** Jak daleko to má každý ke své nejbližší, kdyby přibyly i tyhle. */
  const nearest = (spots: readonly Vec[]): number[] => ways.map((cost) => Math.min(...[...state.relics, ...spots].map(({ x, y }) => cost[y * size + x])))
  const lay = (spots: Vec[]): void => void (state.relics = [...state.relics, ...spots])

  /** Každému `each` kusů na stejné místo vůči jeho Town Center. `fits` rozhoduje, kam vůbec smí. */
  const layOwn = (each: number, tries: number, reach: number, fair: number, fits: (at: Vec, k: number) => boolean): void => {
    for (let i = 0; i < tries && state.relics.length < each * starts.length; i++) {
      const [ox, oy] = [rng.int(-size, size), rng.int(-size, size)].map((v) => Math.round((v * reach) / size))
      const spots = starts.map(({ x, y, turn }) => rotate([ox, oy], turn).map((v, i) => v + (i ? y : x))).map(([x, y]) => ({ x, y }))
      if (spread(spots, RULES[0].apart) && spots.every((at, k) => free(at.x, at.y) && fits(at, k)) && even(nearest(spots), fair)) lay(spots)
    }
  }
  const from = (k: number, { x, y }: Vec): number => ways[k][y * size + x]

  if (type === 'islands') {
    const each = Math.max(1, Math.floor(RELICS[size as MapSize] / starts.length))
    layOwn(each, TRIES, size / 2, Infinity, (at, k) => away(at.x, at.y) >= ON_ISLAND && from(k, at) < Infinity)
    return
  }

  const images = imagesOf(type, size, starts.length)
  const want = Math.max(RELICS[size as MapSize], images.length)
  /** Jedna, o kterou se perou všichni: co nejblíž středu a pro každého stejně daleko. */
  const layMiddle = (gap: number): void => {
    const mid = (size - 1) / 2
    const spots: { x: number; y: number; d: number }[] = []
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (away(x, y) >= gap && free(x, y) && spread([{ x, y }], RULES[0].apart)) spots.push({ x, y, d: (x - mid) ** 2 + (y - mid) ** 2 })
    spots.sort((p, q) => p.d - q.d)
    for (const most of EVEN) {
      const best = spots.find((at) => even(ways.map((_, k) => from(k, at)), most) && (!state.relics.length || even(nearest([at]), RULES[2].fair)))
      if (best) return lay([{ x: best.x, y: best.y }])
    }
  }

  if (isCrowded(starts.length)) {
    // rohy a strany mapy nejsou stejně daleko od středu, takže má každý svoji u základny a o jednu se perou
    for (const { gap, fair } of RULES) layOwn(1, CROWDED_TRIES, OWN_REACH + shift, fair, (at, k) => away(at.x, at.y) >= gap + shift && from(k, at) < Infinity)
    layMiddle(RULES[0].gap + shift)
    return
  }
  if (want % images.length) layMiddle(RULES[0].gap + shift) // počet na všechny rohy nevychází
  for (let i = 0; i < TRIES * RULES.length && state.relics.length + images.length <= want; i++) {
    const { gap, fair, apart, all } = RULES[Math.floor(i / TRIES)]
    const [cx, cy] = [rng.int(2, size - 3), rng.int(2, size - 3)]
    const spots = images.map((im) => im(cx, cy)).map(([x, y]) => ({ x, y }))
    if (spread(spots, apart) && spots.every(({ x, y }) => free(x, y) && away(x, y) >= gap + shift && (!all || ways.every((cost) => cost[y * size + x] < Infinity))) && even(nearest(spots), fair)) lay(spots)
  }
  if (!state.relics.length) layMiddle(RULES[RULES.length - 1].gap + shift) // těsná mapa, do rohů se nevešly
}
