import type { Gift } from '../data/nature'
import type { ResourceKind } from '../types'
import { allied, hostile } from './diplomacy'
import { mayGuard } from './guard'
import { knownById } from './sight'
import { Entity, GameState, entityById, isAnimal, isUnit } from './state'
import { visitBlock } from './visit'
import { isMerchant, isSpared } from './wild'

// Rozkazy zadané se Shiftem. Každá jednotka má vlastní frontu a další si vezme, až je volná (viz planSystem).

/** Kolik rozkazů může na jednotku čekat. */
export const MAX_PLAN = 20

/** Totéž co příkaz, jen bez jednotek, kterých se týká. */
export type PlanStep =
  | { type: 'move' | 'attackMove' | 'patrol' | 'unload' | 'attackGround'; tx: number; ty: number }
  | { type: 'gather'; gx: number; gy: number; kind?: ResourceKind } // `kind` = co tam těžil: když to mezitím došlo, vezme si nejbližší stejné
  | { type: 'relic'; gx: number; gy: number }
  | { type: 'attack' | 'garrison' | 'guard'; targetId: number }
  | { type: 'assist'; buildingId: number }
  | { type: 'visit'; targetId: number; gift?: Gift }

/** Může jednotka hned začít něco dalšího? Ovce, která za někým jde, žádný rozkaz neplní. */
export const isFree = (e: Entity): boolean => (e.task === 'idle' || e.task === 'follow') && e.target === null && !e.path.length

/** Zařadí rozkaz za ostatní. Vrátí ty, kdo nemají na co čekat a mají začít hned. */
export function append(units: Entity[], step: PlanStep, ready = isFree): Entity[] {
  return units.filter((e) => {
    if (!e.plan.length && ready(e)) return true
    if (e.plan.length < MAX_PLAN) e.plan.push(step)
    return false
  })
}

/** Smí hráč dát takový rozkaz? Platí při zadání i ve chvíli, kdy na něj ve frontě dojde. */
export function mayOrder(state: GameState, player: number, step: PlanStep): boolean {
  const own = (id: number): boolean => entityById(state, id)?.owner === player
  // jen to, o čem hráč ví, ať se z odpovědi nepozná, co je v mlze
  const known = (id: number): Entity | undefined => knownById(state, player, id)
  switch (step.type) {
    case 'attack': {
      const foe = known(step.targetId)
      if (foe && isMerchant(foe)) return visitBlock(state, player, foe.id) === null
      // vlastní zvíře se smí porazit
      return !!foe && !isSpared(state, foe) && (hostile(state, player, foe.owner) || (own(foe.id) && isAnimal(foe.kind)))
    }
    case 'garrison':
      return own(step.targetId)
    case 'guard': {
      const ward = known(step.targetId)
      return !!ward && !isAnimal(ward.kind) && mayGuard(state, player, ward)
    }
    case 'assist': {
      const b = known(step.buildingId)
      return !!b && allied(state, player, b.owner)
    }
    case 'visit':
      return visitBlock(state, player, step.targetId, step.gift) === null
    default:
      return true
  }
}

/** Co jednotka právě plní, pro značky na mapě. Boj, do kterého se pustila sama, se nepočítá. */
export function goalOf(e: Entity): PlanStep | null {
  if (!isUnit(e.kind)) return null
  if (e.target !== null && !e.home) return { type: 'attack', targetId: e.target }
  switch (e.task) {
    case 'attackMove':
    case 'patrol':
    case 'unload':
      return e.dest && { type: e.task, tx: e.dest.x, ty: e.dest.y }
    case 'bombard':
      return e.dest && { type: 'attackGround', tx: e.dest.x, ty: e.dest.y }
    case 'build':
      return { type: 'assist', buildingId: e.site! }
    case 'garrison':
    case 'guard':
      return { type: e.task, targetId: e.site! }
    case 'visit':
      return { type: 'visit', targetId: e.site!, ...(e.gift && { gift: e.gift }) }
    case 'relic':
      return e.dest && { type: 'relic', gx: e.dest.x, gy: e.dest.y }
    case 'gather':
      return e.gather && { type: 'gather', gx: e.gather.gx, gy: e.gather.gy }
    case 'idle': {
      const end = e.path[e.path.length - 1]
      return end ? { type: 'move', tx: end.x, ty: end.y } : null
    }
    default:
      return null
  }
}

/** Co jednotka dělá, jako rozkazy, kterými se k tomu vrátí. */
export function returnOf(e: Entity): PlanStep[] {
  const prey = e.task === 'gather' ? e.gather?.animal : undefined
  const goal: PlanStep | null = prey === undefined ? goalOf(e) : { type: 'attack', targetId: prey }
  return goal ? [goal, ...e.plan] : e.plan
}
