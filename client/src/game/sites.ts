import { Container, Graphics, Sprite } from 'pixi.js'
import { HORSE, SiteKind } from '@shared/data/nature'
import type { SeenSite } from '@shared/sim/legends/sites'
import type { Entity } from '@shared/sim/state'
import { SITE_COLOR } from '../palette'
import { Point, RIM, siteOrder } from '../input/picking'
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

/** Kde stojí kameny kolem místa, v px od jeho středu, zadní první. */
export function siteStones(radius: number): Point[] {
  const count = 6 + radius * 3
  const { rx, ry } = siteRing(radius)
  const stones = Array.from({ length: count }, (_, i) => (i * 2 * Math.PI) / count).map((a) => ({ x: Math.cos(a) * rx, y: Math.sin(a) * ry }))
  return stones.sort((a, b) => a.y - b.y)
}

/** Dočasný obrázek místa: kruh kamenů a uprostřed kámen v jeho barvě. Až bude model, vymění se jen tady. */
function picture(kind: SiteKind, radius: number): Graphics {
  const g = new Graphics()
  const stone = (x: number, y: number, size: number, color: number): void => {
    g.ellipse(x, y + 2, size * 1.1, size * 0.5).fill({ color: 0x000000, alpha: 0.3 })
    g.poly([x - size, y, x - size * 0.7, y - size * 1.5, x + size * 0.3, y - size * 1.9, x + size, y - size * 0.9, x + size * 0.9, y + 2]).fill(color).stroke({ width: 2, color: 0x1d1209, join: 'round' })
  }
  const around = siteStones(radius)
  for (const { x, y } of around.filter((s) => s.y < 0)) stone(x, y, 11, 0x9aa0a6)
  stone(0, 6, 20 + radius * 6, SITE_COLOR[kind])
  for (const { x, y } of around.filter((s) => s.y >= 0)) stone(x, y, 11, 0x9aa0a6)
  return g
}

/** Místa s vlastním modelem: pod jakým jménem je v sadě a jak je natočený. */
const MODELS: Partial<Record<SiteKind, { unit: string; face: number }>> = {
  horse: { unit: 'trojanHorse', face: HORSE.face },
  lair: { unit: 'lair', face: 0 },
  sword: { unit: 'sword', face: 0 },
  henge: { unit: 'henge', face: 0 },
}

/** Legendární místa, o kterých hráč ví. V mlze jsou ztlumená. Kůň je postava, tady se kreslí, jen když na něj není vidět. */
export class SiteLayer {
  private views = new Map<number, Graphics | Sprite>()

  constructor(
    private art: Sprites,
    private objects: Container,
    private fog: FogLevels,
  ) {}

  /** Jméno obrázku místa. Bez modelu je to jen stín na zemi. */
  frame({ kind, taken }: SeenSite): string {
    const { unit, face } = MODELS[kind] ?? { unit: kind, face: 0 }
    const ready = drawnAs(this.art, unit)
    return ready ? unitFrame(ready, -1, taken ? 'empty' : 'idle', face, 0) : SHADOW
  }

  update(sites: readonly SeenSite[], entities: readonly Entity[]): void {
    const lost = new Set(this.views.keys())
    for (const site of sites) {
      const { id, kind, x, y, radius } = site
      lost.delete(id)
      let g = this.views.get(id)
      if (!g) {
        g = this.objects.addChild(MODELS[kind] ? new Sprite() : picture(kind, radius))
        const w = tileToWorld(x, y)
        g.position.set(w.x, w.y)
        g.zIndex = siteOrder(site)
        this.views.set(id, g)
      }
      if (g instanceof Sprite) {
        this.art.need([MODELS[kind]!.unit])
        showSprite(this.art, g, this.frame(site))
        g.visible = kind !== 'horse' || !entities.some((e) => e.kind === 'trojanHorse')
      }
      g.tint = this.fog.on ? tintOf(this.fog.light(x, y)) : 0xffffff
    }
    for (const id of lost) {
      this.views.get(id)!.destroy()
      this.views.delete(id)
    }
  }
}
