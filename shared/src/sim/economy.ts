import { ResourceKind, emptyTile, tileAt } from '../types'
import { GATHER_RANGE, DROP_RANGE } from '../constants'
import { BuildingKind, Entity, GameState, GatherTarget, UnitKind, Vec, footprintDist, isDropoff, isGatherer, isUnit, isWorker, spawn } from './state'
import { TECHS } from '../data/techs'
import { tell, welcomeMigrants, zeal } from './customs'
import { diligence } from './legends/altar'
import { exitOf } from './exits'
import { FARM_RANGE, farmOf, fieldTarget, freeFarms, gatherAt, isFish, loadOf, preyOf, ripe, sourceOf } from './farm'
import { attackPrey, keepHunting } from './hunt'
import { pathWithin } from './pathfinding'
import { groupMove } from './movement'
import { fieldBoost } from './nature/rainbow'
import { onFreeTile, spotFinder } from './spots'
import { countGathered, countTech } from './score'
import { isExplored, secretlyGrown } from './sight'
import { buildingDef, economyOf } from './stats'
import { gainTech } from './research'
import { afloat, groundFor, onShore } from './water'
import { isDown } from './wild'

const SEARCH_RADIUS = 12 // jak daleko od původního zdroje hledat náhradu

/** Cesta k nejbližšímu skladu, do kterého se dá dojít. */
function pathToDropoff(state: GameState, e: Entity, kind: ResourceKind): Vec[] | null {
  const drops = dropoffs(state, e, kind)
  for (const b of drops) {
    const path = pathWithin(groundFor(state.map, e), e.x, e.y, DROP_RANGE, (x, y) => footprintDist(b, x, y))
    if (path) return path
  }
  return null
}

/** Loď vykládá jen v přístavu. */
function dropoffs(state: GameState, e: Entity, kind: ResourceKind): Entity[] {
  const ship = afloat(e.kind)
  return state.entities
    .filter((b) => b.owner === e.owner && b.buildLeft <= 0 && isDropoff(b.kind, kind) && (!ship || onShore(b.kind)))
    .sort((a, b) => footprintDist(a, e.x, e.y) - footprintDist(b, e.x, e.y))
}

const rest = (e: Entity): void => void Object.assign(e, { task: 'idle', gather: null, path: [] })

/** Pošle vesničana na vybrané pole, nebo na nejbližší jiné volné. */
function startFarming(state: GameState, e: Entity, want: GatherTarget): void {
  const find = spotFinder(state, e)
  for (const farm of freeFarms(state, e, want)) {
    const path = find(farm, FARM_RANGE)
    if (!path) continue
    Object.assign(e, { task: 'gather', gather: fieldTarget(farm), path })
    return
  }
  // všechna pole mají svého sedláka, jde se na keře nebo jiné jídlo poblíž
  startGathering(state, e, { gx: want.gx, gy: want.gy, kind: 'food' })
}

/**
 * Pošle vesničana těžit na volné místo u zdroje. Když je plno, nedá se tam dojít nebo zdroj došel,
 * vezme nejbližší dostupný stejného druhu. Bez náhrady zůstane volný.
 */
export function startGathering(state: GameState, e: Entity, want: GatherTarget): void {
  if (want.farm !== undefined) return startFarming(state, e, want)
  if (want.animal !== undefined) return keepHunting(state, e, want)
  const { map } = state
  // keře a ryby se nestřídají, loď umí jen ryby
  const fish = tileAt(map, want.gx, want.gy)?.terrain === 'water'
  if (afloat(e.kind) && !fish) return rest(e)
  const find = spotFinder(state, e)
  const candidates: { gx: number; gy: number; away: number }[] = []
  for (let gy = want.gy - SEARCH_RADIUS; gy <= want.gy + SEARCH_RADIUS; gy++) {
    for (let gx = want.gx - SEARCH_RADIUS; gx <= want.gx + SEARCH_RADIUS; gx++) {
      const t = tileAt(map, gx, gy)
      if (t?.resource !== want.kind || t.amount <= 0 || isFish(t) !== fish || !isExplored(state, e.owner, gx, gy) || secretlyGrown(state, e.owner, gx, gy)) continue
      candidates.push({ gx, gy, away: (gx - want.gx) ** 2 + (gy - want.gy) ** 2 })
    }
  }
  candidates.sort((a, b) => a.away - b.away)
  for (const { gx, gy } of candidates) {
    const path = find({ x: gx, y: gy, radius: 0 }, GATHER_RANGE)
    if (!path) continue
    // s plným nákladem stejné suroviny se jde nejdřív do skladu
    const full = e.carry >= loadOf(state, e) && e.carryKind === want.kind
    Object.assign(e, { task: 'gather', gather: { gx, gy, kind: want.kind }, path: full ? [] : path })
    return
  }
  rest(e)
}

function villagerGather(state: GameState, e: Entity, dt: number): void {
  const tgt = e.gather!
  const farm = farmOf(state, tgt)
  const prey = preyOf(state, tgt)
  const tile = tgt.animal === undefined ? tileAt(state.map, tgt.gx, tgt.gy) : undefined
  const waits = e.plan.length > 0 // má další rozkaz, za vytěžené už náhradu nehledá
  const gone = tgt.animal !== undefined ? !prey : tgt.farm !== undefined ? !farm || (waits && farm.food <= 0) : !tile || tile.resource !== tgt.kind || tile.amount <= 0
  const load = loadOf(state, e)

  // plný náklad nebo zdroj došel a něco nesu → odnést do dropoffu
  if (e.carry >= load || (gone && e.carry > 0)) {
    if (e.path.length) return // je na cestě
    const kind = e.carryKind ?? tgt.kind
    if (dropoffs(state, e, kind).some((b) => footprintDist(b, e.x, e.y) <= DROP_RANGE)) {
      state.players[e.owner][kind] += Math.floor(e.carry)
      countGathered(state, e.owner, kind, Math.floor(e.carry))
      e.carry = 0
      if (gone && waits) rest(e)
      else startGathering(state, e, tgt)
      return
    }
    const path = pathToDropoff(state, e, kind)
    if (path) e.path = path
    else e.task = 'idle'
    return
  }

  if (gone) {
    if (waits) rest(e)
    else startGathering(state, e, tgt)
    return
  }

  if (prey && prey.hp > 0) return attackPrey(state, e, prey)
  if (e.path.length) return // ke zdroji dojde až na své místo
  const near = farm ? footprintDist(farm, e.x, e.y) <= FARM_RANGE : Math.hypot(e.x - tgt.gx, e.y - tgt.gy) <= GATHER_RANGE
  if (!near || !onFreeTile(state, e)) {
    startGathering(state, e, tgt)
    return
  }
  if (e.carryKind !== tgt.kind) {
    e.carryKind = tgt.kind
    e.carry = 0 // jiná surovina: starý náklad se zahodí
  }
  if (farm && !ripe(state, farm)) return // čeká na dřevo na nové osetí
  const { gather, amount } = economyOf(state.players[e.owner])
  const body = farm ?? prey // pole i zvíře mají jídlo v sobě
  const stock = body ? body.food : tile!.amount
  const rate = gather[sourceOf(state, e, tgt)] * zeal(state, state.players[e.owner]) * diligence(state, e) * (farm ? fieldBoost(state) : 1)
  const gained = Math.min(rate * dt, load - e.carry, stock * amount)
  e.carry += gained
  const left = stock - gained / amount
  if (body) body.food = left
  else {
    tile!.amount = left
    if (left <= 0) emptyTile(tile!)
  }
}

export function gatherSystem(state: GameState, dt: number): void {
  for (const e of state.entities) {
    if (e.task === 'gather' && e.target === null && e.heldBy === null && !isDown(e)) villagerGather(state, e, dt)
  }
}

function release(state: GameState, b: Entity, kind: UnitKind): void {
  const { x, y } = exitOf(state, b, b.rally ?? undefined, afloat(kind))
  const e = spawn(state, b.owner, kind, x, y)
  if (!b.rally) return
  const { x: gx, y: gy, resource, beast } = b.rally
  const field = resource ? { gx, gy, kind: resource } : gatherAt(state, b.owner, gx, gy)
  if (field && isGatherer(e)) return startGathering(state, e, field)
  if (beast && isWorker(e)) keepHunting(state, e, { gx, gy, kind: 'food', animal: -1, beast })
  if (e.task === 'idle') groupMove(state, [e], gx, gy)
}

export function trainSystem(state: GameState, dt: number): void {
  for (const b of [...state.entities]) {
    if (b.buildLeft > 0 || !b.queue.length) continue
    const { kind } = b.queue[0]
    const p = state.players[b.owner]
    b.queue[0].left -= isUnit(kind) ? dt * buildingDef(p, b.kind as BuildingKind).trainSpeed : dt
    if (b.queue[0].left > 0) continue
    b.queue.shift()
    if (isUnit(kind)) release(state, b, kind)
    else {
      gainTech(state, p, kind)
      countTech(state, p.id, kind)
      if (TECHS[kind].advances) {
        tell(state, 'age', p.id)
        welcomeMigrants(state, p, b)
      }
    }
  }
}
