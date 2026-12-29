import { RELICS } from '../data/maps'
import type { MapSize, MapType } from '../match'
import { imagesOf, rotate } from './mapgen'
import { explore, groundOf } from './pathfinding'
import { RNG } from './rng'
import { GameState, Vec, footprintDist } from './state'

const TRIES = 600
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

/**
 * Rozloží relikvie z vlastních náhodných čísel, takže zbytek mapy nepohne. Každému hráči vyjde stejně daleko:
 * buď má každý roh svoji, nebo leží ve stejné vzdálenosti od všech. Na Ostrovech má každý svoje.
 */
export function placeRelics(state: GameState, seed: number, type: MapType): void {
  const { map } = state
  const { size, starts } = map
  const rng = new RNG(seed ^ 0x7e11c)
  const ways = starts.map((s, k) => explore(groundOf(map, k), s.x + rotate([2, 0], s.turn)[0], s.y + rotate([2, 0], s.turn)[1]).cost)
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
  const lay = (spots: Vec[]): void => void (state.relics = [...state.relics, ...spots])

  if (type === 'islands') {
    const each = Math.max(1, Math.floor(RELICS[size as MapSize] / starts.length))
    for (let i = 0; i < TRIES && state.relics.length < each * starts.length; i++) {
      const [ox, oy] = [rng.int(-size, size), rng.int(-size, size)].map((v) => Math.round(v / 2))
      if (Math.sqrt(ox * ox + oy * oy) < ON_ISLAND) continue
      const spots = starts.map(({ x, y, turn }) => rotate([ox, oy], turn).map((v, i) => v + (i ? y : x))).map(([x, y]) => ({ x, y }))
      if (spread(spots, RULES[0].apart) && spots.every(({ x, y }, k) => free(x, y) && ways[k][y * size + x] < Infinity)) lay(spots)
    }
    return
  }

  const images = imagesOf(type, size, starts.length)
  const want = Math.max(RELICS[size as MapSize], images.length)
  /** Jedna, o kterou se perou všichni: co nejblíž středu a pro každého stejně daleko. */
  const layMiddle = (gap: number): void => {
    const mid = (size - 1) / 2
    const spots: { x: number; y: number; d: number }[] = []
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (away(x, y) >= gap && free(x, y)) spots.push({ x, y, d: (x - mid) ** 2 + (y - mid) ** 2 })
    spots.sort((p, q) => p.d - q.d)
    for (const most of EVEN) {
      const best = spots.find(({ x, y }) => even(ways.map((cost) => cost[y * size + x]), most))
      if (best) return lay([{ x: best.x, y: best.y }])
    }
  }

  if (want % images.length) layMiddle(RULES[0].gap) // počet na všechny rohy nevychází
  for (let i = 0; i < TRIES * RULES.length && state.relics.length + images.length <= want; i++) {
    const { gap, fair, apart, all } = RULES[Math.floor(i / TRIES)]
    const [cx, cy] = [rng.int(2, size - 3), rng.int(2, size - 3)]
    const spots = images.map((im) => im(cx, cy)).map(([x, y]) => ({ x, y }))
    if (spread(spots, apart) && spots.every(({ x, y }) => free(x, y) && away(x, y) >= gap && (!all || ways.every((cost) => cost[y * size + x] < Infinity))) && even(ways.map((cost) => Math.min(...[...state.relics, ...spots].map(({ x, y }) => cost[y * size + x]))), fair)) lay(spots)
  }
  if (!state.relics.length) layMiddle(RULES[RULES.length - 1].gap) // těsná mapa, do rohů se nevešly
}
