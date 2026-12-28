import { Container, Sprite } from 'pixi.js'
import { GameMap } from '@shared/types'
import { Fauna, Rect } from './fauna'
import { Sprites } from './sprites'

/** Má hráč v systému omezené animace? Okrasné věci se pak nehýbou. */
export const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Kreslí ptáky, ryby, motýly a padající listí. Kdo má v systému vypnuté animace, nevidí nic. */
export class Life {
  readonly low = new Container({ isRenderGroup: true }) // stíny a ryby, pod jednotkami
  readonly high = new Container({ isRenderGroup: true }) // nad vším
  private fauna: Fauna
  private sprites: Sprite[] = []

  constructor(
    map: GameMap,
    private art: Sprites,
  ) {
    this.fauna = new Fauna(map, map.size)
    if (calm()) return
    for (const c of this.fauna.critters) {
      const s = new Sprite()
      this.sprites.push(s)
      const layer = c.low ? this.low : this.high
      layer.addChild(s)
    }
  }

  update(dt: number, view: Rect): void {
    if (!this.sprites.length) return
    this.fauna.step(dt, view)
    this.fauna.critters.forEach((c, i) => {
      const s = this.sprites[i]
      const p = this.art.get(c.sprite)
      s.alpha = c.alpha
      if (!c.alpha) return
      s.texture = p.texture
      s.anchor.set(p.anchorX, p.anchorY)
      s.position.set(c.x, c.y)
      s.scale.set(c.scale * p.scale, Math.abs(c.scale) * p.scale)
      s.rotation = c.rotation
      s.tint = c.tint
    })
  }
}
