import { ALTAR, Gift, MERCENARY, SWORD, VISITOR } from '../data/nature'
import { refuse, sacrifice } from './legends/altar'
import { Site, SeenSite, siteById, sitesFor } from './legends/sites'
import { drawSword, isFootman, pullOn, pulling } from './legends/sword'
import { hire } from './nature/mercenary'
import { isSoldier, rob } from './nature/merchant'
import { isMonk } from './monk'
import { findPath } from './pathfinding'
import { dist } from './shots'
import { knownById } from './sight'
import { canAfford } from './purse'
import { Goal, spotFinder } from './spots'
import { Entity, EntityKind, GameState, Vec, clearOrders, entityById, footprintDist, isAnimal, isUnit, isWorker } from './state'
import { afloat, groundFor } from './water'
import { isDown } from './wild'

// Návštěva: jednotka dojde k pocestnému nebo k legendárnímu místu a tam jedná. Co se stane, ví obsluha ve VISITS.

export type VisitKind = 'mercenary' | 'merchant' | 'altar' | 'sword' | 'piper'
export type VisitBlock = 'gone' | 'poor' | 'wrongUnit' | 'waiting' | 'tried' | 'closed' | 'empty'
type Visit<T> = (state: GameState, visitor: Entity, target: T, gift?: Gift) => void

/** Co se stane na místě. Volá se, až když visitBlock nic nenamítá, a jednotka už má volno. Na co tu obsluha není, to se navštívit nedá. */
export const VISITS: { mercenary: Visit<Entity>; merchant: Visit<Entity>; piper: Visit<Entity>; altar: Visit<Site>; sword?: Visit<Site> } = {
  // obsluhy se volají až za hry, soubory se načítají v kruhu a tady by ještě nemusely být
  mercenary: (state, visitor, merc) => hire(state, visitor, merc),
  merchant: (state, visitor, man) => rob(state, visitor, man),
  piper: () => {}, // stačí přijít, viz legends/piper.ts
  altar: (state, visitor, site, gift) => sacrifice(state, visitor, site, gift!),
  sword: (state, visitor, site) => drawSword(state, visitor, site),
}

const RETRY = 0.5 // s mezi hledáními cesty
const STRAY = 0.75 // o kolik se cíl smí pohnout, než se k němu hledá nová

/** Podle čeho se pozná, kdo pocestný je. Klient jeho událost s postavou spojit neumí, proto druh nesmí mít žádný jiný neutrál. */
const FIGURES: Partial<Record<EntityKind, VisitKind>> = { [MERCENARY.looks]: 'mercenary', merchant: 'merchant', piper: 'piper' }

/** Co hráč na místě ví: druh návštěvy a cíl, jak ho právě zná. Null = nic, co by se dalo navštívit, nebo o tom neví. */
export function visitTarget(state: GameState, player: number, id: number): { kind: VisitKind; at: Entity | SeenSite } | null {
  const e = knownById(state, player, id)
  const at = e ?? (state.nature ? sitesFor(state, player) : state.seenSites).find((s) => s.id === id)
  const kind = (e ? e.neutral && FIGURES[e.kind] : at?.kind) as VisitKind | undefined
  return at && kind && VISITS[kind] ? { kind, at } : null
}

/** Kdo smí na návštěvu. Kupce okrade a krysaře zažene jen voják, o meč se pokusí jen pěší, oběť přinese jen vesničan nebo mnich. */
const SUITS: Record<VisitKind, (e: Entity) => boolean> = {
  mercenary: (e) => isUnit(e.kind) && !isAnimal(e.kind) && !afloat(e.kind),
  merchant: (e) => isSoldier(e),
  piper: (e) => isSoldier(e),
  altar: (e) => isWorker(e) || isMonk(e),
  sword: (e) => isFootman(e),
}

/** Je to on, kdo táhne meč? Klient to neví, ten se ptá jen na nové rozkazy. */
function pullsIt(state: GameState, id: number, e: Entity | undefined): boolean {
  const site = siteById(state, id)
  return !!e && !!site && pulling(state, site)?.by === e.id
}

/** Proč to nejde, null = jde. Čte jen to, co hráč smí vědět, ptá se i klient. S `visitor` i jestli smí zrovna on. */
export function visitBlock(state: GameState, player: number, targetId: number, gift?: Gift, visitor?: Entity): VisitBlock | null {
  const seen = visitTarget(state, player, targetId)
  if (!seen) return 'gone'
  if ((seen.kind === 'merchant' || seen.kind === 'piper') && !(seen.at as Entity).carry) return 'gone' // už ho někdo okradl nebo zahnal
  if (seen.kind === 'sword' && (seen.at as SeenSite).taken) return 'gone'
  if (visitor && !SUITS[seen.kind](visitor)) return 'wrongUnit'
  if (seen.kind === 'mercenary' && state.players[player].gold < MERCENARY.price) return 'poor'
  if (seen.kind === 'sword') {
    if (visitor?.tried) return 'tried'
    const { readyAt, busy = -1 } = seen.at as SeenSite
    if (readyAt > state.tick || (busy >= state.tick && !pullsIt(state, targetId, visitor))) return 'waiting'
  }
  if (seen.kind === 'altar') {
    const { readyAt, closed } = seen.at as SeenSite
    if (closed) return 'closed'
    if (!gift) return 'empty'
    if (readyAt > state.tick) return 'waiting'
    if (!canAfford(state.players[player], { [gift]: ALTAR.price[gift] })) return 'poor'
  }
  return null
}

/** Pošle na návštěvu ty, kdo smějí, k obětišti jen jednoho. Ostatní zůstanou při svém. */
export function startVisit(state: GameState, units: Entity[], targetId: number, gift?: Gift): void {
  for (const e of units) {
    if (visitBlock(state, e.owner, targetId, gift, e)) continue
    const { kind, at } = visitTarget(state, e.owner, targetId)!
    const { x, y } = at
    clearOrders(e)
    Object.assign(e, { task: 'visit', site: targetId, dest: { x, y }, gift })
    if (kind === 'altar') return
  }
}

/** Na místě: platí se a jedná až teď. Kdo přišel pozdě nebo nemá z čeho, zůstane stát. */
function arrive(state: GameState, e: Entity, kind: VisitKind, targetId: number): void {
  const { gift } = e
  clearOrders(e)
  const block = visitBlock(state, e.owner, targetId, gift, e)
  if (kind === 'altar' && (block === 'poor' || block === 'waiting')) return refuse(state, e, siteById(state, targetId)!, gift!, block)
  if (block) return
  if (kind === 'mercenary' || kind === 'merchant' || kind === 'piper') VISITS[kind](state, e, entityById(state, targetId)!, gift)
  else VISITS[kind]!(state, e, siteById(state, targetId)!, gift)
}

/** Oběť ve frontě, na kterou došlo, ale nejde: nosič nikam nepůjde a hráč se dozví proč. */
export function skipVisit(state: GameState, e: Entity, targetId: number, gift?: Gift): void {
  const block = visitBlock(state, e.owner, targetId, gift, e)
  if (gift && (block === 'poor' || block === 'waiting')) refuse(state, e, siteById(state, targetId)!, gift, block)
}

/** U kamene už všude někdo stojí: vmáčkne se mezi ně. Null = dojít se tam nedá. */
function squeeze(state: GameState, e: Entity, goal: Goal, reach: number): Vec[] | null {
  const path = findPath(groundFor(state.map, e), e.x, e.y, goal.x, goal.y)
  const end = path[path.length - 1]
  return end && footprintDist(goal, end.x, end.y) <= reach ? path : null
}

function approach(state: GameState, e: Entity): void {
  const id = e.site!
  const seen = visitTarget(state, e.owner, id)
  // vidí, že ho mezitím získal nebo okradl jiný; chudý jde dál, zlato může přijít cestou
  if ((seen || knownById(state, e.owner, id)) && visitBlock(state, e.owner, id, e.gift, e) === 'gone') return clearOrders(e)
  if (seen) e.dest = { x: seen.at.x, y: seen.at.y }
  // koho ztratil z očí, toho jde hledat tam, kde byl naposledy
  // k meči se musí až ke kameni, jinam stačí na kraj kruhu
  const sword = seen?.kind === 'sword'
  const [radius, reach] = sword ? [0, SWORD.reach] : [seen?.at.radius ?? 0, VISITOR.reach]
  const goal = { ...e.dest!, radius }
  if (footprintDist(goal, e.x, e.y) <= reach) {
    e.path = []
    if (!seen) return clearOrders(e)
    if (sword) {
      const block = visitBlock(state, e.owner, id, e.gift, e)
      if (block === 'waiting' && (seen.at as SeenSite).readyAt <= state.tick) return // táhne jiný, počká, až bude volno
      if (!block && !pullOn(state, e, siteById(state, id)!)) return
    }
    return arrive(state, e, seen.kind, id)
  }
  if (e.pathCd > 0 || (e.path.length && e.aim && dist(e.aim, goal) <= STRAY)) return
  const path = spotFinder(state, e)(goal, reach) ?? (sword ? squeeze(state, e, goal, reach) : null)
  if (path?.length) Object.assign(e, { path, aim: e.dest, pathCd: RETRY })
  else if (seen && 'path' in seen.at && seen.at.path.length) e.pathCd = RETRY // kolem jdoucího je plno, zkusí to za chvíli
  else clearOrders(e)
}

export function visitSystem(state: GameState, _dt: number): void {
  for (const e of state.entities) if (e.task === 'visit' && e.target === null && e.hp > 0 && !isDown(e) && !state.players[e.owner].out) approach(state, e)
}
