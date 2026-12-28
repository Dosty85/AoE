import { ResourceKind, tileAt } from '../types'
import { CARRY_CAP, GATHER_RANGE, DROP_RANGE } from '../constants'
import { BuildingKind, Entity, GameState, GatherTarget, UnitKind, Vec, footprintDist, isDropoff, isUnit, isWorker, spawn } from './state'
import { nearestWalkable, pathWithin, walkable } from './pathfinding'
import { groupMove } from './movement'
import { onFreeTile, spotFinder } from './spots'
import { buildingDef, economyOf } from './stats'
import { gainTech } from './research'

const SEARCH_RADIUS = 12 // jak daleko od původního zdroje hledat náhradu

/** Cesta k nejbližšímu skladu, do kterého se dá dojít. */
function pathToDropoff(state: GameState, e: Entity, kind: ResourceKind): Vec[] | null {
  const drops = dropoffs(state, e, kind)
  for (const b of drops) {
    const path = pathWithin(state.map, e.x, e.y, DROP_RANGE, (x, y) => footprintDist(b, x, y))
    if (path) return path
  }
  return null
}

function dropoffs(state: GameState, e: Entity, kind: ResourceKind): Entity[] {
  return state.entities
    .filter((b) => b.owner === e.owner && b.buildLeft <= 0 && isDropoff(b.kind, kind))
    .sort((a, b) => footprintDist(a, e.x, e.y) - footprintDist(b, e.x, e.y))
}

/**
 * Pošle vesničana těžit na volné místo u zdroje. Když je plno, nedá se tam dojít nebo zdroj došel,
 * vezme nejbližší dostupný stejného druhu. Bez náhrady zůstane volný.
 */
export function startGathering(state: GameState, e: Entity, want: GatherTarget): void {
  const { map } = state
  const find = spotFinder(state, e)
  const candidates: { gx: number; gy: number; away: number }[] = []
  for (let gy = want.gy - SEARCH_RADIUS; gy <= want.gy + SEARCH_RADIUS; gy++) {
    for (let gx = want.gx - SEARCH_RADIUS; gx <= want.gx + SEARCH_RADIUS; gx++) {
      const t = tileAt(map, gx, gy)
      if (t?.resource !== want.kind || t.amount <= 0) continue
      candidates.push({ gx, gy, away: (gx - want.gx) ** 2 + (gy - want.gy) ** 2 })
    }
  }
  candidates.sort((a, b) => a.away - b.away)
  for (const { gx, gy } of candidates) {
    const path = find({ x: gx, y: gy, radius: 0 }, GATHER_RANGE)
    if (!path) continue
    // s plným nákladem stejné suroviny se jde nejdřív do skladu
    const full = e.carry >= CARRY_CAP && e.carryKind === want.kind
    Object.assign(e, { task: 'gather', gather: { gx, gy, kind: want.kind }, path: full ? [] : path })
    return
  }
  Object.assign(e, { task: 'idle', gather: null, path: [] })
}

function villagerGather(state: GameState, e: Entity, dt: number): void {
  const tgt = e.gather!
  const tile = tileAt(state.map, tgt.gx, tgt.gy)
  const depleted = !tile || tile.resource !== tgt.kind || tile.amount <= 0

  // plný náklad nebo zdroj došel a něco nesu → odnést do dropoffu
  if (e.carry >= CARRY_CAP || (depleted && e.carry > 0)) {
    if (e.path.length) return // je na cestě
    const kind = e.carryKind ?? tgt.kind
    if (dropoffs(state, e, kind).some((b) => footprintDist(b, e.x, e.y) <= DROP_RANGE)) {
      state.players[e.owner][kind] += Math.floor(e.carry)
      e.carry = 0
      startGathering(state, e, tgt)
      return
    }
    const path = pathToDropoff(state, e, kind)
    if (path) e.path = path
    else e.task = 'idle'
    return
  }

  if (depleted) {
    startGathering(state, e, tgt)
    return
  }

  if (e.path.length) return // ke zdroji dojde až na své místo
  if (Math.hypot(e.x - tgt.gx, e.y - tgt.gy) <= GATHER_RANGE && onFreeTile(state, e)) {
    if (e.carryKind !== tgt.kind) {
      e.carryKind = tgt.kind
      e.carry = 0 // jiná surovina: starý náklad se zahodí
    }
    const gained = Math.min(economyOf(state.players[e.owner]).gather[tgt.kind === 'food' ? 'berries' : tgt.kind] * dt, CARRY_CAP - e.carry, tile.amount)
    e.carry += gained
    tile.amount -= gained
    if (tile.amount <= 0) {
      tile.resource = null
      tile.blocked = false
    }
  } else {
    startGathering(state, e, tgt)
  }
}

export function gatherSystem(state: GameState, dt: number): void {
  for (const e of state.entities) {
    if (e.task === 'gather' && e.target === null) villagerGather(state, e, dt)
  }
}

/** Volná dlaždice u budovy na straně, kam má jednotka jít. */
function exitOf(state: GameState, b: Entity): Vec {
  const to = b.rally ?? { x: b.x, y: b.y + 100 }
  const r = b.radius + 1
  let best: Vec | null = null
  let bd = Infinity
  for (let y = b.y - r; y <= b.y + r; y++) {
    for (let x = b.x - r; x <= b.x + r; x++) {
      if (!walkable(state.map, x, y)) continue
      const d = (x - to.x) ** 2 + (y - to.y) ** 2
      if (d < bd) {
        bd = d
        best = { x, y }
      }
    }
  }
  return best ?? nearestWalkable(state.map, b.x, b.y) ?? b
}

function release(state: GameState, b: Entity, kind: UnitKind): void {
  const { x, y } = exitOf(state, b)
  const e = spawn(state, b.owner, kind, x, y)
  if (!b.rally) return
  const { x: gx, y: gy, resource } = b.rally
  if (resource && isWorker(e)) startGathering(state, e, { gx, gy, kind: resource })
  else groupMove(state, [e], gx, gy)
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
    else gainTech(state, p, kind)
  }
}
