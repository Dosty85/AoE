import { SIM_HZ } from '@shared/constants'
import { HENGE, SWORD } from '@shared/data/nature'
import { formUp, formationOf, headingOf, middleOf } from '@shared/sim/formation'
import type { SeenSite } from '@shared/sim/legends/sites'
import { isFootman } from '@shared/sim/legends/sword'
import { Entity, GameState, footprintDist } from '@shared/sim/state'
import { VisitBlock, visitBlock } from '@shared/sim/visit'
import { afloat } from '@shared/sim/water'
import type { Order } from './orders'

const TRY = `Zkusí vytáhnout Excalibur: ${SWORD.takes} s, šance ${Math.round(SWORD.chance * 100)} %, každý voják jen jednou`

/** Proč to teď nejde. */
function why(state: GameState, { readyAt }: SeenSite, blocked: VisitBlock): string {
  if (blocked === 'tried') return 'Tenhle voják už to zkusil, pošli jiného'
  if (readyAt > state.tick) return `Další pokus o meč máš za ${Math.ceil((readyAt - state.tick) / SIM_HZ)} s`
  return 'O meč se právě někdo pokouší, počkej chvilku'
}

/** Pokus o Excalibur. Hráč smí jen jednou za čas, tak jde jen nejbližší, kdo to ještě nezkusil. Null = obyčejný rozkaz. */
export function swordOrder(state: GameState, units: Entity[], site: SeenSite | null | undefined): Order | null {
  if (site?.kind !== 'sword' || site.taken) return null
  const men = units.filter(isFootman)
  if (!men.length) return null
  const fit = men.filter((e) => !e.tried)
  const away = (e: Entity): number => Math.hypot(e.x - site.x, e.y - site.y)
  const man = (fit.length ? fit : men).reduce((a, b) => (away(b) < away(a) ? b : a))
  const blocked = visitBlock(state, man.owner, site.id, undefined, man)
  if (blocked) return { kind: 'none', commands: [], note: why(state, site, blocked) }
  return { kind: 'pull', commands: [{ type: 'visit', ids: [man.id], targetId: site.id }], note: TRY }
}

const WATCH = `Postaví se ke kamenům, uvidíš na ${HENGE.sight} dlaždic`

/** Stane formace někým v kruhu? Křídla nechávají střed prázdný. */
function covers(men: Entity[], site: SeenSite): boolean {
  const shape = formationOf(men)
  if (shape === 'none') return true
  return [...formUp(men, shape, headingOf(men, middleOf(men), site), site).values()].some((p) => footprintDist({ ...site, radius: 0 }, p.x, p.y) <= site.radius)
}

/** Ke Stonehenge se jde doprostřed, ať hráč klikne na kterýkoli kámen. Null = nikdo tam nedojde. Lodě si hráč řídí dál sám. */
export function hengeOrder(units: Entity[], site: SeenSite | null | undefined, sail: (ships: Entity[]) => Order): Order | null {
  const men = units.filter((e) => !afloat(e.kind))
  if (site?.kind !== 'henge' || !men.length) return null
  const go = (all: Entity[]): Order['commands'][number] => ({ type: 'move', ids: all.map((e) => e.id), tx: site.x, ty: site.y })
  const away = (e: Entity): number => Math.hypot(e.x - site.x, e.y - site.y)
  const first = men.reduce((a, b) => (away(b) < away(a) ? b : a))
  const parts = covers(men, site) ? [men] : [men.filter((e) => e !== first), [first]]
  const ships = units.filter((e) => afloat(e.kind))
  return { kind: 'watch', commands: [...parts.map(go), ...(ships.length ? sail(ships).commands : [])], note: WATCH }
}
