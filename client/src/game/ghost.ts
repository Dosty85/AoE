import { Container, Graphics, Sprite } from 'pixi.js'
import { BUILDING_RADIUS } from '@shared/constants'
import { BuildingKind } from '@shared/sim/state'
import { depth, tileToWorld } from '../render/iso'
import { Sprites } from '../render/sprites'
import { footprint } from './overlays'
import { makeSprite } from './spriteKit'

/** Náhled umisťované budovy. Vždy nejvýš jeden. */
export class Ghost {
  private sprite: Sprite | null = null
  private kind: BuildingKind | null = null

  constructor(
    private art: Sprites,
    private objects: Container,
    private team: number,
  ) {}

  /** Náhled odpovídá režimu umisťování, starý se vždy uklidí. */
  show(kind: BuildingKind | null): void {
    if (kind === this.kind) return
    this.kind = kind
    this.sprite?.destroy()
    this.sprite = null
    if (!kind) return
    this.sprite = makeSprite(this.art, `${kind}_${this.team}`)
    this.sprite.alpha = 0.7
    this.objects.addChild(this.sprite)
  }

  update(kind: BuildingKind, { gx, gy }: { gx: number; gy: number }, ok: boolean, decal: Graphics): void {
    if (!this.sprite) return
    const w = tileToWorld(gx, gy)
    this.sprite.position.set(w.x, w.y)
    this.sprite.zIndex = depth(gx, gy) * 100 + 50
    this.sprite.tint = ok ? 0xffffff : 0xff7777
    footprint(decal, gx, gy, BUILDING_RADIUS[kind]).fill({ color: ok ? 0x4cff5a : 0xff3322, alpha: 0.35 })
  }
}
