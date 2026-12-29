import { Container, Sprite, Texture } from 'pixi.js'
import { SIM_HZ } from '@shared/constants'
import type { SeenEvent } from '@shared/sim/nature'
import type { GameState, Vec } from '@shared/sim/state'
import { FogLevels, tintOf } from '../render/fogLevels'
import { campAt, hullAt, impactOf, meteorFall, wreckShade } from '../render/gifts'
import { depth, tileToWorld } from '../render/iso'
import { calm } from '../render/life'
import { hash } from '../render/scatter'
import { flame } from '../render/smoke'
import type { Sprites } from '../render/sprites'
import { skyEvents } from '../render/weather'
import { softSpot } from './nature'
import { makeSprite, showSprite } from './spriteKit'

const TAIL = 14 // kousků ohnivé stopy
const CLOUDS = 16 // obláčků prachu
const BLAZE = 0.75 // velikost plamene v ohništi

/** Co spadne z nebe a co vyplaví moře. Hromádky zlata, ložisko a velryba jsou ve hře doopravdy a kreslí je jiné vrstvy. */
export class GiftLayer {
  private wrecks = new Map<number, Sprite>()
  private camps = new Map<number, { fire: Sprite; blaze: Sprite }>()
  private sky = new Container()
  private tail: Sprite[] = []
  private rock: Sprite | null = null
  private glow: Sprite | null = null
  private dust: Sprite[] = []
  private spot: Texture | null = null
  private still = calm()

  constructor(
    private art: Sprites,
    private objects: Container,
    overlay: Container,
    private fog: FogLevels,
  ) {
    overlay.addChild(this.sky)
  }

  update(state: GameState): void {
    const events = skyEvents(state)
    const meteor = events.find((e) => e.kind === 'meteor' && e.at)
    this.sky.visible = !!meteor
    if (meteor) this.drawMeteor(meteor, state.tick)
    this.drawWrecks(events, state)
    this.drawCamps(events, state.tick)
  }

  private spark(tint: number): Sprite {
    const s = this.sky.addChild(new Sprite((this.spot ??= softSpot())))
    s.anchor.set(0.5)
    s.tint = tint
    s.blendMode = 'add'
    return s
  }

  private drawMeteor(e: SeenEvent, tick: number): void {
    if (!this.rock) {
      for (let i = TAIL; i > 0; i--) this.tail.push(this.spark(i < 4 ? 0xffe9a8 : i < 8 ? 0xff9a30 : 0xc8441a))
      this.glow = this.spark(0xffd060)
      this.rock = this.sky.addChild(makeSprite(this.art, 'meteor'))
      this.rock.scale.set(this.rock.scale.x * 1.35) // letí nad mapou, blíž k oku
      for (let i = 0; i < CLOUDS; i++) this.dust.push(this.sky.addChild(makeSprite(this.art, `smoke_${i % 4}`)))
    }
    const { x, y } = tileToWorld(e.at!.x, e.at!.y)
    const fall = meteorFall(e, tick)
    const age = impactOf(e, tick)
    this.rock.visible = !!fall
    if (fall) this.rock.position.set(x + fall.x, y + fall.y)
    this.tail.forEach((s, k) => {
      const i = TAIL - k // první se kreslí nejvzdálenější
      s.visible = !!fall && !this.still
      if (!fall) return
      s.position.set(x + fall.x - i * 15, y + fall.y - i * 31)
      s.setSize(78 - i * 3.6)
      s.alpha = 0.95 - i * 0.055
    })
    this.glow!.visible = !!fall || (age !== null && age < 0.25)
    this.glow!.position.set(x + (fall?.x ?? 0), y + (fall?.y ?? 0))
    this.glow!.setSize(fall ? 150 : 520, fall ? 150 : 260)
    this.glow!.alpha = fall ? 0.8 : 1 - (age ?? 0) * 4
    this.dust.forEach((s, i) => this.drawDust(s, i, x, y, age))
  }

  /** Prach se od místa dopadu rozlétne do kruhu a rozplyne. */
  private drawDust(s: Sprite, i: number, x: number, y: number, age: number | null): void {
    s.visible = age !== null && !this.still
    if (age === null) return
    const turn = ((i + hash(i, 1, 90)) / CLOUDS) * Math.PI * 2
    const far = (1 - (1 - age) ** 3) * (90 + 70 * hash(i, 2, 90))
    s.position.set(x + Math.cos(turn) * far, y + (Math.sin(turn) * far) / 2 - age * 34)
    s.scale.set(this.art.get(`smoke_${i % 4}`).scale * (1.4 + age * 2.2))
    s.alpha = 0.85 * (1 - age)
    s.tint = i % 3 ? 0xb89a72 : 0x8a7358
  }

  /** Vrak je vidět, jen když hráč to místo zná, a v mlze je ztlumený. */
  private drawWrecks(events: readonly SeenEvent[], { map, tick }: GameState): void {
    const lost = new Set(this.wrecks.keys())
    for (const e of events) {
      if (e.kind !== 'wreck' || !e.at) continue
      lost.delete(e.id)
      let s = this.wrecks.get(e.id)
      if (!s) {
        const at = hullAt(map, e.at)
        const w = tileToWorld(at.x, at.y)
        s = this.objects.addChild(makeSprite(this.art, 'wreck', w.x, w.y))
        s.zIndex = depth(at.x, at.y) * 100
        this.wrecks.set(e.id, s)
      }
      showSprite(this.art, s, 'wreck')
      this.shade(s, e.at, wreckShade(e, tick))
    }
    for (const id of lost) {
      this.wrecks.get(id)!.destroy()
      this.wrecks.delete(id)
    }
  }

  /** Co je v mlze, je ztlumené, a neznámé místo není vidět vůbec. */
  private shade(s: Sprite, at: Vec, alpha = 1): void {
    s.alpha = alpha * (this.fog.on ? this.fog.known(at.x, at.y) : 1)
    s.tint = this.fog.on ? tintOf(this.fog.light(at.x, at.y)) : 0xffffff
  }

  /** Oheň hoří, dokud u něj žoldák čeká. */
  private drawCamps(events: readonly SeenEvent[], tick: number): void {
    const out = new Set(this.camps.keys())
    for (const e of events) {
      if (e.kind !== 'mercenary' || !e.at) continue
      out.delete(e.id)
      let c = this.camps.get(e.id)
      if (!c) {
        const at = campAt(e.at)
        const { x, y } = tileToWorld(at.x, at.y)
        c = { fire: this.objects.addChild(makeSprite(this.art, 'campfire', x, y)), blaze: this.objects.addChild(makeSprite(this.art, 'flame_0', x, y)) }
        c.fire.zIndex = depth(at.x, at.y) * 100
        c.blaze.zIndex = c.fire.zIndex + 0.01
        this.camps.set(e.id, c)
      }
      const { sprite, scale } = flame(this.still ? 0 : tick / SIM_HZ, e.id, BLAZE)
      showSprite(this.art, c.fire, 'campfire')
      showSprite(this.art, c.blaze, sprite)
      c.blaze.scale.set(this.art.get(sprite).scale * scale)
      this.shade(c.fire, e.at)
      this.shade(c.blaze, e.at)
    }
    for (const id of out) {
      const { fire, blaze } = this.camps.get(id)!
      fire.destroy()
      blaze.destroy()
      this.camps.delete(id)
    }
  }

  destroy(): void {
    this.sky.destroy({ children: true })
    this.spot?.destroy(true)
  }
}
