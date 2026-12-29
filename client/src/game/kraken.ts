import { SIM_HZ, TILE_W } from '@shared/constants'
import { KRAKEN } from '@shared/data/nature'
import type { Entity, GameState, Vec } from '@shared/sim/state'
import { Container, Graphics, GraphicsContext, Sprite } from 'pixi.js'
import { FogLevels, tintOf } from '../render/fogLevels'
import { frameAt, unitFrame } from '../render/frames'
import { depth, tileToWorld } from '../render/iso'
import { calm } from '../render/life'
import { hash } from '../render/scatter'
import { Scene } from '../render/scene'
import { Sprites } from '../render/sprites'
import { Countdown, CountdownShapes, placeCountdown } from './countdown'
import { EntityLayer } from './entities'
import { showSprite } from './spriteKit'

const REACH = 1.25 * TILE_W * Math.SQRT1_2 // vodorovný poloměr odpočtu v px
const RISE = 0.7 // s, za jak dlouho chapadla vylezou
const BUBBLES = 14 // na jedno místo
const LIFE = 2.2 // s, než bublina vystoupá a praskne

/** Chapadla kolem jedné lodi. */
interface Grip extends Countdown {
  back: Sprite
  front: Sprite
  ship: Entity
}

/** Bubliny nad hlídanými místy, chapadla kolem chycených lodí a odpočet nad nimi. */
export class KrakenLayer {
  private spots = new Map<string, Container<Graphics>>()
  private grips = new Map<number, Grip>()
  private going: { sprite: Sprite; age: number }[] = [] // chapadla, která se zatahují
  private bubble = new GraphicsContext().circle(0, 0, 8.5).fill({ color: 0xdff4f6, alpha: 0.45 }).stroke({ width: 2, color: 0xf4ffff, alpha: 0.95 }).circle(-3, -3, 2.2).fill(0xffffff)
  private burst = new GraphicsContext().ellipse(0, 0, 12, 6).stroke({ width: 2, color: 0xf4ffff, alpha: 0.9 })
  private rings = new CountdownShapes(REACH)
  private time = 0
  private still = calm()

  constructor(
    private scene: Scene,
    private art: Sprites,
    private entities: EntityLayer,
    private fog: FogLevels,
  ) {}

  update(state: GameState, dt: number): void {
    this.time += dt
    this.drawBubbles(state.bubbles)
    this.drawGrips(state)
    this.sink(dt)
  }

  // ---------- bubliny ----------

  /** Kde chobotnice hlídá, tam to bublá pořád, v mlze ztlumeně. */
  private drawBubbles(places: readonly Vec[]): void {
    if (places.length) this.art.need(['kraken'])
    const lost = new Set(this.spots.keys())
    for (const { x, y } of places) {
      const key = `${x},${y}`
      lost.delete(key)
      let spot = this.spots.get(key)
      if (!spot) {
        spot = this.scene.objects.addChild(new Container<Graphics>())
        for (let i = 0; i < BUBBLES; i++) spot.addChild(new Graphics(this.bubble))
        const w = tileToWorld(x, y)
        spot.position.set(w.x, w.y)
        spot.zIndex = depth(x, y) * 100 + 11 // i přes chobotnici
        this.spots.set(key, spot)
      }
      spot.tint = this.fog.on ? tintOf(this.fog.light(x, y)) : 0xffffff
      spot.children.forEach((g, i) => this.drawBubble(g, i))
    }
    for (const key of lost) {
      this.spots.get(key)!.destroy({ children: true })
      this.spots.delete(key)
    }
  }

  private drawBubble(g: Graphics, i: number): void {
    const age = (this.still ? 0 : this.time) / LIFE + i / BUBBLES + hash(i, 0, 90) * 0.1
    const turn = Math.floor(age)
    const k = age - turn
    const a = hash(i, turn, 91) * 2 * Math.PI
    const d = 36 + hash(i, turn, 92) * 40
    const pops = k > 0.85
    g.context = pops ? this.burst : this.bubble
    g.position.set(Math.cos(a) * d, Math.sin(a) * d * 0.5 - Math.min(k, 0.85) * 13)
    g.scale.set(pops ? 0.5 + (k - 0.85) * 6 : (0.35 + 0.65 * k) * (0.6 + 0.7 * hash(i, turn, 93)))
    g.alpha = pops ? (1 - k) / 0.15 : Math.min(1, k * 5)
  }

  // ---------- chapadla ----------

  private drawGrips({ entities, tick }: GameState): void {
    this.rings.fit(this.scene.world.scale.x)
    const lost = new Set(this.grips.keys())
    for (const e of entities) {
      if (e.heldBy === null) continue
      lost.delete(e.id)
      this.art.need(['kraken'])
      let g = this.grips.get(e.id)
      if (!g) this.grips.set(e.id, (g = this.grab(e)))
      g.ship = e
      this.drawGrip(g, tick)
    }
    for (const id of lost) this.release(this.grips.get(id)!, entities.some((e) => e.id === id))
  }

  private grab(ship: Entity): Grip {
    const { objects, decals, overlay } = this.scene
    const g = { ship, back: objects.addChild(new Sprite()), front: objects.addChild(new Sprite()), ...this.rings.make() }
    decals.addChild(g.ring, g.timer)
    overlay.addChild(g.rim, g.hand)
    return g
  }

  private drawGrip(g: Grip, tick: number): void {
    const { ship } = g
    const at = this.entities.spriteOf(ship.id) ?? tileToWorld(ship.x, ship.y)
    const left = Math.max(0, ship.heldUntil - tick) / SIM_HZ
    const since = KRAKEN.holds - left
    placeCountdown(g, at.x, at.y, left / KRAKEN.holds)
    const z = depth(ship.x, ship.y) * 100 + 10
    g.back.zIndex = z - 0.5
    g.front.zIndex = z + 0.5
    for (const s of [g.back, g.front]) s.position.set(at.x, at.y)
    const rises = since < RISE
    g.back.visible = !rises && this.art.ready('kraken')
    g.front.visible = this.art.ready('kraken')
    if (!g.front.visible) return
    // vylézají stejně, jako se zatahují, jen pozpátku
    if (rises) return showSprite(this.art, g.front, this.frame('drag', (1 - since / RISE) * this.art.units.kraken.drag.time))
    showSprite(this.art, g.back, this.frame('gripBack', this.time))
    showSprite(this.art, g.front, this.frame('grip', this.time))
  }

  private frame(anim: string, t: number): string {
    const { frames, time, once } = this.art.units.kraken[anim]
    return unitFrame('kraken', -1, anim, KRAKEN.face, frameAt(t, frames, time, !!once))
  }

  /** Chapadla se zatáhnou, ať loď pustila, nebo stáhla. Co zmizelo v mlze, o tom hráč neví. */
  private release({ ship, back, front, ring, timer, rim, hand }: Grip, freed: boolean): void {
    this.grips.delete(ship.id)
    for (const g of [back, ring, timer, rim, hand]) g.destroy()
    if ((!freed && ship.hp > 0) || !front.visible) front.destroy()
    else this.going.push({ sprite: front, age: 0 })
  }

  private sink(dt: number): void {
    if (!this.going.length) return
    const { time } = this.art.units.kraken.drag
    this.going = this.going.filter((g) => {
      g.age += dt
      if (g.age >= time) g.sprite.destroy()
      else showSprite(this.art, g.sprite, this.frame('drag', g.age))
      return g.age < time
    })
  }

  destroy(): void {
    this.rings.destroy()
    this.bubble.destroy()
    this.burst.destroy()
  }
}
