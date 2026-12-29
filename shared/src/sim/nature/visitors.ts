import { CLEAR, NatureKind, SITE, VISITOR } from '../../data/nature'
import { tell } from '../customs'
import { allied } from '../diplomacy'
import { siteUnder } from '../legends/sites'
import type { NatureEvent } from '../nature'
import { groundOf, labelRegions, nearestWalkable } from '../pathfinding'
import { refresh } from '../research'
import { dist } from '../shots'
import { Entity, GameState, Player, UnitKind, Vec, entityById } from '../state'
import { findSpot, release } from './places'

// Pocestní: neutrální postavy, které někde čekají nebo jdou kolem. Co kdo z nich umí, má každý ve svém souboru.

/** Kde hráč bydlí: Town Center, když o něj přišel, tak kde začínal. */
export const baseOf = (state: GameState, player: number): Vec => state.entities.find((e) => e.owner === player && e.kind === 'townCenter') ?? state.map.starts[player]

/** Kde kdo z žijících hráčů bydlí a dlaždice, na kterých se dá čekat, podle oblasti. Brány se berou jako otevřené, svou si každý otevře. */
export function lodgings(state: GameState): { owners: number[]; bases: Vec[]; homes: number[]; fits(at: Vec, home: number): boolean } {
  const { size, tiles } = state.map
  const ground = { ...groundOf(state.map, -1), pass: ~0 }
  const label = labelRegions(ground)
  const area = (at: Vec): number => label[at.y * size + at.x]
  const owners = state.players.filter((p) => !p.out).map((p) => p.id)
  const bases = owners.map((id) => baseOf(state, id))
  const homes = bases.map(({ x, y }) => area(nearestWalkable(ground, x, y) ?? { x, y }))
  const fits = (at: Vec, home: number): boolean => {
    const t = tiles[at.y * size + at.x]
    return area(at) === home && !t.blocked && !t.farm && t.terrain !== 'shallow' && !siteUnder(state, at.x, at.y, 1)
  }
  return { owners, bases, homes, fits }
}

/** Nestojí nikdo tak blízko, že by se mu pocestní objevili pod nohama? */
export const isLonely = (state: GameState, at: Vec, apart: number = VISITOR.apart): boolean =>
  state.entities.every((e) => (e.owner < 0 && !e.neutral) || dist(e, at) >= apart)

/** Místo, kam to mají všichni zhruba stejně daleko a všichni tam dojdou. Přísnější poměr má přednost, null = nic takového není. */
export function meetingSpot(state: GameState): Vec | null {
  const { bases, homes, fits } = lodgings(state)
  if (!homes[0] || homes.some((h) => h !== homes[0])) return null
  const best: (Vec | undefined)[] = []
  const found = findSpot(state, (at) => {
    const far = bases.map((b) => dist(b, at))
    const ratio = Math.max(...far) / Math.min(...far)
    const rank = Math.min(...far) < CLEAR ? -1 : SITE.fair.findIndex((most) => ratio <= most)
    if (rank < 0 || best[rank] || !fits(at, homes[0]) || !isLonely(state, at)) return false
    best[rank] = at
    return rank === 0
  })
  return found ?? best.find((at) => at) ?? null
}

/** Postaví pocestné na místo. */
export function settle(state: GameState, ev: NatureEvent, kind: UnitKind, at: Vec, count: number): Entity[] {
  const men = release(state, kind, at, count)
  for (const e of men) e.neutral = true
  ev.ids = men.map((e) => e.id)
  return men
}

/** Kdo z pocestných ještě nikomu nepatří. */
export const waiting = (state: GameState, ev: NatureEvent): Entity[] =>
  (ev.ids ?? []).flatMap((id) => entityById(state, id) ?? []).filter((e) => e.neutral)

/** Když už nikdo nečeká, událost končí. */
export function untilTaken(state: GameState, ev: NatureEvent): void {
  if (!waiting(state, ev).length) ev.until = state.tick
}

/** Kdo zbyl, z mapy odejde. */
export function depart(state: GameState, ev: NatureEvent): void {
  const gone = new Set(waiting(state, ev))
  if (gone.size) state.entities = state.entities.filter((e) => !gone.has(e))
}

/** Přidá se k hráči, i nad strop populace. */
export function joinPlayer(state: GameState, e: Entity, { id }: Player, kind: UnitKind): void {
  Object.assign(e, { owner: id, neutral: false, kind })
  refresh(state, e)
}

/** Kdo má odměnu, ví jen on a jeho spojenci. */
export function tellPrize(state: GameState, nature: NatureKind, player: number, at: Vec): void {
  tell(state, 'prize', player, at, { nature, to: state.players.map((p) => p.id).filter((id) => allied(state, id, player)) })
}
