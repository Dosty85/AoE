import { tileAt } from '../types'
import { CARRY_CAP, GATHER_RATE, GATHER_RANGE, DROP_RANGE } from '../constants'
import { Entity, GameState, GatherTarget, footprintDist, isDropoff, isUnit, spawn } from './state'
import { explore, nearestWalkable, pathWithin } from './pathfinding'

const SEARCH_RADIUS = 12 // jak daleko od původního zdroje hledat náhradu

function nearestDropoff(state: GameState, owner: number, x: number, y: number): Entity | null {
  let best: Entity | null = null
  let bd = Infinity
  for (const e of state.entities) {
    if (e.owner !== owner || !isDropoff(e.kind) || e.buildLeft > 0) continue
    const d = Math.hypot(e.x - x, e.y - y)
    if (d < bd) {
      bd = d
      best = e
    }
  }
  return best
}

/**
 * Pošle vesničana těžit. Když se ke zdroji nedá dojít nebo už došel, vezme nejbližší
 * dostupný stejného druhu. Bez náhrady zůstane volný.
 */
export function startGathering(state: GameState, e: Entity, want: GatherTarget): void {
  const { map } = state
  const wanted = tileAt(map, want.gx, want.gy)
  if (wanted?.resource === want.kind && wanted.amount > 0) {
    const path = pathWithin(map, e.x, e.y, GATHER_RANGE, (x, y) => Math.hypot(x - want.gx, y - want.gy))
    if (path) {
      Object.assign(e, { task: 'gather', gather: want, path })
      return
    }
  }

  const reach = explore(map, e.x, e.y)
  let best: { target: GatherTarget; stand: number; away: number; cost: number } | null = null
  for (let gy = want.gy - SEARCH_RADIUS; gy <= want.gy + SEARCH_RADIUS; gy++) {
    for (let gx = want.gx - SEARCH_RADIUS; gx <= want.gx + SEARCH_RADIUS; gx++) {
      const t = tileAt(map, gx, gy)
      if (t?.resource !== want.kind || t.amount <= 0) continue
      const away = Math.hypot(gx - want.gx, gy - want.gy)
      for (let sy = gy - 1; sy <= gy + 1; sy++) {
        for (let sx = gx - 1; sx <= gx + 1; sx++) {
          if (!tileAt(map, sx, sy)) continue
          const stand = sy * map.size + sx
          const cost = reach.cost[stand]
          if (cost === Infinity) continue
          if (!best || away < best.away || (away === best.away && cost < best.cost)) {
            best = { target: { gx, gy, kind: want.kind }, stand, away, cost }
          }
        }
      }
    }
  }
  if (best) Object.assign(e, { task: 'gather', gather: best.target, path: reach.pathTo(best.stand) })
  else Object.assign(e, { task: 'idle', gather: null, path: [] })
}

function villagerGather(state: GameState, e: Entity, dt: number): void {
  const tgt = e.gather
  if (!tgt) {
    e.task = 'idle'
    return
  }
  const tile = tileAt(state.map, tgt.gx, tgt.gy)
  const depleted = !tile || tile.resource !== tgt.kind || tile.amount <= 0

  // plný náklad nebo zdroj došel a něco nesu → odnést do dropoffu
  if (e.carry >= CARRY_CAP || (depleted && e.carry > 0)) {
    const drop = nearestDropoff(state, e.owner, e.x, e.y)
    if (!drop) {
      e.task = 'idle'
      return
    }
    if (footprintDist(drop, e.x, e.y) <= DROP_RANGE) {
      const pl = state.players[e.owner]
      if (pl && e.carryKind) pl[e.carryKind] += Math.floor(e.carry)
      e.carry = 0
      startGathering(state, e, tgt)
    } else if (!e.path.length) {
      const path = pathWithin(state.map, e.x, e.y, DROP_RANGE, (x, y) => footprintDist(drop, x, y))
      if (path) e.path = path
      else e.task = 'idle'
    }
    return
  }

  if (depleted) {
    startGathering(state, e, tgt)
    return
  }

  // u zdroje → těž; jinak jdi k němu
  if (Math.hypot(e.x - tgt.gx, e.y - tgt.gy) <= GATHER_RANGE) {
    e.path = []
    if (e.carryKind !== tgt.kind) {
      e.carryKind = tgt.kind
      e.carry = 0 // jiná surovina: starý náklad se zahodí
    }
    const gained = Math.min(GATHER_RATE * dt, CARRY_CAP - e.carry, tile.amount)
    e.carry += gained
    tile.amount -= gained
    if (tile.amount <= 0) {
      tile.resource = null
      tile.blocked = false
    }
  } else if (!e.path.length) {
    startGathering(state, e, tgt)
  }
}

export function gatherSystem(state: GameState, dt: number): void {
  for (const e of state.entities) {
    if (isUnit(e.kind) && e.task === 'gather') villagerGather(state, e, dt)
  }
}

export function trainSystem(state: GameState, dt: number): void {
  for (const b of state.entities) {
    if (isUnit(b.kind) || b.buildLeft > 0 || !b.queue.length) continue
    const item = b.queue[0]
    item.left -= dt
    if (item.left <= 0) {
      const stand = nearestWalkable(state.map, Math.round(b.x), Math.round(b.y))
      const px = stand ? stand.x : Math.round(b.x)
      const py = stand ? stand.y : Math.round(b.y)
      spawn(state, b.owner, item.kind, px, py)
      b.queue.shift()
    }
  }
}

export function constructionSystem(state: GameState, dt: number): void {
  for (const b of state.entities) {
    if (b.buildLeft > 0) {
      b.buildLeft -= dt
      if (b.buildLeft < 0) b.buildLeft = 0
    }
  }
}
