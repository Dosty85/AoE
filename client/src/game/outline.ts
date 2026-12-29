import { Sprite, Texture } from 'pixi.js'
import { canSee } from '@shared/sim/sight'
import { GameState, isUnit } from '@shared/sim/state'
import { Cover, CoverGrid, Placed } from '../render/cover'
import { Rect } from '../render/fauna'
import { OutlineMesh } from '../render/outlineMesh'
import { Scene } from '../render/scene'
import { Sprites } from '../render/sprites'
import { DecorLayer } from './decor'
import { EntityLayer } from './entities'

const LIGHTER = 0.25 // o kolik je obrys světlejší než barva hráče, ať je vidět i na střeše téže barvy

/** Barva hráče pro shader: světlejší, v pořadí bajtů ABGR. */
function outlineColor(color: number): number {
  const part = (shift: number): number => Math.round(((color >> shift) & 255) * (1 - LIGHTER) + 255 * LIGHTER)
  return ((255 << 24) | (part(0) << 16) | (part(8) << 8) | part(16)) >>> 0
}

function place(s: Sprite, to: Placed): void {
  const { width, height } = s.texture.orig
  const { uvs } = s.texture
  const [w, h] = [width * s.scale.x, height * s.scale.y]
  to.x0 = s.x - s.anchor.x * w
  to.y0 = s.y - s.anchor.y * h
  to.x1 = to.x0 + w
  to.y1 = to.y0 + h
  to.u0 = uvs.x0
  to.v0 = uvs.y0
  to.u1 = uvs.x2
  to.v1 = uvs.y2
}

const spot = (): Placed => ({ x0: 0, y0: 0, x1: 0, y1: 0, u0: 0, v0: 0, u1: 0, v1: 0 })

/** Obrys jednotek schovaných za stromem nebo budovou, v barvě jejich hráče. */
export class OutlineLayer {
  private grid = new CoverGrid<Sprite>()
  private buildings = new Map<Sprite, { cover: Cover<Sprite>; texture: Texture }>()
  private mesh: OutlineMesh
  private colors: number[]
  private unit = spot()

  constructor(
    scene: Scene,
    art: Sprites,
    private entities: EntityLayer,
    decor: DecorLayer,
    private me: number,
  ) {
    this.colors = art.colors.map(outlineColor)
    this.mesh = new OutlineMesh(scene.app.renderer.resolution)
    scene.overlay.addChild(this.mesh.view)
    for (const { sprite, name } of decor.resources.values()) if (name.startsWith('tree_')) this.grid.add(this.coverOf(sprite))
  }

  private coverOf(s: Sprite): Cover<Sprite> {
    const c = { ...spot(), order: s.zIndex, item: s }
    place(s, c)
    return c
  }

  /** Budova se mění, jak roste, a brána se otevírá. */
  private syncBuildings(): void {
    this.entities.eachBuilding((s) => {
      const known = this.buildings.get(s)
      if (known?.texture === s.texture && known.cover.order === s.zIndex) return
      if (known) this.grid.remove(known.cover)
      const cover = this.coverOf(s)
      this.grid.add(cover)
      this.buildings.set(s, { cover, texture: s.texture })
    })
    for (const [s, { cover }] of this.buildings) {
      if (!s.destroyed) continue
      this.grid.remove(cover)
      this.buildings.delete(s)
    }
  }

  update(state: GameState, view: Rect): void {
    this.syncBuildings()
    const { unit } = this
    for (const e of state.entities) {
      if (e.owner < 0 || e.hp <= 0 || !isUnit(e.kind)) continue
      const s = this.entities.spriteOf(e.id)
      if (!s) continue
      place(s, unit)
      if (unit.x1 < view.x0 || unit.x0 > view.x1 || unit.y1 < view.y0 || unit.y0 > view.y1 || !canSee(state, this.me, e)) continue
      this.grid.near(unit, s.zIndex, (c) => {
        // pokácený strom, nebo strom, o kterém hráč ještě neví
        if (c.item.destroyed) this.grid.remove(c)
        else if (c.item.visible) this.mesh.add(unit, s.texture.source, c, c.item.texture.source, this.colors[e.owner])
      })
    }
    this.mesh.flush()
  }

  destroy(): void {
    this.mesh.destroy()
  }
}
