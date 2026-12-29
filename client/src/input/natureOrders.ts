import { UNITS } from '@shared/data/units'
import { Entity, isAnimal, isUnit, isWorker } from '@shared/sim/state'
import { Command } from '@shared/sim/step'
import { afloat } from '@shared/sim/water'
import { GameMap, tileAt } from '@shared/types'
import type { Hover, Order } from './orders'

const idsOf = (all: Entity[]): number[] => all.map((e) => e.id)
const carries = (e: Entity): boolean => afloat(e.kind) && isUnit(e.kind) && UNITS[e.kind].garrison > 0
const fishes = (e: Entity): boolean => isUnit(e.kind) && !!UNITS[e.kind].fisher

/** Lov, chov, rybolov a vyložení lodi. Null = obyčejný rozkaz. */
export function natureOrder(map: GameMap, units: Entity[], { enemy, own, resource, ground, site }: Hover): Order | null {
  const tile = tileAt(map, ground.gx, ground.gy)
  const move = (who: Entity[]): Command[] => (who.length && tile ? [{ type: 'move', ids: idsOf(who), tx: ground.gx, ty: ground.gy }] : [])

  const beast = [enemy, own].find((e) => e && isAnimal(e.kind) && !units.includes(e))
  if (beast) {
    const hunters = units.filter(isWorker)
    if (hunters.length) return { kind: beast.food > 0 ? 'gather' : 'attack', commands: [{ type: 'attack', ids: idsOf(hunters), targetId: beast.id }] }
    if (site && beast === own) return null // voják jde k místu, vlastní ovce mu nepřekáží
    // na zabité a vlastní zvíře vojáci neútočí
    if (beast.hp <= 0 || beast === own) return { kind: 'move', commands: move(units) }
    return null
  }
  const fishers = units.filter(fishes)
  // chobotnice hejno zakrývá, kdo umí jen lovit, míří na ně
  const lurks = enemy?.kind === 'kraken' && fishers.length === units.length
  if (enemy && !lurks) return null

  const at = lurks ? { gx: enemy.x, gy: enemy.y } : (resource ?? ground)
  const shoal = tileAt(map, at.gx, at.gy)
  if (fishers.length && shoal?.terrain === 'water' && shoal.resource)
    return { kind: 'gather', commands: [{ type: 'gather', ids: idsOf(fishers), gx: at.gx, gy: at.gy }, ...move(units.filter((e) => !fishes(e)))] }

  if (enemy) return null

  const loaded = units.filter((e) => carries(e) && e.garrison.length)
  if (loaded.length && tile && tile.terrain !== 'water')
    return { kind: 'rally', commands: [{ type: 'unload', ids: idsOf(loaded), tx: ground.gx, ty: ground.gy }, ...move(units.filter((e) => !loaded.includes(e)))] }
  return null
}
