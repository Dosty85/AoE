import type { SeenSite } from '@shared/sim/legends/sites'
import { isMonk } from '@shared/sim/monk'
import { groundOf, labelRegions, nearestWalkable } from '@shared/sim/pathfinding'
import { Entity, GameState, Vec, isUnit, isWorker } from '@shared/sim/state'
import type { Order } from './orders'

// Oběť: kdo ji k obětišti donese. Co se obětuje, si hráč vybere v panelu obětiště.

/** Kdo smí nést oběť. */
export const isBearer = (e: Entity): boolean => isUnit(e.kind) && (isWorker(e) || isMonk(e))

const away = (e: Entity, site: Vec): number => Math.hypot(e.x - site.x, e.y - site.y)
const idle = (e: Entity): boolean => e.task === 'idle' && e.act === 'idle' && !e.plan.length
const carries = (e: Entity, site: SeenSite): boolean => e.goal?.type === 'visit' && e.goal.targetId === site.id

/** Je už některý můj nosič na cestě? */
export const onTheWay = (state: GameState, me: number, site: SeenSite): boolean => state.entities.some((e) => e.owner === me && carries(e, site))

/** Kdo oběť ponese: ten, s kým hráč na obětiště klikl, jinak kdo už tam jde, pak nejbližší nečinný a nakonec nejbližší vesničan. Kdo tam pěšky nedojde, toho vynechá. */
export function bearerFor(state: GameState, me: number, site: SeenSite, by?: number): Entity | null {
  const ground = groundOf(state.map, me)
  const label = labelRegions(ground)
  const area = ({ x, y }: Vec): number => {
    const at = nearestWalkable(ground, Math.round(x), Math.round(y))
    return at ? label[at.y * state.map.size + at.x] : 0
  }
  const there = area(site)
  const rank = (e: Entity): number => (e.id === by ? 0 : carries(e, site) ? 1 : idle(e) ? 2 : isWorker(e) ? 3 : 4)
  return state.entities
    .filter((e) => e.owner === me && isBearer(e) && area(e) === there)
    .reduce<Entity | null>((best, e) => (!best || rank(e) < rank(best) || (rank(e) === rank(best) && away(e, site) < away(best, site)) ? e : best), null)
}

/** Pravý klik na obětiště ještě nic neplatí, jen otevře jeho nabídku pro nejbližšího z vybraných. Smíšená skupina k němu jen dojde. Null = nikdo z nich oběť nenese. */
export function altarOrder(units: Entity[], site: SeenSite | null | undefined, walk: () => Order): Order | null {
  const men = units.filter(isBearer)
  if (site?.kind !== 'altar' || !men.length) return null
  if (men.length < units.length) return { ...walk(), note: 'Oběť přinese jen vesničan nebo mnich, vyber ho samotného' }
  const by = men.reduce((a, b) => (away(b, site) < away(a, site) ? b : a)).id
  return { kind: 'offer', commands: [], note: site.closed ? 'Obětiště: když jsou události jen škodlivé, bůh tu žádné oběti nepřijímá' : 'Otevře nabídku obětí: co bohovi dát a co za to', opens: { site: site.id, by } }
}
