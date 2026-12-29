import { GATHER_RANGE } from '../constants'
import type { AnimalKind } from '../data/animals'
import { Attack } from '../data/defs'
import { Entity, GameState, GatherTarget, entityById, isAnimal, isUnit, isWorker } from './state'
import { canSee } from './sight'
import { spotFinder } from './spots'
import { natureOf } from './wildlife'

// Lov: vesničan zvíře zabije a pak z něj bere maso jako z jiného zdroje.

const BOW = 3 // na jakou dálku střílí divočinu
const AT_WALL = 1.3 // dosah úderu na budovu: měří se od středu její krajní dlaždice, ne od zdi
const NEXT = 12 // jak daleko hledá další zvíře
const AT_FLAG = 2 // jak daleko od shromaždiště může zvíře být, aby platilo jemu

/** Na divočinu má vesničan luk a na budovu se dosáhne zblízka dál než na jednotku, jinak to, co obvykle. */
export function weaponFor(e: Entity, foe: Entity, attack: Attack | null): Attack | null {
  if (attack && attack.range < AT_WALL && !isUnit(foe.kind)) return { ...attack, range: AT_WALL }
  if (!attack || !isWorker(e) || !isAnimal(foe.kind) || natureOf(foe) === 'tame') return attack
  return { ...attack, type: 'pierce', range: BOW, shot: 'arrow' }
}

export function attackPrey(state: GameState, e: Entity, prey: Entity): void {
  Object.assign(e, { target: prey.id, seenAt: state.tick, home: null, aim: null, path: [], pathCd: 0 })
}

const targetOf = (prey: Entity): GatherTarget => ({ gx: prey.x, gy: prey.y, kind: 'food', animal: prey.id, beast: prey.kind as AnimalKind })

/** Pustí se do zvířete, živého i mrtvého. Vlka jen zabije, maso z něj není. */
export function startHunting(state: GameState, e: Entity, prey: Entity): void {
  if (prey.hp > 0 && prey.food <= 0) return attackPrey(state, e, prey)
  keepHunting(state, e, targetOf(prey))
}

/** Dá se zvíře sníst bez rizika? Zabité, plaché, nebo vlastní ovce. Dalšího kance si nikdo sám nevybere. */
const isFair = (state: GameState, owner: number, o: Entity): boolean =>
  isAnimal(o.kind) && o.food > 0 && (o.hp <= 0 || natureOf(o) === 'shy' || (natureOf(o) === 'tame' && o.owner === owner)) && canSee(state, owner, o)

/** Zvíře u shromaždiště, kvůli kterému tam hráč vesničany posílá. */
export function preyNear(state: GameState, owner: number, x: number, y: number): Entity | undefined {
  const away = (o: Entity): number => (o.x - x) ** 2 + (o.y - y) ** 2
  return state.entities.filter((o) => isFair(state, owner, o) && away(o) <= AT_FLAG ** 2).sort((a, b) => away(a) - away(b) || a.id - b.id)[0]
}

/** Vybrané zvíře, po něm nejbližší zabité a pak další živé stejného druhu. */
export function keepHunting(state: GameState, e: Entity, want: GatherTarget): void {
  const first = entityById(state, want.animal!)
  const away = (o: Entity): number => (o.x - want.gx) ** 2 + (o.y - want.gy) ** 2
  const next = state.entities
    .filter((o) => o !== first && away(o) <= NEXT ** 2 && (o.hp <= 0 || o.kind === want.beast) && isFair(state, e.owner, o))
    .sort((a, b) => +(a.hp > 0) - +(b.hp > 0) || away(a) - away(b) || a.id - b.id)
  const find = spotFinder(state, e)
  for (const prey of first && first.food > 0 ? [first, ...next] : next) {
    const gather = targetOf(prey)
    if (prey.hp > 0) {
      Object.assign(e, { task: 'gather', gather, path: [] })
      return attackPrey(state, e, prey)
    }
    const path = find({ x: prey.x, y: prey.y, radius: 0 }, GATHER_RANGE)
    if (!path) continue
    Object.assign(e, { task: 'gather', gather, path })
    return
  }
  Object.assign(e, { task: 'idle', gather: null, path: [] })
}
