import { allied, hostile } from '@shared/sim/diplomacy'
import type { SeenSite } from '@shared/sim/legends/sites'
import { Entity, GameState, entityById, isUnit } from '@shared/sim/state'
import { Viewed, pickSite, viewPick } from '../input/inspect'
import { Hover, isAlly, strangerOr } from '../input/orders'
import { PickTarget, Point, fillGaps, groundTarget, pickTarget } from '../input/picking'
import { tileToWorld, worldToTile } from '../render/iso'
import { Scene } from '../render/scene'
import { Sprites } from '../render/sprites'
import { DecorLayer } from './decor'
import { EntityLayer } from './entities'
import { SiteLayer } from './sites'

/** O kolik px obrazovky smí klik minout jednotku. */
const CLICK_SLACK = 10

/** Co je na obrazovce pod kurzorem. Body jsou v pixelech canvasu. */
export class Picker {
  constructor(
    private scene: Scene,
    private art: Sprites,
    private state: GameState,
    private me: number,
    private entities: EntityLayer,
    private decor: DecorLayer,
    private sites: SiteLayer,
  ) {}

  toWorld(p: Point): Point {
    const w = this.scene.world
    return { x: (p.x - w.x) / w.scale.x, y: (p.y - w.y) / w.scale.y }
  }

  tileAt(p: Point): { gx: number; gy: number } {
    const w = this.toWorld(p)
    return worldToTile(w.x, w.y)
  }

  /** Entity tak, jak jsou právě nakreslené, pro trefování myší. */
  targets(keep: (e: Entity) => boolean): PickTarget[] {
    const out: PickTarget[] = []
    for (const e of this.state.entities) {
      const s = this.entities.spriteOf(e.id)
      if (!s || !keep(e)) continue
      const mask = this.art.mask(this.entities.baseOf(e))
      out.push({ id: e.id, x: s.x, y: s.y, order: s.zIndex, unit: isUnit(e.kind), radius: e.radius, axis: e.axis, mask })
    }
    return out
  }

  entityAt(p: Point, keep: (e: Entity) => boolean): Entity | null {
    const w = this.toWorld(p)
    const id = pickTarget(this.targets(keep), w.x, w.y, CLICK_SLACK / this.scene.world.scale.x)
    return id === null ? null : (entityById(this.state, id) ?? null)
  }

  ownAt(p: Point): Entity | null {
    return this.entityAt(p, (e) => e.owner === this.me)
  }

  /** Co vybere levý klik: vlastní na ovládání, cokoli jiného jen k prohlédnutí. */
  viewAt(p: Point): Viewed | null {
    const w = this.toWorld(p)
    const own = this.targets((e) => e.owner === this.me)
    const foreign = this.targets((e) => e.owner !== this.me)
    return viewPick(own, foreign, this.resourceTargets(), w.x, w.y, CLICK_SLACK / this.scene.world.scale.x, this.siteTargets())
  }

  hoverAt(p: Point): Hover {
    const site = this.siteAt(p)
    // když je místo vidět, jsou budovy a zdroje v tom bodě až za ním; jednotky mají přednost vždycky
    const seen = (e: Entity | null): Entity | null => (site && e && !isUnit(e.kind) ? null : e)
    const own = seen(this.ownAt(p))
    return {
      own,
      ...strangerOr(seen(this.entityAt(p, (e) => hostile(this.state, this.me, e.owner)))),
      ally: seen(this.entityAt(p, (e) => isAlly(this.state, this.me, e))),
      resource: site ? null : this.resourceAt(p),
      relic: this.relicAt(p),
      site,
      front: !!site && !!own && !this.siteAt(p, (e) => e === own),
      ground: this.tileAt(p),
    }
  }

  /** Legendární místo, do jehož kruhu nebo obrázku míří a nic ho tam nezakrývá. Vlastní a spojenecké jednotky kolem něj postávají běžně, ty se nepočítají. */
  private siteAt(p: Point, blocks = (e: Entity): boolean => !isUnit(e.kind) || !allied(this.state, this.me, e.owner)): SeenSite | null {
    if (!this.state.seenSites.length) return null
    const w = this.toWorld(p)
    const id = pickSite(this.siteTargets(), () => [...this.targets(blocks), ...this.resourceTargets()], w.x, w.y)
    return this.state.seenSites.find((s) => s.id === id) ?? null
  }

  private siteTargets(): PickTarget[] {
    return this.state.seenSites.map((s) => ({ ...groundTarget(s), mask: fillGaps(this.art.mask(this.sites.frame(s))) }))
  }

  /** Relikvie pod kurzorem, i když míří na její vršek nad dlaždicí. */
  private relicAt(p: Point): { gx: number; gy: number } | null {
    const at = this.toWorld(p)
    const hit = this.state.relics.find(({ x, y }) => {
      const w = tileToWorld(x, y)
      return Math.abs(at.x - w.x) < 30 && at.y > w.y - 46 && at.y < w.y + 20
    })
    return hit ? { gx: hit.x, gy: hit.y } : null
  }

  /** Dlaždice zdroje, na jehož sprite ukazuje bod (koruna stromu přesahuje na dlaždice za ním). */
  private resourceAt(p: Point): { gx: number; gy: number } | null {
    const w = this.toWorld(p)
    const idx = pickTarget(this.resourceTargets(), w.x, w.y, 0)
    const { size } = this.state.map
    return idx === null ? null : { gx: idx % size, gy: Math.floor(idx / size) }
  }

  /** Známé zdroje, `id` je číslo dlaždice. */
  private resourceTargets(): PickTarget[] {
    const targets: PickTarget[] = []
    for (const [idx, { sprite: s, name }] of this.decor.resources) {
      if (!s.visible) continue // neprozkoumané
      targets.push({ id: idx, x: s.x, y: s.y, order: s.zIndex, unit: false, radius: 0, mask: this.art.mask(name) })
    }
    return targets
  }
}
