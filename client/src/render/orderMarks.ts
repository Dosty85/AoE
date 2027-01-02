import type { Axis } from '@shared/sim/state'
import { OrderKind } from '../input/orders'

const TTL = 0.6 // sekundy

export interface OrderMark {
  x: number // world px
  y: number
  rx: number
  kind: OrderKind
  area?: { gx: number; gy: number; radius: number; axis?: Axis | null }
}

/** Krátké značky, že hra příkaz přijala. */
export class OrderMarks {
  private marks: (OrderMark & { age: number })[] = []

  add(m: OrderMark): void {
    this.marks.push({ ...m, age: 0 })
  }

  tick(dt: number): void {
    for (const m of this.marks) m.age += dt
    this.marks = this.marks.filter((m) => m.age < TTL)
  }

  /** Kroužek se stahuje k cíli a mizí. */
  visible(): (OrderMark & { alpha: number })[] {
    return this.marks.map(({ age, ...m }) => {
      const t = age / TTL
      return { ...m, rx: m.rx * (1.4 - 0.6 * t), alpha: 1 - t * t }
    })
  }
}
