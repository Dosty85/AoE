import { SIM_HZ } from '../constants'
import { BUILDINGS, BUILDING_KINDS, BuildingDef, BuildingKind } from '../data/buildings'
import { TECHS } from '../data/techs'
import { hostile } from './diplomacy'
import { exitOf } from './exits'
import { labelRegions } from './pathfinding'
import { roll } from './rng'
import { Entity, GameState, News, NewsKind, Player, Vec, footprintDist, isUnit, isWorker, spawn } from './state'
import { civOf, economyOf } from './stats'

// Zvyklosti Brňanů a Pražáků, které nejsou jen číslo v tabulce. Vše podle času zápasu, takže na nic není potřeba odpočet.

const MARBLE_NEAR = 3 // jak daleko od orloje kulička dopadne
const MARBLE_FAR = 8
const PICK_RANGE = 0.75
export const NEWS_KEPT = 10 * SIM_HZ // tak dlouho zpráva počká na rozhraní

export function tell(state: GameState, kind: NewsKind, player: number, at?: Vec, more?: Pick<News, 'other' | 'to' | 'goods' | 'amount' | 'total' | 'nature' | 'legend'>): void {
  state.news.push({ id: state.nextId++, tick: state.tick, kind, player, ...(at && { x: at.x, y: at.y }), ...more })
}

/** Začíná právě teď něco, co se opakuje po `every` sekundách? Poprvé až po uplynutí první lhůty. */
const starts = (state: GameState, every: number): boolean => state.tick % (every * SIM_HZ) === 0

const lasting = (state: GameState, { every, lasts }: { every: number; lasts: number }): boolean =>
  state.tick >= every * SIM_HZ && state.tick % (every * SIM_HZ) < lasts * SIM_HZ

/** Kolikrát rychleji vesničané hráče právě pracují. Brňanům pomáhají zvony. */
export function zeal(state: GameState, p: Player): number {
  const { bells } = civOf(p)
  return bells && lasting(state, bells) ? bells.work : 1
}

const standing = (state: GameState, owner: number, kinds: readonly BuildingKind[]): Entity[] =>
  state.entities.filter((e) => e.owner === owner && e.buildLeft <= 0 && e.hp > 0 && kinds.includes(e.kind as BuildingKind))

// ---- zpomalení ----
export interface SlowZone {
  owner: number
  at: Entity
  radius: number
  factor: number
  watch: boolean // jen kdo nebojuje, ten kouká na apoštoly
}

const APOSTLES = BUILDING_KINDS.filter((k) => (BUILDINGS[k] as BuildingDef).apostles)
const MARBLES = BUILDING_KINDS.filter((k) => (BUILDINGS[k] as BuildingDef).marble)

/** Místa, kde se teď nepřátelům jde hůř. Většinou žádné není. */
export function slowZones(state: GameState): SlowZone[] {
  const zones: SlowZone[] = []
  for (const p of state.players) {
    for (const t of p.techs) {
      const { slows } = TECHS[t]
      if (!slows) continue
      const { radius, factor, around } = slows
      for (const at of standing(state, p.id, around)) zones.push({ owner: p.id, at, radius, factor, watch: false })
    }
    for (const kind of APOSTLES) {
      const show = BUILDINGS[kind].apostles!
      if (BUILDINGS[kind].civ !== p.civ || !lasting(state, show)) continue
      for (const at of standing(state, p.id, [kind])) zones.push({ owner: p.id, at, radius: show.radius, factor: show.factor, watch: true })
    }
  }
  return zones
}

/** Zóny se nesčítají, platí nejsilnější. */
export function slowed(state: GameState, zones: readonly SlowZone[], e: Entity): number {
  let k = 1
  for (const z of zones) {
    if (z.factor >= k || !hostile(state, z.owner, e.owner) || (z.watch && e.target !== null)) continue
    if (footprintDist(z.at, e.x, e.y) <= z.radius) k = z.factor
  }
  return k
}

// ---- co se děje podle hodin ----
/** Dosažitelné místo kousek od orloje. */
function marbleSpot(state: GameState, clock: Entity): Vec {
  const { map } = state
  const door = exitOf(state, clock)
  const label = labelRegions(map)
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= map.size || y >= map.size ? 0 : label[y * map.size + x])
  for (let i = 0; i < 40; i++) {
    const [dx, dy] = [0, 0].map(() => Math.floor(roll(state) * (2 * MARBLE_FAR + 1)) - MARBLE_FAR)
    if (Math.max(Math.abs(dx), Math.abs(dy)) < MARBLE_NEAR) continue
    const [x, y] = [clock.x + dx, clock.y + dy]
    if (at(x, y) && at(x, y) === at(door.x, door.y)) return { x, y }
  }
  return door
}

function rollMarbles(state: GameState): void {
  for (const kind of MARBLES) {
    const { every, lasts, gold } = BUILDINGS[kind].marble!
    if (!starts(state, every)) continue
    for (const clock of state.entities.filter((e) => e.kind === kind && e.buildLeft <= 0)) {
      const { x, y } = marbleSpot(state, clock)
      state.items.push({ id: state.nextId++, kind: 'marble', x, y, gold, until: state.tick + lasts * SIM_HZ })
      tell(state, 'marble', clock.owner, { x, y })
    }
  }
}

/** Kuličku nebo zlato dostane první vesničan, který k nim dojde, ať je čí chce. */
function pickItems(state: GameState): void {
  if (!state.items.length) return
  state.items = state.items.filter((item) => {
    if (item.until !== undefined && item.until <= state.tick) return false
    let best: Entity | null = null
    let bd = PICK_RANGE
    for (const e of state.entities) {
      if (!isWorker(e) || e.owner < 0) continue // poutník nemá kam zlato dát
      const d = Math.sqrt((e.x - item.x) ** 2 + (e.y - item.y) ** 2)
      if (d > bd || (best && d === bd)) continue
      bd = d
      best = e
    }
    if (!best) return true
    state.players[best.owner].gold += item.gold
    if (item.kind === 'marble') tell(state, 'marbleTaken', best.owner, item)
    return false
  })
}

function announce(state: GameState): void {
  if (state.tick === 1) {
    const [home] = state.players.filter((p) => state.players.some((o) => o.civ === civOf(p).rival?.civ))
    if (home) tell(state, 'derby', home.id)
  }
  const playing = state.players.filter((p) => !p.out)
  const ringer = playing.find((p) => civOf(p).bells && starts(state, civOf(p).bells!.every))
  if (ringer) tell(state, 'bells', ringer.id)
  for (const kind of APOSTLES) {
    if (!starts(state, BUILDINGS[kind].apostles!.every)) continue
    for (const p of playing) for (const e of standing(state, p.id, [kind])) tell(state, 'apostles', p.id, e)
  }
}

/** Turisté: zlato z památek. */
function tourists(state: GameState): void {
  for (const p of state.players) {
    const { income } = civOf(p)
    if (!income || p.out || !starts(state, income.every)) continue
    const n = Math.min(income.max, standing(state, p.id, income.from).length)
    p.gold += n * income.gold * economyOf(p).income
  }
}

export function customsSystem(state: GameState): void {
  if (state.news.length) state.news = state.news.filter((n) => state.tick - n.tick < NEWS_KEPT)
  announce(state)
  tourists(state)
  rollMarbles(state)
  pickItems(state)
}

/** Po novém věku se přistěhují vesničané zdarma, i nad strop populace. */
export function welcomeMigrants(state: GameState, p: Player, hall: Entity): void {
  const { migrants } = civOf(p)
  if (!migrants) return
  for (let i = 0; i < migrants; i++) {
    const { x, y } = exitOf(state, hall)
    spawn(state, p.id, 'villager', x, y)
  }
  tell(state, 'migrants', p.id, hall)
}

/** Kdo zboří orloj odvěkému soupeři, dostane odměnu. */
export function payBounty(state: GameState, fallen: Entity): void {
  if (isUnit(fallen.kind)) return
  const { bounty } = BUILDINGS[fallen.kind] as BuildingDef
  const [owner, winner] = [state.players[fallen.owner], state.players[fallen.hurtBy]]
  if (!bounty || !owner || !winner || !hostile(state, owner.id, winner.id) || civOf(winner).rival?.civ !== owner.civ) return
  winner.gold += bounty
  tell(state, 'bounty', winner.id, fallen)
}
