import { Entity, GameState, isAnimal } from '@shared/sim/state'
import type { SoundEvent } from './events'
import { CRIES, Crier } from './kinds'

const EVERY = 16 // s, průměrná pauza mezi hlasy
const SNORE = 5 // s mezi zachrápáními spící saně
const PIPE = 4.5 // s mezi začátky krysařovy melodie
const AGAIN = 1 // s, jak brzy se rozhlédnout znovu, když žádné zvíře není vidět

/** Občas se ozve jedno ze zvířat na obrazovce, spící saň chrápe a krysař píská pravidelně. Pauza je společná, ať stádo nebečí jedno přes druhé. */
export class Wildlife {
  private wait = EVERY / 2
  private nap = 0

  constructor(private random: () => number = Math.random) {}

  /** `seen` = je zvíře vidět na obrazovce? */
  advance(s: GameState, dt: number, seen: (e: Entity) => boolean): SoundEvent | null {
    this.wait -= dt
    this.nap -= dt
    if (this.nap <= 0) {
      const e = s.entities.find((o) => o.neutral && (o.kind === 'san' || (o.kind === 'piper' && o.carry > 0)) && seen(o))
      this.nap = !e ? AGAIN : e.kind === 'san' ? SNORE : PIPE
      if (e) return { name: e.kind === 'san' ? 'snore' : 'pipe', x: e.x, y: e.y }
    }
    if (this.wait > 0) return null
    const calm = s.entities.filter((e) => isAnimal(e.kind) && e.hp > 0 && e.act === 'idle' && seen(e))
    this.wait = calm.length ? EVERY * (0.5 + this.random()) : AGAIN
    const e = calm[Math.floor(this.random() * calm.length)]
    return e ? { name: CRIES[e.kind as Crier].idle, x: e.x, y: e.y } : null
  }
}
