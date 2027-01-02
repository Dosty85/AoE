import { BUILDINGS, BuildingKind } from '../../data/buildings'
import { LAIR } from '../../data/nature'
import { UNITS } from '../../data/units'
import { tileAt } from '../../types'
import { canPlace, siteFree } from '../commands'
import { SeenSite, sitesFor } from '../legends/sites'
import { Ground, walkable } from '../pathfinding'
import { Entity, GameState, Vec, footprintDist, isUnit, reachOf } from '../state'
import { menace } from './giant'
import { Wave } from './memory'
import { knownGround, statsOf } from './recall'
import { View, once } from './view'

export const FAR = 0xffff

export interface WalkField {
  field: Uint16Array // vzdálenost každé dlaždice pochodem, zhruba v dlaždicích
  order: number[] // dostupné dlaždice od nejbližší
}

/** Jak daleko je to pochodem od nejbližší z budov. */
export function walkField(map: Ground, from: readonly { x: number; y: number; radius: number }[]): WalkField {
  const { size, tiles } = map
  const field = new Uint16Array(size * size).fill(FAR)
  const queue: number[] = []
  // vlastní brána je zavřená jen pro ostatní
  const shut = (i: number): boolean => tiles[i].blocked && (tiles[i].gate === undefined || !walkable(map, i % size, Math.floor(i / size)))
  for (const b of from) {
    const r = b.radius + 1
    const [cx, cy] = [Math.round(b.x), Math.round(b.y)]
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) {
        const i = y * size + x
        if (!walkable(map, x, y) || field[i] === 0) continue
        field[i] = 0
        queue.push(i)
      }
    }
  }
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k]
    const x = i % size
    const y = (i - x) / size
    for (let dy = y ? -1 : 0; dy <= (y < size - 1 ? 1 : 0); dy++) {
      for (let dx = x ? -1 : 0; dx <= (x < size - 1 ? 1 : 0); dx++) {
        const n = i + dy * size + dx
        if (field[n] !== FAR || shut(n)) continue
        if (dx && dy && (shut(i + dx) || shut(i + dy * size))) continue
        field[n] = field[i] + 1
        queue.push(n)
      }
    }
  }
  return { field, order: queue }
}

/** Mapa, jak ji počítač zná. */
export const terrain = (v: View): Ground => once(v, 'terrain', () => knownGround(v.state, v.me, v.seen, v.apart))

/** Jak je kam daleko z domova. */
export const homeWalk = (v: View): WalkField => once(v, 'home', () => walkField(terrain(v), [{ ...v.home, radius: 1 }]))
export const homeField = (v: View): Uint16Array => homeWalk(v).field

/** Dlaždice těsně kolem půdorysu, popořadě dokola. */
function ring(cx: number, cy: number, radius: number): [number, number][] {
  const r = radius + 1
  const out: [number, number][] = []
  for (let i = -r; i < r; i++) out.push([cx + i, cy - r])
  for (let i = -r; i < r; i++) out.push([cx + r, cy + i])
  for (let i = r; i > -r; i--) out.push([cx + i, cy + r])
  for (let i = r; i > -r; i--) out.push([cx - r, cy + i])
  return out
}

/** Zůstane po stavbě okolí průchozí? Volné dlaždice kolem musí tvořit jeden souvislý oblouk. */
export function keepsWay(map: Ground, cx: number, cy: number, radius: number): boolean {
  const free = ring(cx, cy, radius).map(([x, y]) => walkable(map, x, y))
  const edges = free.filter((f, i) => f !== free[(i + 1) % free.length]).length
  return edges === 2 || (edges === 0 && free[0])
}

const AROUND = 6 // tak daleko od půdorysu se hledá obchůzka

/** Dá se velká budova obejít, i když kolem ní stojí víc překážek? Kdo dnes dojde na jednu její stranu, dojde i na druhou. */
export function passable(map: Ground, cx: number, cy: number, radius: number): boolean {
  const inside = (x: number, y: number): boolean => Math.max(Math.abs(x - cx), Math.abs(y - cy)) <= radius
  const free = (x: number, y: number): boolean => !inside(x, y) && Math.max(Math.abs(x - cx), Math.abs(y - cy)) <= radius + AROUND && walkable(map, x, y)
  const left = new Set(ring(cx, cy, radius).filter(([x, y]) => walkable(map, x, y)).map(([x, y]) => y * map.size + x))
  const [first] = left
  if (first === undefined) return false
  const queue = [first]
  const seen = new Set(queue)
  for (let k = 0; k < queue.length && left.size; k++) {
    left.delete(queue[k])
    const x = queue[k] % map.size
    const y = (queue[k] - x) / map.size
    for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      const n = b * map.size + a
      if (seen.has(n) || !free(a, b)) continue
      seen.add(n)
      queue.push(n)
    }
  }
  return !left.size
}

const LAND_KEEP = 100 // kroků, po které platí přehled dostupných míst

/** Dá se k tomu z domova dojít po souši? Bez `land` platí přehled dostupných míst z domova. */
export function reachable(v: View, e: Pick<Entity, 'x' | 'y' | 'radius'>, land?: Uint16Array): boolean {
  const { mem, state } = v
  if (!land && (!mem.land || mem.land.until <= state.tick)) mem.land = { until: state.tick + LAND_KEEP, field: homeField(v) }
  const field = land ?? mem.land!.field
  const { size } = state.map
  return ring(Math.round(e.x), Math.round(e.y), e.radius).some(([x, y]) => x >= 0 && y >= 0 && x < size && y < size && field[y * size + x] !== FAR)
}

/** Kam dojde vlna, která se vylodila na cizím ostrově. */
export function waveLand(v: View, w: Wave, from: Vec): Uint16Array {
  if (!w.land || w.land.until <= v.state.tick) w.land = { until: v.state.tick + LAND_KEEP, field: walkField(terrain(v), [{ ...from, radius: 1 }]).field }
  return w.land.field
}

/** Legendární místa, o kterých ví. */
export const legends = (v: View): SeenSite[] => once(v, 'legends', () => sitesFor(v.state, v.me))

/** Jeskyně, ve které je podle něj saň. */
export const den = (v: View): SeenSite | undefined => legends(v).find((s) => s.kind === 'lair' && !s.taken)

const FRAY = 10 // tak blízko jeskyně nikdo nepracuje, když na saň jde vojsko

/** Vzbudil by ji ten, kdo tam pracuje? Kolem budovy se staví ze všech stran a živá zvěř ještě kus uteče. Vzbuzená je nebezpečná všude, kam doletí její oheň. */
export function stirs(v: View, at: Vec, radius = 0, run = 0): boolean {
  const lair = den(v)
  if (!lair) return false
  const calm = LAIR.near + 0.5 + (radius + 1) * 1.5 + run
  const reach = v.wild.some((e) => e.kind === 'san') ? LAIR.leash + UNITS.san.attack!.range : v.mem.waves.some((w) => w.lair !== undefined) ? FRAY : calm
  return dist2(lair, at) < Math.max(calm, reach) ** 2
}

/** Místo, kde by na vesničany mohl někdo útočit. `radius` má budova, která by tam stála, `run` je, kam až může utéct zvěř. */
export const unsafe = (v: View, at: Vec, radius = 0, run = 0): boolean =>
  stirs(v, at, radius, run) || v.mem.danger.some((d) => d.until > v.state.tick && dist2(d, at) < 81) || trampled(v, at) || covered(v.state, v.foes, at)

/** Dostřelí sem některá z budov? */
export const covered = (state: GameState, foes: readonly Entity[], at: Vec): boolean =>
  foes.some((f) => {
    if (isUnit(f.kind)) return false
    const range = statsOf(state, f).attack?.range
    return range !== undefined && footprintDist(f, at.x, at.y) < range + 3
  })

/** Je to tak blízko obra, že by odtamtud vesničan zase utíkal? */
function trampled(v: View, at: Vec): boolean {
  const giant = once(v, 'menace', () => menace(v))
  return !!giant && dist2(giant, at) < 81
}

const dist2 = (a: Vec, b: Vec): number => (a.x - b.x) ** 2 + (a.y - b.y) ** 2

/** Najde místo pro budovu co nejblíž bodu. `reach` je nejdál, kam smí. */
export function findSite(v: View, kind: BuildingKind, near: Vec, reach: number, byResource = false): Vec | null {
  const map = terrain(v) // ať nezastaví ani vlastní bránu
  const { radius } = BUILDINGS[kind]
  const field = homeField(v)
  const [nx, ny] = [Math.round(near.x), Math.round(near.y)]
  const found: { x: number; y: number; score: number }[] = []
  for (let y = ny - reach; y <= ny + reach; y++) {
    for (let x = nx - reach; x <= nx + reach; x++) {
      if (!canPlace(map, x, y, radius)) continue
      let score = Math.sqrt((x - nx) ** 2 + (y - ny) ** 2)
      if (score > reach) continue
      const around = ring(x, y, radius)
      if (!around.some(([a, b]) => walkable(map, a, b) && field[b * map.size + a] !== FAR)) continue
      // dvůr kolem skladů a okolí surovin zůstává volné pro nosiče
      if (!byResource) {
        if (v.built.some((b) => crowds(b, x, y, radius))) continue
        score += 3 * around.filter(([a, b]) => tileAt(map, a, b)?.resource).length
        score += around.filter(([a, b]) => !walkable(map, a, b)).length * 0.3
      }
      found.push({ x, y, score })
    }
  }
  found.sort((a, b) => a.score - b.score)
  // u velké budovy skoro vždycky něco stojí na dvou stranách, stačí když ji jde obejít
  const open = (s: Vec): boolean => keepsWay(map, s.x, s.y, radius) || (radius > 1 && passable(map, s.x, s.y, radius))
  return found.find((s) => open(s) && siteFree(v.state, v.me, kind, s.x, s.y) && !unsafe(v, s, radius)) ?? null
}

/** Stála by budova moc blízko skladu nebo budovy, ze které vycházejí jednotky? */
function crowds(b: Entity, x: number, y: number, radius: number): boolean {
  if (isUnit(b.kind)) return false
  const yard = BUILDINGS[b.kind].drops.length ? 2 : b.radius > 0 ? 1 : 0
  const [rx, ry] = reachOf(b)
  return Math.abs(x - b.x) <= rx + radius + yard && Math.abs(y - b.y) <= ry + radius + yard
}
