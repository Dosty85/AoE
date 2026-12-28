import { Container, Sprite } from 'pixi.js'
import { Entity, isUnit } from '@shared/sim/state'
import { frameAt, unitFrame } from '../render/frames'
import { Ground } from '../render/ground'
import { depth, tileToWorld } from '../render/iso'
import { Motion } from '../render/motion'
import { Sprites } from '../render/sprites'
import { Undergrowth } from '../render/undergrowth'
import { makeSprite, showSprite } from './spriteKit'

interface EntityView {
  sprite: Sprite
  motion: Motion
  act: Entity['act']
  since: number // jak dlouho dělá totéž
  last: Entity
}

interface Remains {
  sprite: Sprite
  name: (t: number) => string
  age: number
  stay: number
}

/** Sprity jednotek a budov a to, co po nich zbude. */
export class EntityLayer {
  private views = new Map<number, EntityView>()
  private remains: Remains[] = []

  constructor(
    private art: Sprites,
    private ground: Ground,
    private objects: Container,
    private litter: Container,
    private undergrowth: Undergrowth,
  ) {}

  /** Kde je entita právě nakreslená. */
  spriteOf(id: number): Sprite | undefined {
    return this.views.get(id)?.sprite
  }

  update(entities: Entity[], dt: number): void {
    const alive = new Set<number>()
    for (const e of entities) {
      alive.add(e.id)
      this.sync(e, this.views.get(e.id) ?? this.add(e), dt)
    }
    for (const [id, v] of this.views) {
      if (alive.has(id)) continue
      this.leaveRemains(v)
      this.views.delete(id)
    }
  }

  updateRemains(dt: number): void {
    this.remains = this.remains.filter((r) => {
      r.age += dt
      showSprite(this.art, r.sprite, r.name(r.age))
      r.sprite.alpha = Math.min(1, (r.stay - r.age) / 2)
      if (r.age < r.stay) return true
      r.sprite.destroy()
      return false
    })
  }

  /** Jaký obrázek entita právě má. Jednotky animuje činnost ze simulace. */
  private spriteName(e: Entity, since: number): string {
    if (!isUnit(e.kind)) return e.buildLeft > 0 ? `site_${e.radius}` : `${e.kind}_${e.owner}`
    const a = this.art.units[e.kind][e.act]
    return unitFrame(e.kind, e.owner, e.act, e.face, frameAt(since, a.frames, a.time, a.once))
  }

  private add(e: Entity): EntityView {
    const w = tileToWorld(e.x, e.y)
    const sprite = new Sprite()
    this.objects.addChild(sprite)
    // posun začátku, ať skupina nepochoduje jako jeden muž
    const v = { sprite, motion: new Motion(w.x, w.y), act: e.act, since: (e.id * 0.37) % 1, last: e }
    this.views.set(e.id, v)
    if (!isUnit(e.kind)) {
      this.ground.tread(Math.round(e.x), Math.round(e.y), e.radius)
      this.undergrowth.clear(Math.round(e.x), Math.round(e.y), e.radius)
    }
    return v
  }

  private sync(e: Entity, v: EntityView, dt: number): void {
    const w = tileToWorld(e.x, e.y)
    v.motion.to(w.x, w.y)
    const at = v.motion.advance(dt)
    v.sprite.position.set(at.x, at.y)
    v.sprite.zIndex = depth(e.x, e.y) * 100 + (isUnit(e.kind) ? 10 : 5)
    v.since += dt
    if (v.act !== e.act) {
      v.act = e.act
      v.since = 0
    }
    v.last = e
    showSprite(this.art, v.sprite, this.spriteName(e, v.since))
  }

  /** Padlá jednotka se skácí a zmizí, po budově zbudou trosky. */
  private leaveRemains({ sprite, last }: EntityView): void {
    const { x, y } = sprite
    sprite.destroy()
    const unit = isUnit(last.kind)
    const name = (t: number): string => {
      if (!unit) return `rubble_${last.radius}`
      const a = this.art.units[last.kind].die
      return unitFrame(last.kind, last.owner, 'die', last.face, frameAt(t, a.frames, a.time, true))
    }
    const s = this.litter.addChild(makeSprite(this.art, name(0), x, y))
    this.remains.push({ sprite: s, name, age: 0, stay: unit ? 6 : 25 })
  }
}
