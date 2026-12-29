import { TILE_H } from '@shared/constants'
import type { FogLook } from '@shared/sim/nature/fog'
import type { GameState } from '@shared/sim/state'
import { Container, Graphics, GraphicsContext, Sprite } from 'pixi.js'
import type { Rect } from '../render/fauna'
import { FogLevels } from '../render/fogLevels'
import { frameAt, unitFrame } from '../render/frames'
import { calm } from '../render/life'
import { Sprites } from '../render/sprites'
import { skyEvents } from '../render/weather'
import { Figure, Sights } from './sights'
import { showSprite } from './spriteKit'

/** Kreslí výjevy z legend. Kdo má v systému omezené animace nebo hraje bez Legend, nevidí nic a nic nestahuje. */
export class SightLayer {
  private sights: Sights | null
  private sprites: Sprite[] = []
  private shadow = new GraphicsContext().ellipse(0, 0, 34, 15).fill({ color: 0x10202a })
  private shade: Graphics

  constructor(
    private art: Sprites,
    private objects: Container, // co stojí na zemi
    private sky: Container, // co letí nad vším
    private fog: FogLevels,
    private look: FogLook,
    legends: boolean,
  ) {
    this.sights = legends && !calm() ? new Sights() : null
    this.shade = objects.addChild(new Graphics(this.shadow))
    this.shade.visible = false
  }

  update(state: GameState, dt: number, view: Rect): void {
    if (!this.sights) return
    this.sights.step(dt, {
      state,
      view,
      light: (gx, gy) => this.fog.light(gx, gy),
      mist: this.look === 'mist' && skyEvents(state).some((e) => e.kind === 'fog' && state.tick >= e.on && state.tick < e.until),
      ready: (kind) => {
        this.art.need([kind])
        return this.art.ready(kind)
      },
    })
    const { figures } = this.sights
    while (this.sprites.length > figures.length) this.sprites.pop()!.destroy()
    this.shade.visible = false
    figures.forEach((f, i) => this.draw(f, i))
  }

  private draw(f: Figure, i: number): void {
    const s = (this.sprites[i] ??= new Sprite())
    const { frames, time, once } = this.art.units[f.kind][f.anim]
    showSprite(this.art, s, unitFrame(f.kind, -1, f.anim, f.dir, frameAt(f.t, frames, time, once)))
    const layer = f.lift > 0 ? this.sky : this.objects
    if (s.parent !== layer) layer.addChild(s)
    s.position.set(f.x, f.y - f.lift)
    s.zIndex = order(f.y)
    s.alpha = f.alpha
    if (f.lift <= 0) return
    // stín na hladině houstne, jak padá
    const near = Math.max(0, 1 - f.lift / 300)
    this.shade.visible = true
    this.shade.position.set(f.x, f.y)
    this.shade.scale.set(1.5 - near * 0.6)
    this.shade.alpha = f.alpha * (0.14 + near * 0.3)
    this.shade.zIndex = order(f.y)
  }

  /** Co je zrovna nakreslené, pro ladění a testy. */
  drawn(): string[] {
    return (this.sights?.figures ?? []).filter((_, i) => this.sprites[i]?.parent && this.sprites[i].alpha > 0.5).map((f) => f.kind)
  }

  destroy(): void {
    this.shadow.destroy()
  }
}

/** Stejné řazení jako jednotky, viz entities.ts. */
const order = (y: number): number => (y / (TILE_H / 2)) * 100 + 10
