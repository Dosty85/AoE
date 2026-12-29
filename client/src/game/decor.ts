import { Container, Sprite } from 'pixi.js'
import type { Vec } from '@shared/sim/state'
import { GameMap } from '@shared/types'
import { FogLevels, multiply, tintOf } from '../render/fogLevels'
import { depth, tileToWorld } from '../render/iso'
import { frameAt, unitFrame } from '../render/frames'
import { FISH, resourceSprite, variant } from '../render/scatter'
import { Sprites } from '../render/sprites'
import { makeSprite, showSprite } from './spriteKit'

const SHOAL = 1.3 // zvětšení, ať je hejno vidět i z dálky

/** Stromy, keře a ložiska na mapě. */
export class DecorLayer {
  /** index dlaždice -> nakreslený zdroj */
  readonly resources = new Map<number, { sprite: Sprite; name: string; tint: number; fish: boolean }>()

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
      this.resources.set(idx, { sprite, name, tint, fish: name === FISH })
      if (name === FISH) art.need(['fish'])
    })
  }

  /** Obrázky zdrojů na daných dlaždicích. */
  spritesOf(tiles: readonly Vec[]): readonly Sprite[] {
    return tiles.flatMap(({ x, y }) => this.resources.get(y * this.map.size + x)?.sprite ?? [])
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

  /** Hejna plavou, jakmile se jejich obrázky stáhnou. */
  animate(t: number): void {
    const anim = this.art.ready('fish') && this.art.units.fish?.idle
    if (!anim) return
    for (const [idx, r] of this.resources) {
      if (!r.fish) continue
      r.name = unitFrame('fish', -1, 'idle', idx % 8, frameAt(t + (idx % 7) * 0.4, anim.frames, anim.time, false))
      showSprite(this.art, r.sprite, r.name)
      r.sprite.scale.set(this.art.get(r.name).scale * SHOAL)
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
