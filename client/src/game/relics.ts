import { Container, Sprite } from 'pixi.js'
import type { Vec } from '@shared/sim/state'
import { FogLevels, tintOf } from '../render/fogLevels'
import { depth, tileToWorld } from '../render/iso'
import { Sprites } from '../render/sprites'
import { makeSprite } from './spriteKit'

/** Relikvie na zemi, o kterých hráč ví. V mlze leží ztlumené tam, kde je viděl naposledy. */
export class RelicLayer {
  private views = new Map<string, Sprite>()

  constructor(
    private art: Sprites,
    private objects: Container,
    private fog: FogLevels,
  ) {}

  update(relics: readonly Vec[]): void {
    const lost = new Set(this.views.keys())
    for (const { x, y } of relics) {
      const key = `${x},${y}`
      lost.delete(key)
      let s = this.views.get(key)
      if (!s) {
        const w = tileToWorld(x, y)
        s = this.objects.addChild(makeSprite(this.art, 'relic', w.x, w.y))
        s.zIndex = depth(x, y) * 100 + 9
        this.views.set(key, s)
      }
      s.tint = this.fog.on ? tintOf(this.fog.light(x, y)) : 0xffffff
    }
    for (const key of lost) {
      this.views.get(key)!.destroy()
      this.views.delete(key)
    }
  }
}
