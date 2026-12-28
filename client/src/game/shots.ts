import { Graphics } from 'pixi.js'
import { SIM_HZ } from '@shared/constants'
import { Entity, GameState, isUnit } from '@shared/sim/state'
import { arrowAt } from '../render/flight'

const LENGTH = 20
const BOW = 34 // px nad zemí
const TOWER = 110

/** Letící šípy. Mezi kroky simulace se dopočítávají, ať neskáčou. */
export class ShotLayer {
  readonly view = new Graphics()
  private tick = 0
  private since = 0

  update(state: GameState, dt: number): void {
    this.since = state.tick === this.tick ? Math.min(this.since + dt * SIM_HZ, 2) : 0
    this.tick = state.tick
    this.view.clear()
    if (!state.shots.length) return
    const archers = new Map<number, Entity>(state.entities.map((e) => [e.id, e]))
    for (const shot of state.shots) {
      const by = archers.get(shot.by)
      const at = arrowAt(shot, state.tick + this.since, by && !isUnit(by.kind) ? TOWER : BOW)
      if (!at) continue
      const [cx, cy] = [Math.cos(at.angle), Math.sin(at.angle)]
      const point = (d: number): [number, number] => [at.x - cx * d, at.y - cy * d]
      this.view.moveTo(...point(LENGTH)).lineTo(...point(0)).stroke({ width: 2, color: 0x4a3520 })
      this.view.moveTo(...point(4)).lineTo(...point(0)).stroke({ width: 3, color: 0xcfd6dc })
      this.view.moveTo(...point(LENGTH)).lineTo(...point(LENGTH - 5)).stroke({ width: 4, color: 0xeee6d2 })
    }
  }
}
