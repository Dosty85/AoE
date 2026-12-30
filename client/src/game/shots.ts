import { Container, Sprite } from 'pixi.js'
import { SIM_HZ } from '@shared/constants'
import { Entity, GameState, entityById, isUnit } from '@shared/sim/state'
import { arrowAt } from '../render/flight'
import { Sprites } from '../render/sprites'
import { EntityLayer } from './entities'
import { showSprite } from './spriteKit'

const HAND = 34 // px nad zemí
const JAWS = 95 // tlamy saně jsou výš
const BLAZE = 2 // a kolikrát větší je její oheň než pochodeň
const FROM_ROOF = 0.65 // v jaké části výšky budovy jsou střílny
const SPIN = 14 // snímků za sekundu u točících se střel

/** Letící střely. Mezi kroky simulace se dopočítávají, ať neskáčou. */
export class ShotLayer {
  readonly view = new Container()
  private pool: Sprite[] = []
  private frames = new Map<string, number>()
  private tick = 0
  private since = 0

  constructor(
    private art: Sprites,
    private entities: EntityLayer,
  ) {}

  update(state: GameState, dt: number): void {
    this.since = state.tick === this.tick ? Math.min(this.since + dt * SIM_HZ, 2) : 0
    this.tick = state.tick
    const now = state.tick + this.since
    let used = 0
    for (const shot of state.shots) {
      const by = entityById(state, shot.by)
      const at = arrowAt(shot, now, by && !isUnit(by.kind) ? this.roof(by) : shot.kind === 'fire' ? JAWS : HAND)
      if (!at) continue
      const s = (this.pool[used++] ??= this.view.addChild(new Sprite()))
      const kind = this.count(shot.kind) ? shot.kind : 'arrow'
      const frame = Math.floor(((now - shot.start) / SIM_HZ) * SPIN) % Math.max(1, this.count(kind))
      const name = `shot_${kind}_${frame}`
      showSprite(this.art, s, name)
      s.scale.set(this.art.get(name).scale * (shot.kind === 'fire' ? BLAZE : 1))
      s.visible = true
      s.position.set(at.x, at.y)
      s.rotation = at.angle
    }
    for (let i = used; i < this.pool.length; i++) this.pool[i].visible = false
  }

  private roof(e: Entity): number {
    return this.art.get(this.entities.baseOf(e)).top * FROM_ROOF
  }

  /** Kolik snímků střela má, neznámá žádný. */
  private count(kind: string): number {
    let n = this.frames.get(kind)
    if (n === undefined) {
      for (n = 0; this.art.has(`shot_${kind}_${n}`); ) n++
      this.frames.set(kind, n)
    }
    return n
  }
}
