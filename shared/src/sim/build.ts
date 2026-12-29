import { BUILD_RANGE, Cost, EXTRA_BUILDER, REPAIR_COST, REPAIR_SLOWDOWN } from '../constants'
import { BUILDINGS } from '../data/buildings'
import { UNITS } from '../data/units'
import { ResourceKind, tileAt } from '../types'
import { Entity, GameState, Player, buildHpRate, defOf, entityById, footprintDist, isUnit } from './state'
import { zeal } from './customs'
import { allied } from './diplomacy'
import { startGathering } from './economy'
import { fieldTarget, isFarm } from './farm'
import { diligence } from './legends/altar'
import { countBuilt } from './score'
import { secretlyGrown } from './sight'
import { onFreeTile, spotFinder } from './spots'
import { defFor } from './stats'
import { isDown } from './wild'

const NEXT_SITE = 12 // jak daleko půjde stavitel sám na další staveniště
const NEXT_RESOURCE = 8 // jak daleko od nového skladu hledá práci

/** Dá se na tom pracovat? Z jednotek opravují vesničané jen Golema. */
export const needsWork = (b: Entity): boolean =>
  isUnit(b.kind) ? !!UNITS[b.kind].repair && b.hp < b.maxHp : b.buildLeft > 0 || b.hp < b.maxHp

/** Smí na tom vesničan pracovat? Spojenci opravuje, ale nestaví. */
export const mayWorkOn = (state: GameState, e: Entity, b: Entity): boolean =>
  e.owner === b.owner || (b.buildLeft <= 0 && allied(state, e.owner, b.owner))

/** Pošle vesničana stavět nebo opravovat. False = nedostane se tam. */
export function startBuilding(state: GameState, e: Entity, b: Entity): boolean {
  const path = spotFinder(state, e)(b, BUILD_RANGE)
  if (!path) return false
  Object.assign(e, { task: 'build', site: b.id, path })
  return true
}

/** Nejbližší surovina, kterou nový sklad bere a o které hráč ví. */
function resourceNear(state: GameState, b: Entity): { gx: number; gy: number; kind: ResourceKind } | null {
  if (isUnit(b.kind)) return null
  const { drops } = BUILDINGS[b.kind]
  let best: { gx: number; gy: number; kind: ResourceKind } | null = null
  let bd = NEXT_RESOURCE ** 2
  for (let gy = b.y - NEXT_RESOURCE; gy <= b.y + NEXT_RESOURCE; gy++) {
    for (let gx = b.x - NEXT_RESOURCE; gx <= b.x + NEXT_RESOURCE; gx++) {
      const kind = tileAt(state.map, gx, gy)?.resource
      const d = (gx - b.x) ** 2 + (gy - b.y) ** 2
      if (!kind || !drops.includes(kind) || d > bd || (d === bd && best) || secretlyGrown(state, b.owner, gx, gy)) continue
      bd = d
      best = { gx, gy, kind }
    }
  }
  return best
}

const isWall = (b: Entity | undefined): boolean => !!b && defOf(b.kind).classes.includes('wall')

/** Po dokončení: další staveniště, práce u nového skladu, původní těžba, nebo volno. Na koho čeká další rozkaz, ten dostaví jen celou zeď. */
function nextJob(state: GameState, e: Entity, done: Entity | undefined): void {
  Object.assign(e, { task: 'idle', site: null, path: [] })
  const waits = e.plan.length > 0
  if (waits && !isWall(done)) return
  const sites = state.entities
    .filter((b) => b.owner === e.owner && b.buildLeft > 0 && b.hp > 0 && (!waits || isWall(b)))
    .map((b) => ({ b, d: footprintDist(b, e.x, e.y) }))
    .filter(({ d }) => d <= NEXT_SITE)
    .sort((p, q) => p.d - q.d)
  if (sites.some(({ b }) => startBuilding(state, e, b)) || waits) return
  const job = (done && (isFarm(done) ? fieldTarget(done) : resourceNear(state, done))) ?? e.gather
  if (job) startGathering(state, e, job)
}

/** Strhne z každé suroviny podíl ceny. False = není z čeho. */
function payPart(p: Player, cost: Cost, part: number): boolean {
  const items = Object.entries(cost) as [ResourceKind, number][]
  if (items.some(([k, v]) => p[k] < v * part)) return false
  for (const [k, v] of items) p[k] -= v * part
  return true
}

/** Práce party jednoho hráče. Opravu platí ten, kdo opravuje. */
function work(state: GameState, b: Entity, crew: Entity[], dt: number): boolean {
  b.burnUntil = 0 // první úder zhasne oheň od blesku, i když na opravu není z čeho
  const p = state.players[crew[0].owner]
  const def = defFor(state, b)
  const seconds = (1 + (crew.length - 1) * EXTRA_BUILDER) * zeal(state, p) * diligence(state, crew[0]) * dt
  if (b.buildLeft > 0) {
    b.hp += buildHpRate(b) * Math.min(seconds, b.buildLeft)
    b.buildLeft = Math.max(0, b.buildLeft - seconds)
    if (b.buildLeft < 1e-9) b.buildLeft = 0
    if (!b.buildLeft) countBuilt(state, b)
  } else {
    const part = seconds / (def.time * REPAIR_SLOWDOWN)
    const cost = isUnit(b.kind) ? UNITS[b.kind].repair! : def.cost
    if (!payPart(p, cost, isUnit(b.kind) ? part : part * REPAIR_COST)) return false
    b.hp += b.maxHp * part
  }
  if (b.hp > b.maxHp - 0.01) b.hp = b.maxHp
  return true
}

export function buildSystem(state: GameState, dt: number): void {
  const crews = new Map<string, Entity[]>()
  for (const e of state.entities) {
    if (e.task !== 'build' || e.target !== null || isDown(e)) continue
    const b = entityById(state, e.site!)
    if (!b || b.hp <= 0 || !needsWork(b) || !mayWorkOn(state, e, b)) nextJob(state, e, b?.owner === e.owner ? b : undefined)
    else if (e.path.length) continue
    else if (footprintDist(b, e.x, e.y) <= BUILD_RANGE && onFreeTile(state, e)) {
      const key = `${b.id} ${e.owner}`
      const crew = crews.get(key)
      if (crew) crew.push(e)
      else crews.set(key, [e])
    } else if (!startBuilding(state, e, b)) nextJob(state, e, undefined)
  }
  for (const crew of crews.values()) {
    if (!work(state, entityById(state, crew[0].site!)!, crew, dt)) for (const e of crew) Object.assign(e, { task: 'idle', site: null })
  }
}
