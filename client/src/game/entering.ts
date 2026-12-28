import { Entity, GameState, defOf, footprintDist, isUnit } from '@shared/sim/state'

const DOOR = 2 // dlaždic od budovy; blíž cizí jednotka nejspíš vešla, neumřela

/** Kdo je schovaný v budovách a vozech. Posádku soupeře klient po síti nezná. */
export const insideIds = (state: GameState): Set<number> => new Set(state.entities.flatMap((e) => e.garrison.map((g) => g.id)))

/** Pozná, kdo ze scény zmizel, protože vešel dovnitř. Bez toho by to vypadalo jako smrt. */
export class Entering {
  private seen = new Map<number, Entity>()

  constructor(private me: number) {}

  observe(state: GameState): Entity[] {
    const now = new Map(state.entities.map((e) => [e.id, e]))
    const gone = [...this.seen.values()].filter((e) => !now.has(e.id) && isUnit(e.kind))
    this.seen = now
    if (!gone.length) return []
    const inside = insideIds(state)
    return gone.filter((e) => inside.has(e.id) || (e.owner !== this.me && e.hp >= e.maxHp && this.atDoor(state, e)))
  }

  private atDoor(state: GameState, e: Entity): boolean {
    return state.entities.some((h) => h.owner === e.owner && defOf(h.kind).garrison > 0 && footprintDist(h, e.x, e.y) <= DOOR)
  }
}
