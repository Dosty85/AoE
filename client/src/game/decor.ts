import { Container, Sprite } from 'pixi.js'
import { GameMap } from '@shared/types'
import { depth, tileToWorld } from '../render/iso'
import { decorFor, jitter, treeFor, variant } from '../render/scatter'
import { Sprites } from '../render/sprites'
import { makeSprite } from './spriteKit'

/** Stromy, ložiska a drobnosti na mapě. */
export class DecorLayer {
  /** index dlaždice -> nakreslený zdroj */
  readonly resources = new Map<number, { sprite: Sprite; name: string }>()

  constructor(
    private art: Sprites,
    private map: GameMap,
    objects: Container,
    private litter: Container,
  ) {
    map.tiles.forEach((t, idx) => {
      const [gx, gy] = [idx % map.size, Math.floor(idx / map.size)]
      const w = tileToWorld(gx, gy)
      if (t.resource) {
        const name = t.resource === 'wood' ? treeFor(gx, gy) : variant(t.resource === 'gold' ? 'gold' : 'berry', 3, gx, gy)
        const off = jitter(gx, gy, t.resource === 'wood' ? 14 : 5)
        const sprite = makeSprite(art, name, w.x + off.x, w.y + off.y)
        sprite.zIndex = depth(gx, gy) * 100 + 1 + off.y
        objects.addChild(sprite)
        this.resources.set(idx, { sprite, name })
      } else if (t.terrain !== 'water') {
        const d = decorFor(gx, gy)
        if (d) litter.addChild(makeSprite(art, d.name, w.x + d.x, w.y + d.y))
      }
    })
  }

  /** Uklidí vytěžené zdroje. Vrací, jestli se něco změnilo. */
  removeDepleted(): boolean {
    let changed = false
    for (const [idx, { sprite, name }] of this.resources) {
      if (this.map.tiles[idx].resource) continue
      if (/^(oak|pine)/.test(name)) this.litter.addChild(makeSprite(this.art, variant('stump', 2, idx, 0), sprite.x, sprite.y))
      sprite.destroy()
      this.resources.delete(idx)
      changed = true
    }
    return changed
  }
}
