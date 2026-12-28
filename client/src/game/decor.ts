import { Container, Sprite } from 'pixi.js'
import { GameMap } from '@shared/types'
import { FogLevels, multiply, tintOf } from '../render/fogLevels'
import { depth, tileToWorld } from '../render/iso'
import { resourceSprite, variant } from '../render/scatter'
import { Sprites } from '../render/sprites'
import { makeSprite } from './spriteKit'

/** Stromy, keře a ložiska na mapě. */
export class DecorLayer {
  /** index dlaždice -> nakreslený zdroj */
  readonly resources = new Map<number, { sprite: Sprite; name: string; tint: number }>()

  constructor(
    private art: Sprites,
    private map: GameMap,
    objects: Container,
    private litter: Container,
  ) {
    map.tiles.forEach((t, idx) => {
      if (!t.resource) return
      const [gx, gy] = [idx % map.size, Math.floor(idx / map.size)]
      const w = tileToWorld(gx, gy)
      const { name, x, y, tint, scale } = resourceSprite(map, gx, gy)
      const sprite = makeSprite(art, name, w.x + x, w.y + y)
      sprite.scale.set(sprite.scale.x * scale)
      sprite.tint = tint
      sprite.zIndex = depth(gx, gy) * 100 + 1 + y
      objects.addChild(sprite)
      this.resources.set(idx, { sprite, name, tint })
    })
  }

  /** Zdroje v mlze ztmaví, neprozkoumané schová. Volat, jen když se mlha hýbe. */
  shade(fog: FogLevels): void {
    const { size } = this.map
    for (const [idx, { sprite, tint }] of this.resources) {
      const [gx, gy] = [idx % size, Math.floor(idx / size)]
      const known = fog.known(gx, gy)
      sprite.visible = known > 0
      sprite.alpha = known
      sprite.tint = multiply(tint, tintOf(fog.light(gx, gy)))
    }
  }

  /** Uklidí vytěžené zdroje. Vrací, jestli se něco změnilo. */
  removeDepleted(): boolean {
    let changed = false
    for (const [idx, { sprite, name }] of this.resources) {
      if (this.map.tiles[idx].resource) continue
      if (name.startsWith('tree_')) this.litter.addChild(makeSprite(this.art, variant('stump', 2, idx, 0), sprite.x, sprite.y))
      sprite.destroy()
      this.resources.delete(idx)
      changed = true
    }
    return changed
  }
}
