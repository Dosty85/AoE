import { Container, Sprite } from 'pixi.js'
import { God, HORSE, SiteKind } from '@shared/data/nature'
import type { SeenSite } from '@shared/sim/legends/sites'
import type { Entity } from '@shared/sim/state'
import { RIM, siteOrder } from '../input/picking'
import { FogLevels, tintOf } from '../render/fogLevels'
import { unitFrame } from '../render/frames'
import { tileToWorld } from '../render/iso'
import { drawnAs, SHADOW } from '../render/looks'
import type { Sprites } from '../render/sprites'
import { showSprite } from './spriteKit'

/** Kruh místa na zemi, v projekci elipsa. Poloosy v px. */
export function siteRing(radius: number): { rx: number; ry: number } {
  const rx = (radius + RIM) * 64 * Math.SQRT2
  return { rx, ry: rx / 2 }
}

/** Model místa: pod jakým jménem je v sadě a jak je natočený. */
const MODELS: Record<SiteKind, { unit: string; face: number }> = {
  horse: { unit: 'trojanHorse', face: HORSE.face },
  lair: { unit: 'lair', face: 0 },
  sword: { unit: 'sword', face: 0 },
  henge: { unit: 'henge', face: 0 },
  altar: { unit: 'altar', face: 0 },
}

/** Legendární místa, o kterých hráč ví. V mlze jsou ztlumená. Kůň je postava, tady se kreslí, jen když na něj není vidět. */
export class SiteLayer {
  private views = new Map<number, Sprite>()

  constructor(
    private art: Sprites,
    private objects: Container,
    private fog: FogLevels,
    private god: God,
  ) {}

  /** Jméno obrázku místa. Než se model načte, je to jen stín na zemi. Obětiště má každý bůh jiné. */
  frame({ kind, taken }: SeenSite): string {
    const { unit, face } = MODELS[kind]
    const ready = drawnAs(this.art, unit)
    return ready ? unitFrame(ready, -1, kind === 'altar' ? this.god : taken ? 'empty' : 'idle', face, 0) : SHADOW
  }

  update(sites: readonly SeenSite[], entities: readonly Entity[]): void {
    const lost = new Set(this.views.keys())
    for (const site of sites) {
      const { id, kind, x, y } = site
      lost.delete(id)
      let g = this.views.get(id)
      if (!g) {
        g = this.objects.addChild(new Sprite())
        const w = tileToWorld(x, y)
        g.position.set(w.x, w.y)
        g.zIndex = siteOrder(site)
        this.views.set(id, g)
      }
      this.art.need([MODELS[kind].unit])
      showSprite(this.art, g, this.frame(site))
      g.visible = kind !== 'horse' || !entities.some((e) => e.kind === 'trojanHorse')
      g.tint = this.fog.on ? tintOf(this.fog.light(x, y)) : 0xffffff
    }
    for (const id of lost) {
      this.views.get(id)!.destroy()
      this.views.delete(id)
    }
  }
}
