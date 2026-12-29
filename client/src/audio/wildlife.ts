import type { AnimalKind } from '@shared/data/animals'
import { Entity, GameState, isAnimal } from '@shared/sim/state'
import type { SoundEvent } from './events'
import { CRIES } from './kinds'

const EVERY = 16 // s, průměrná pauza mezi hlasy
const AGAIN = 1 // s, jak brzy se rozhlédnout znovu, když žádné zvíře není vidět

/** Občas se ozve jedno ze zvířat na obrazovce. Pauza je společná, ať stádo nebečí jedno přes druhé. */
export class Wildlife {
  private wait = EVERY / 2

  constructor(private random: () => number = Math.random) {}

  /** `seen` = je zvíře vidět na obrazovce? */
  advance(s: GameState, dt: number, seen: (e: Entity) => boolean): SoundEvent | null {
    this.wait -= dt
    if (this.wait > 0) return null
    const calm = s.entities.filter((e) => isAnimal(e.kind) && e.hp > 0 && e.act === 'idle' && seen(e))
    this.wait = calm.length ? EVERY * (0.5 + this.random()) : AGAIN
    const e = calm[Math.floor(this.random() * calm.length)]
    return e ? { name: CRIES[e.kind as AnimalKind].idle, x: e.x, y: e.y } : null
  }
}
