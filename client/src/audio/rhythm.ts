import { Entity, GameState, isUnit } from '@shared/sim/state'
import { tileAt } from '@shared/types'
import type { Manifest } from '../render/frames'
import type { SoundName } from './bank'
import type { SoundEvent } from './events'

/** Ve které části cyklu animace přijde úder. Víc zvuků = podle okolností. */
const HIT: Record<string, number> = { chop: 0.625, mine: 0.625, fight: 0.625, build: 0.625, forage: 0.45 }
const HAMMER_EVERY = 0.7 // s, na stavbě, u které nikdo nemá animaci stavění

interface Beat {
  act: string
  since: number
}

/** Zvuky práce a boje v rytmu animací. Počítá čas stejně jako GameView, takže úder zní se snímkem dopadu. */
export class Rhythm {
  private beats = new Map<number, Beat>()
  private sites = new Map<number, { left: number; idle: number; since: number }>()

  constructor(private units: Manifest['units']) {}

  advance(s: GameState, dt: number): SoundEvent[] {
    const out: SoundEvent[] = []
    const alive = new Set<number>()
    for (const e of s.entities) {
      if (!isUnit(e.kind)) {
        if (e.buildLeft > 0 && this.hammered(s, e, dt)) out.push({ name: 'hammer', x: e.x, y: e.y })
        else if (e.buildLeft <= 0) this.sites.delete(e.id)
        continue
      }
      alive.add(e.id)
      const b = this.beats.get(e.id) ?? { act: e.act, since: (e.id * 0.37) % 1 }
      this.beats.set(e.id, b)
      const before = b.since
      b.since += dt
      if (b.act !== e.act) Object.assign(b, { act: e.act, since: 0 })
      const [hit, time] = [HIT[e.act], this.units[e.kind]?.[e.act]?.time]
      if (hit === undefined || !time || b.since === 0) continue
      if (Math.floor(b.since / time - hit) > Math.floor(before / time - hit)) out.push({ name: this.sound(s, e), x: e.x, y: e.y })
    }
    for (const id of this.beats.keys()) if (!alive.has(id)) this.beats.delete(id)
    return out
  }

  private sound(s: GameState, e: Entity): SoundName {
    const act: string = e.act
    if (act === 'chop') return 'chop'
    if (act === 'forage') return 'berries'
    if (act === 'build') return 'hammer'
    if (act === 'fight') return 'sword'
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) if (tileAt(s.map, Math.round(e.x) + dx, Math.round(e.y) + dy)?.resource === 'gold') return 'mine_gold'
    }
    return 'mine_stone'
  }

  /** Buší se, jen dokud stavbě ubývá práce. */
  private hammered(s: GameState, e: Entity, dt: number): boolean {
    const b = this.sites.get(e.id) ?? { left: e.buildLeft, idle: 1, since: 0 }
    this.sites.set(e.id, b)
    b.idle = e.buildLeft < b.left ? 0 : b.idle + dt
    b.left = e.buildLeft
    if (b.idle > 0.2) return false
    b.since += dt
    if (b.since < HAMMER_EVERY) return false
    b.since -= HAMMER_EVERY
    return !s.entities.some((v) => (v.act as string) === 'build' && Math.hypot(v.x - e.x, v.y - e.y) < e.radius + 3)
  }
}
