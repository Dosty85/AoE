import { Container, Sprite } from 'pixi.js'
import { Entity, isUnit } from '@shared/sim/state'
import { Rect } from '../render/fauna'
import { calm } from '../render/life'
import { firesOn, flame, Puff, puffs } from '../render/smoke'
import { Sprites } from '../render/sprites'
import { EntityLayer } from './entities'
import { showSprite } from './spriteKit'

const MARGIN = 200 // px kolem obrazu, vysoká budova čouhá dovnitř

const inView = ({ x, y }: Sprite, view: Rect): boolean => x > view.x0 - MARGIN && x < view.x1 + MARGIN && y > view.y0 - MARGIN && y < view.y1 + MARGIN * 2

/** Kde na stromu hoří: o kolik px vedle kmene, v jakém dílu výšky a jak moc. */
const TREE_FIRES = [[-9, 0.2, 0.8], [11, 0.5, 1], [-10, 0.72, 0.9]] as const

/** Oheň a kouř na poškozených budovách a hořících stromech a kouř z komínů. */
export class FireLayer {
  private pool: Sprite[] = []
  private used = 0
  private time = 0
  private still = calm()

  constructor(
    private art: Sprites,
    private entities: EntityLayer,
    private objects: Container,
  ) {}

  update(all: readonly Entity[], trees: readonly Sprite[], tick: number, dt: number, view: Rect): void {
    this.time += dt
    const before = this.used
    this.used = 0
    for (const e of all) {
      const struck = e.burnUntil > tick
      if (isUnit(e.kind) || (e.buildLeft > 0 && !struck)) continue
      const s = this.entities.spriteOf(e.id)
      if (s && inView(s, view)) this.burn(e, s, struck)
    }
    for (const t of trees) this.burnTree(t, view)
    for (let i = this.used; i < before; i++) this.pool[i].visible = false
  }

  private burn(e: Entity, at: Sprite, struck: boolean): void {
    const name = this.entities.baseOf(e)
    const fires = firesOn(this.art.spots(name, 'fires'), e, struck)
    const size = 0.75 + (1 - e.hp / e.maxHp) * 0.75 + e.radius * 0.15
    for (let i = 0; i < fires.length; i++) {
      const seed = e.id * 5 + i
      if (!this.still) for (const p of puffs(this.time, seed, true)) this.put(p, at, fires[i])
      this.put(flame(this.still ? 0 : this.time, seed, size), at, fires[i])
    }
    // z každého druhého domu, ať nad městem není mlha
    if (fires.length || this.still || (e.kind === 'house' && e.id % 2)) return
    for (const spot of this.art.spots(name, 'smoke')) for (const p of puffs(this.time, e.id, false)) this.put(p, at, spot)
  }

  private burnTree(tree: Sprite, view: Rect): void {
    if (!tree.visible || !inView(tree, view)) return
    const tall = tree.height * tree.anchor.y
    TREE_FIRES.forEach(([x, up, size], i) => {
      const seed = Math.abs(Math.round(tree.x)) + i // číslo snímku musí být celé a kladné
      const spot = [x, -tall * up] as const
      if (!this.still && i === 2) for (const p of puffs(this.time, seed, true)) this.put(p, tree, spot)
      this.put(flame(this.still ? 0 : this.time, seed, size), tree, spot)
    })
  }

  private put(p: Puff, at: Sprite, [x, y]: readonly [number, number]): void {
    const s = (this.pool[this.used++] ??= this.objects.addChild(new Sprite()))
    showSprite(this.art, s, p.sprite)
    s.visible = true
    s.position.set(at.x + x + p.x, at.y + y + p.y)
    s.scale.set(p.scale * this.art.get(p.sprite).scale)
    s.alpha = p.alpha
    s.tint = p.tint
    s.zIndex = at.zIndex + 0.5
  }
}
