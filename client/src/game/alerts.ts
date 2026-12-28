import { MAX_POP } from '@shared/constants'
import { BuildingKind, GameState, isAnimal, isUnit, popCap, popUsed } from '@shared/sim/state'

export type Alert =
  | { kind: 'attack'; x: number; y: number }
  | { kind: 'built'; x: number; y: number; building: BuildingKind }
  | { kind: 'popFull' }

const QUIET = 10 // s; tak dlouho se stejný útok nehlásí znovu
const NEAR = 12 // dlaždic; co je dál, je jiný útok

/** Pozná události porovnáním po sobě jdoucích stavů, takže funguje stejně lokálně i ze snapshotů. */
export class Alerts {
  /** Místo poslední události. */
  last: { x: number; y: number } | null = null

  private seen = new Map<number, { hp: number; building: boolean }>()
  private attacks: { x: number; y: number; time: number }[] = []
  private full: boolean | null = null

  constructor(private me: number) {}

  observe(state: GameState, time: number): Alert[] {
    const out: Alert[] = []
    const seen = new Map<number, { hp: number; building: boolean }>()
    for (const e of state.entities) {
      if (e.owner !== this.me || isAnimal(e.kind)) continue
      const was = this.seen.get(e.id)
      if (was && e.hp < was.hp && this.newAttack(e.x, e.y, time)) out.push({ kind: 'attack', x: e.x, y: e.y })
      if (was?.building && e.buildLeft <= 0 && !isUnit(e.kind)) out.push({ kind: 'built', x: e.x, y: e.y, building: e.kind })
      seen.set(e.id, { hp: e.hp, building: e.buildLeft > 0 })
    }
    this.seen = seen

    const cap = popCap(state, this.me)
    const full = cap < MAX_POP && popUsed(state, this.me) >= cap
    if (full && this.full === false) out.push({ kind: 'popFull' })
    this.full = full

    for (const a of out) if (a.kind !== 'popFull') this.last = { x: a.x, y: a.y }
    return out
  }

  private newAttack(x: number, y: number, time: number): boolean {
    this.attacks = this.attacks.filter((a) => time - a.time < QUIET)
    if (this.attacks.some((a) => Math.hypot(a.x - x, a.y - y) < NEAR)) return false
    this.attacks.push({ x, y, time })
    return true
  }
}
