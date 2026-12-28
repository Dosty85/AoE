import { Container, Sprite } from 'pixi.js'
import { Entity, isUnit } from '@shared/sim/state'
import { Rect } from '../render/fauna'
import { calm } from '../render/life'
import { burning, flame, Puff, puffs } from '../render/smoke'
import { Sprites } from '../render/sprites'
import { EntityLayer } from './entities'
import { showSprite } from './spriteKit'

const MARGIN = 200 // px kolem obrazu, vysoká budova čouhá dovnitř

/** Oheň a kouř na poškozených budovách a kouř z komínů. */
export class FireLayer {
  private pool: Sprite[] = []
  private used = 0
  private time = 0
  private still = calm()

  constructor(
    private art: Sprites,
    private entities: EntityLayer,
    private objects: Container,
  ) {}

  update(all: readonly Entity[], dt: number, view: Rect): void {
    this.time += dt
    const before = this.used
    this.used = 0
    for (const e of all) {
      if (isUnit(e.kind) || e.buildLeft > 0) continue
      const s = this.entities.spriteOf(e.id)
      if (!s || s.x < view.x0 - MARGIN || s.x > view.x1 + MARGIN || s.y < view.y0 - MARGIN || s.y > view.y1 + MARGIN * 2) continue
      this.burn(e, s)
    }
    for (let i = this.used; i < before; i++) this.pool[i].visible = false
  }

  private burn(e: Entity, at: Sprite): void {
    const name = this.entities.baseOf(e)
    const fires = this.art.spots(name, 'fires')
    const lit = burning(e.hp, e.maxHp, fires.length)
    const size = 0.75 + (1 - e.hp / e.maxHp) * 0.75 + e.radius * 0.15
    for (let i = 0; i < lit; i++) {
      const seed = e.id * 5 + i
      if (!this.still) for (const p of puffs(this.time, seed, true)) this.put(p, at, fires[i])
      this.put(flame(this.still ? 0 : this.time, seed, size), at, fires[i])
    }
    // z každého druhého domu, ať nad městem není mlha
    if (lit || this.still || (e.kind === 'house' && e.id % 2)) return
    for (const spot of this.art.spots(name, 'smoke')) for (const p of puffs(this.time, e.id, false)) this.put(p, at, spot)
  }

  private put(p: Puff, at: Sprite, [x, y]: readonly [number, number]): void {
    const s = (this.pool[this.used++] ??= this.objects.addChild(new Sprite()))
    showSprite(this.art, s, p.sprite)
    s.visible = true
    s.position.set(at.x + x + p.x, at.y + y + p.y)
    s.scale.set(p.scale * this.art.get(p.sprite).scale)
    s.alpha = p.alpha
    s.tint = p.tint
    s.zIndex = at.zIndex + 0.5
  }
}
