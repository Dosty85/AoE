import { startBuilding, needsWork } from './build'
import { tell } from './customs'
import { startGathering } from './economy'
import { ENTER_RANGE, letOut, roomIn, startHiding } from './garrison'
import { PlanStep, goalOf } from './plan'
import { spotFinder } from './spots'
import { Entity, GameState, GatherTarget, Vec, clearOrders, defOf, entityById, footprintDist, isUnit, isWorker } from './state'
import { isLured } from './wild'

// Zvon v Town Center: vesničané se schovají a po druhém zazvonění pokračují tam, kde přestali.

/** Co vesničan dělal, než zazvonilo. */
export interface Duty {
  at: Vec // kde zrovna byl
  gather: GatherTarget | null
  site: number | null // co stavěl nebo opravoval
  plan: PlanStep[]
}

const NEAR = 3 // tak daleko od budovy čekají ti, na které nezbylo místo
const NEXT_SITE = 12 // jak daleko od původního staveniště se hledá jiné

/** Budova, kam se před nebezpečím utíká. */
const isShelter = (b: Entity): boolean =>
  !isUnit(b.kind) && b.buildLeft <= 0 && b.hp > 0 && defOf(b.kind).garrison > 0 && (b.kind === 'townCenter' || defOf(b.kind).classes.some((c) => c === 'castle' || c === 'stoneDefense'))

/** Zvoní hráči zvon? Dokud někdo z jeho vesničanů čeká na konec poplachu. Klient to pozná jen podle `ringing`. */
export const bellRings = (state: GameState, player: number): boolean =>
  state.ringing || state.entities.some((e) => e.owner === player && (e.duty !== null || e.garrison.some((g) => g.duty)))

function remember(e: Entity): Duty {
  const working = e.task === 'gather' || e.task === 'build'
  const goal = working ? null : goalOf(e)
  return { at: { x: e.x, y: e.y }, gather: e.gather, site: e.task === 'build' ? e.site : null, plan: goal ? [goal, ...e.plan] : e.plan }
}

/** Pošle vesničana do nejbližší budovy, kde je místo. Když není kam, počká u té nejbližší. */
function flee(state: GameState, e: Entity, near: Entity[], room: Map<Entity, number>): void {
  clearOrders(e)
  const find = spotFinder(state, e)
  for (const b of near) {
    const path = room.get(b)! > 0 && find(b, ENTER_RANGE)
    if (!path) continue
    room.set(b, room.get(b)! - 1)
    startHiding(state, [e], b)
    e.path = path
    return
  }
  for (const b of near) {
    const path = find(b, NEAR)
    if (path) return void (e.path = path)
  }
}

function alarm(state: GameState, player: number): void {
  const shelters = state.entities.filter((b) => b.owner === player && isShelter(b))
  const hall = shelters.find((b) => b.kind === 'townCenter')
  const crew = state.entities.filter((e) => e.owner === player && isWorker(e) && !e.duty && !isLured(e))
  if (!hall || !crew.length) return
  const room = new Map(shelters.map((b) => [b, roomIn(state, b)]))
  // nejblíž první, ať místo nedostane někdo přes půl mapy
  const ways = crew
    .map((e) => ({ e, near: [...shelters].sort((a, b) => footprintDist(a, e.x, e.y) - footprintDist(b, e.x, e.y) || a.id - b.id) }))
    .sort((a, b) => footprintDist(a.near[0], a.e.x, a.e.y) - footprintDist(b.near[0], b.e.x, b.e.y) || a.e.id - b.e.id)
  for (const { e, near } of ways) {
    e.duty = remember(e)
    e.plan = []
    flee(state, e, near, room)
  }
  tell(state, 'alarm', player, hall, { to: [player] })
}

/** Vrátí vesničana k tomu, co dělal. Když to už není, vezme si nejbližší stejnou práci. */
export function resume(state: GameState, e: Entity): void {
  const { duty } = e
  if (!duty) return
  clearOrders(e)
  Object.assign(e, { duty: null, plan: duty.plan })
  if (duty.site !== null) {
    e.gather = duty.gather // po stavbě se vrátí k těžbě
    const old = entityById(state, duty.site)
    const sites = state.entities
      .filter((b) => b.owner === e.owner && b !== old && b.buildLeft > 0 && b.hp > 0 && footprintDist(b, duty.at.x, duty.at.y) <= NEXT_SITE)
      .sort((a, b) => footprintDist(a, duty.at.x, duty.at.y) - footprintDist(b, duty.at.x, duty.at.y) || a.id - b.id)
    if (old && old.hp > 0 && needsWork(old)) sites.unshift(old)
    if (sites.some((b) => startBuilding(state, e, b))) return
  }
  if (duty.gather) startGathering(state, e, duty.gather)
}

function calm(state: GameState, player: number): void {
  if (!bellRings(state, player)) return
  for (const host of state.entities.filter((b) => b.owner === player && b.garrison.length)) {
    const out = host.garrison.filter((e) => isWorker(e) && (e.duty || isShelter(host)))
    if (out.length) letOut(state, host, out)
  }
  const crew = state.entities.filter((e) => e.owner === player && e.duty)
  for (const e of crew) resume(state, e)
  tell(state, 'calm', player, undefined, { to: [player] })
}

/** Zazvoní na poplach, nebo po poplachu. */
export function ringBell(state: GameState, player: number, on: boolean): void {
  if (!state.players[player] || state.players[player].out) return
  if (on) alarm(state, player)
  else calm(state, player)
}
