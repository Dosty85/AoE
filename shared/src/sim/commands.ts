import { GameMap, ResourceKind, tileAt } from '../types'
import { BUILDING_RADIUS, Cost } from '../constants'
import { BuildingKind, Entity, GameState, Player, TrainItem, buildProgress, clearOrders, entityById, isUnit, isWorker, spawn } from './state'
import { buildBlock, researchBlock, trainBlock } from './availability'
import { needsWork, startBuilding } from './build'
import { startGathering } from './economy'
import { groupMove, halt, rerouteAround } from './movement'
import { forgetSurvey } from './spots'
import { buildingDef, currentKind, techDef, unitDef } from './stats'
import type { Command } from './step'

const AUTO_IDLE = 10 // odkud přijdou na stavbu bez určených stavitelů nečinní vesničané
const AUTO_CREW = 3

export function canAfford(p: Player, c: Cost): boolean {
  return p.wood >= (c.wood ?? 0) && p.food >= (c.food ?? 0) && p.gold >= (c.gold ?? 0) && p.stone >= (c.stone ?? 0)
}

/** Přičte k zásobám násobek ceny (záporný = zaplatí). Vrací se jen celé kusy. */
function settle(p: Player, c: Cost, times: number): void {
  for (const [k, v] of Object.entries(c) as [ResourceKind, number][]) p[k] += Math.floor(v * times)
}

/** Lze na (cx,cy) s daným poloměrem postavit budovu? Jednotky neřeší, viz siteFree. */
export function canPlace(map: GameMap, cx: number, cy: number, radius: number): boolean {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const t = tileAt(map, cx + dx, cy + dy)
      if (!t || t.blocked || t.terrain === 'water' || t.terrain === 'shallow') return false
    }
  }
  return true
}

const standsOn = (e: Entity, gx: number, gy: number, radius: number): boolean =>
  isUnit(e.kind) && Math.max(Math.abs(Math.round(e.x) - gx), Math.abs(Math.round(e.y) - gy)) <= radius

/** Volné místo pro budovu i s ohledem na jednotky: cizí překáží, vlastní uhnou. */
export function siteFree(state: GameState, player: number, kind: BuildingKind, gx: number, gy: number): boolean {
  const radius = BUILDING_RADIUS[kind]
  return canPlace(state.map, gx, gy, radius) && !state.entities.some((e) => e.owner !== player && standsOn(e, gx, gy, radius))
}

const units = (state: GameState, ids: number[]): Entity[] =>
  [...new Set(ids)].map((id) => entityById(state, id)).filter((e): e is Entity => !!e && isUnit(e.kind))

const workers = (state: GameState, ids: number[]): Entity[] => units(state, ids).filter(isWorker)

/** Stavitelé, když je hráč neurčil: nečinní poblíž, jinak nejbližší vesničan. */
function pickBuilders(state: GameState, player: number, gx: number, gy: number): Entity[] {
  const all = state.entities
    .filter((e) => e.owner === player && isWorker(e) && e.task !== 'build')
    .map((e) => ({ e, idle: e.task === 'idle' && !e.path.length && e.target === null, d: Math.hypot(e.x - gx, e.y - gy) }))
    .sort((a, b) => a.d - b.d)
  const idle = all.filter((c) => c.idle && c.d <= AUTO_IDLE).slice(0, AUTO_CREW)
  return (idle.length ? idle : all.slice(0, 1)).map((c) => c.e)
}

function build(state: GameState, cmd: Extract<Command, { type: 'build' }>): void {
  const { player, gx, gy } = cmd
  const p = state.players[player]
  const kind = p && currentKind(p, cmd.kind)
  if (!p || p.out || !siteFree(state, player, kind, gx, gy) || buildBlock(state, player, kind)) return
  const chosen = workers(state, cmd.ids).filter((e) => e.owner === player)
  const crew = chosen.length ? chosen : pickBuilders(state, player, gx, gy)
  const { cost, time } = buildingDef(p, kind)
  settle(p, cost, -1)
  const site = spawn(state, player, kind, gx, gy, time)
  forgetSurvey(state)
  rerouteAround(state, gx, gy, site.radius)
  for (const e of crew) {
    const { gather } = e
    clearOrders(e)
    halt(state, e)
    // koho hra vybrala sama, ten se po stavbě vrátí ke své práci
    if (!chosen.length) e.gather = gather
    if (!startBuilding(state, e, site) && gather && !chosen.length) startGathering(state, e, gather)
  }
}

function demolish(state: GameState, id: number): void {
  const e = entityById(state, id)
  if (!e) return
  // za nedostavěné se vrátí část ceny, za nezačaté všechno
  if (e.buildLeft > 0 && !isUnit(e.kind)) settle(state.players[e.owner], buildingDef(state.players[e.owner], e.kind).cost, 1 - buildProgress(e))
  e.hp = 0
}

function rally(state: GameState, id: number, gx: number, gy: number): void {
  const b = entityById(state, id)
  const tile = tileAt(state.map, gx, gy)
  if (!b || isUnit(b.kind) || !tile) return
  // shromaždiště na budově samotné = zrušit
  const self = Math.max(Math.abs(gx - b.x), Math.abs(gy - b.y)) <= b.radius
  b.rally = self ? null : { x: gx, y: gy, resource: tile.resource }
}

function enqueue(p: Player, b: Entity, kind: TrainItem['kind'], { cost, time }: { cost: Cost; time: number }): void {
  settle(p, cost, -1)
  b.queue.push({ kind, left: time, total: time, paid: cost })
}

export function applyCommand(state: GameState, cmd: Command): void {
  forgetSurvey(state)
  switch (cmd.type) {
    case 'move': {
      const movers = units(state, cmd.ids)
      movers.forEach(clearOrders)
      groupMove(state, movers, cmd.tx, cmd.ty)
      break
    }
    case 'attackMove': {
      const movers = units(state, cmd.ids)
      movers.forEach(clearOrders)
      groupMove(state, movers, cmd.tx, cmd.ty)
      for (const e of movers) {
        const { x, y } = e.path[e.path.length - 1] ?? e
        Object.assign(e, { task: 'attackMove', dest: { x, y } })
      }
      break
    }
    case 'attack': {
      const foe = entityById(state, cmd.targetId)
      if (!foe) break
      for (const e of units(state, cmd.ids)) {
        if (e.id === foe.id || e.owner === foe.owner) continue
        clearOrders(e)
        e.target = foe.id
      }
      break
    }
    case 'stop':
      for (const e of units(state, cmd.ids)) {
        clearOrders(e)
        halt(state, e)
      }
      break
    case 'gather': {
      const tile = tileAt(state.map, cmd.gx, cmd.gy)
      if (!tile?.resource || tile.amount <= 0) break
      for (const e of workers(state, cmd.ids)) {
        clearOrders(e)
        startGathering(state, e, { gx: cmd.gx, gy: cmd.gy, kind: tile.resource })
      }
      break
    }
    case 'assist': {
      const b = entityById(state, cmd.buildingId)
      if (!b || !needsWork(b)) break
      for (const e of workers(state, cmd.ids)) {
        if (e.owner !== b.owner) continue
        clearOrders(e)
        startBuilding(state, e, b)
      }
      break
    }
    case 'train': {
      const b = entityById(state, cmd.buildingId)
      if (!b || trainBlock(state, b, cmd.unit)) break
      const p = state.players[b.owner]
      const kind = currentKind(p, cmd.unit)
      enqueue(p, b, kind, unitDef(p, kind))
      break
    }
    case 'research': {
      const b = entityById(state, cmd.buildingId)
      if (!b || researchBlock(state, b, cmd.tech)) break
      const p = state.players[b.owner]
      enqueue(p, b, cmd.tech, techDef(p, cmd.tech))
      break
    }
    case 'cancelTrain': {
      const b = entityById(state, cmd.buildingId)
      const [item] = b && cmd.index >= 0 ? b.queue.splice(cmd.index, 1) : []
      if (b && item?.paid) settle(state.players[b.owner], item.paid, 1)
      break
    }
    case 'build':
      build(state, cmd)
      break
    case 'rally':
      rally(state, cmd.buildingId, cmd.gx, cmd.gy)
      break
    case 'demolish':
      demolish(state, cmd.id)
      break
    case 'resign':
      if (state.players[cmd.player]) state.players[cmd.player].out = true
      break
  }
}
