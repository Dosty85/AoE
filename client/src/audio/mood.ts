import { hostile } from '@shared/sim/diplomacy'
import { Entity, GameState, isUnit } from '@shared/sim/state'
import type { Mood } from './compose'

const FIGHT = 4 // tolik mých bojujících je bitva
const HOLD = { battle: 9, tension: 22 } // s, jak dlouho nálada vydrží po poslední příčině
const NEAR = 14 // dlaždic, na jakou dálku cizí vojáci znepokojí

/** Z dění ve hře určí náladu hudby. Zhoršit se smí hned, uklidnit až po chvíli. */
export class MoodMeter {
  private battle = -Infinity
  private tension = -Infinity
  private time = 0

  update(s: GameState, me: number, dt: number): Mood {
    this.time += dt
    let fighting = 0
    const homes: Entity[] = []
    const foes: Entity[] = []
    for (const e of s.entities) {
      const fights = e.act === 'fight'
      if (e.owner !== me) {
        if (fights && e.owner >= 0 && hostile(s, me, e.owner)) foes.push(e)
      } else if (fights) fighting++
      else if (!isUnit(e.kind)) homes.push(e)
    }
    if (fighting >= FIGHT) this.battle = this.time
    else if (fighting || foes.some((f) => homes.some((h) => Math.hypot(h.x - f.x, h.y - f.y) < NEAR))) this.tension = this.time
    if (this.time - this.battle < HOLD.battle) return 'battle'
    return this.time - Math.max(this.battle, this.tension) < HOLD.tension ? 'tension' : 'calm'
  }
}
