import { Container, Graphics, Sprite } from 'pixi.js'
import { BUILDING_RADIUS } from '@shared/constants'
import { Axis, BuildingKind } from '@shared/sim/state'
import { depth, tileToWorld } from '../render/iso'
import { Around, buildingLook } from '../render/looks'
import { Sprites } from '../render/sprites'
import { footprint } from './overlays'
import { showSprite } from './spriteKit'

/** Náhled umisťované budovy. Vždy nejvýš jeden. */
export class Ghost {
  private sprite: Sprite | null = null
  private kind: BuildingKind | null = null

  constructor(
    private art: Sprites,
    private objects: Container,
    private team: number,
    private around: Around,
  ) {}

  /** Náhled odpovídá režimu umisťování, starý se vždy uklidí. */
  show(kind: BuildingKind | null): void {
    if (kind === this.kind) return
    this.kind = kind
    this.sprite?.destroy()
    this.sprite = null
    if (!kind) return
    this.sprite = new Sprite()
    this.sprite.alpha = 0.7
    this.objects.addChild(this.sprite)
  }

  update(kind: BuildingKind, { gx, gy, axis }: { gx: number; gy: number; axis?: Axis }, ok: boolean, decal: Graphics): void {
    if (!this.sprite) return
    const w = tileToWorld(gx, gy)
    const site = { kind, x: gx, y: gy, radius: BUILDING_RADIUS[kind], axis, owner: this.team }
    showSprite(this.art, this.sprite, buildingLook(this.art, site, this.around).base)
    this.sprite.position.set(w.x, w.y)
    this.sprite.zIndex = depth(gx, gy) * 100 + 50
    this.sprite.tint = ok ? 0xffffff : 0xff7777
    footprint(decal, gx, gy, BUILDING_RADIUS[kind], axis).fill({ color: ok ? 0x4cff5a : 0xff3322, alpha: 0.35 })
  }
}
