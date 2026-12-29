import { TILE_W } from '@shared/constants'
import { STORM } from '@shared/data/nature'
import type { SeenEvent } from '@shared/sim/nature'
import type { FogLook } from '@shared/sim/nature/fog'
import type { GameState, Vec } from '@shared/sim/state'
import { GameMap, TerrainKind, tileAt } from '@shared/types'
import { Container, Graphics, GraphicsContext, Sprite, Texture } from 'pixi.js'
import { Rect } from '../render/fauna'
import { FogLayer } from '../render/fog'
import { Haze, HazeLook } from '../render/haze'
import { tileToWorld, worldToGrid } from '../render/iso'
import { calm } from '../render/life'
import { hash } from '../render/scatter'
import { Scene } from '../render/scene'
import { Sprites } from '../render/sprites'
import { meteorWarn } from '../render/gifts'
import { DROPS, Flash, WeatherLook, boltLight, boltLines, clear, justFell, nearness, raindrops, scorch, skyEvents, warnLeft, weatherOf } from '../render/weather'
import { settings } from '../settings'
import { showSprite } from './spriteKit'

const REACH = STORM.reach * TILE_W * Math.SQRT1_2 // vodorovný poloměr kruhu v px, svislý je poloviční
const SHADE = 0.34 // nejtmavší šero, jednotky musí být pořád vidět
const RAIN = { alpha: 0.55, slant: 0.16, length: 30, slow: 900, fast: 1400 } // rychlosti v px za sekundu
const SPLASHES = 36
const SPLASH_TIME = 0.4 // s
/** Mlha podle mapy. V dohledu řídká, ať jsou jednotky vidět. */
const HAZES: Record<FogLook, HazeLook> = {
  mist: { color: [0.87, 0.9, 0.91], far: 0.66, near: 0.24 },
  sand: { color: [0.84, 0.67, 0.43], far: 0.9, near: 0.42, sand: true },
  rain: { color: [0.5, 0.58, 0.66], far: 0.62, near: 0.24 },
}
const BOW = 0.27 // jednotky pod duhou musí být vidět
const FLASH = 0.4
const EASE = 3 // jak rychle počasí dojde za kamerou, víc = rychleji
const LEAST = 0.004 // slabší počasí už není vidět

const WET: ReadonlySet<TerrainKind | undefined> = new Set<TerrainKind | undefined>(['water', 'shallow']) // tam se nic nespálí
const WARN = 0xffd21f
const INK = 0x1d1209
const KEYS = Object.keys(clear()) as (keyof WeatherLook)[]

const wrap = (v: number, size: number): number => ((v % size) + size) % size

/** Obrázek nakreslený jednou do plátna. */
function painted(width: number, height: number, paint: (c: CanvasRenderingContext2D) => void): Texture {
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  paint(canvas.getContext('2d')!)
  return Texture.from(canvas)
}

/** Měkké kolečko, základ světel a stínů. */
export const softSpot = (): Texture =>
  painted(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.45, 'rgba(255,255,255,.6)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })

const rainbow = (): Texture =>
  painted(1024, 512, (c) => {
    const g = c.createRadialGradient(512, 512, 400, 512, 512, 508)
    const bands = ['rgba(150,90,220,0)', '#8a5ad8', '#4a7be8', '#3fc070', '#f2e04a', '#f29a3a', '#e8483a', 'rgba(232,72,58,0)']
    bands.forEach((color, i) => g.addColorStop(i / (bands.length - 1), color))
    c.fillStyle = g
    c.fillRect(0, 0, 1024, 512)
    // nohy oblouku se ztrácejí
    c.globalCompositeOperation = 'destination-in'
    const fade = c.createLinearGradient(0, 0, 0, 512)
    fade.addColorStop(0.2, '#000')
    fade.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = fade
    c.fillRect(0, 0, 1024, 512)
  })

/** Co patří k jednomu blesku. */
interface Strike {
  seed: number // který blesk je nakreslený
  scar: Sprite
  ring: Graphics
  timer: Graphics
  rim: Graphics // týž kruh přes budovy a stromy, které by ho zakryly
  hand: Graphics // a obrys odpočtu taky
  sign: Graphics
  glow: Sprite
  bolt: Graphics
}

/** Počasí a blesky. Kreslí jen to, co hráč ze serveru dostal, a bez událostí nedělá nic. */
export class NatureLayer {
  private low = new Container() // na zemi pod jednotkami
  private shade = new Sprite(Texture.WHITE) // šero přes mapu, ale ne přes pruhy zdraví
  private high = new Container() // nad jednotkami
  private sky = new Container() // přes obrazovku, pod výběrovým rámečkem
  private haze: Haze | null = null // vznikne s první mlhou
  private flash = new Sprite(Texture.WHITE)
  private bow: Sprite | null = null
  private spot: Texture | null = null
  private drops: Sprite[] = []
  private splashes: Sprite[] = []
  private strikes: Strike[] = []

  private ringShape = new GraphicsContext()
  private timerShape = new GraphicsContext()
  private handShape = new GraphicsContext()
  private signShape = new GraphicsContext().poly([5, -26, -11, 3, -1, 3, -6, 24, 12, -7, 2, -7, 10, -26]).fill(WARN).stroke({ width: 4, color: INK, join: 'round', alignment: 0 })
  private zoom = 0

  private look = clear()
  private want = clear()
  private eye = { x: 0, y: 0 }
  private flashes = new Flash()
  private time = 0
  private last = 0
  private tick = -1
  private still = calm()

  constructor(
    private scene: Scene,
    private art: Sprites,
    private map: GameMap,
    private fog: FogLayer,
    private mist: FogLook,
  ) {
    const { world, overlay, app, ui, decals } = scene
    this.shade.tint = 0x0c1630
    this.flash.tint = 0xeaf1ff
    decals.addChild(this.low)
    world.addChildAt(this.shade, world.getChildIndex(overlay))
    overlay.addChild(this.high)
    this.sky.addChild(this.flash)
    app.stage.addChildAt(this.sky, app.stage.getChildIndex(ui))
    this.show(false)
  }

  update(state: GameState, dt: number, view: Rect): void {
    const now = performance.now() / 1000
    const passed = Math.min(0.1, now - this.last)
    this.last = now
    this.time += dt
    const { tick } = state
    const events = skyEvents(state)
    const before = this.tick
    this.tick = tick
    if (!events.length && !this.sky.visible) return

    const { gx, gy } = worldToGrid((view.x0 + view.x1) / 2, (view.y0 + view.y1) / 2)
    this.eye.x = gx
    this.eye.y = gy
    weatherOf(events, tick, this.eye, this.want, this.mist)
    let most = 0
    for (const k of KEYS) {
      this.look[k] += (this.want[k] - this.look[k]) * (1 - Math.exp(-passed * EASE))
      if (this.look[k] < LEAST && !this.want[k]) this.look[k] = 0
      most = Math.max(most, this.look[k])
    }
    this.show(most > 0 || events.length > 0)
    this.drawStrikes(events, before, now)
    this.drawSky(view, now)
  }

  private show(on: boolean): void {
    this.low.visible = this.shade.visible = this.high.visible = this.sky.visible = on
  }

  // ---------- přes obrazovku ----------

  private drawSky(view: Rect, now: number): void {
    const { dark, rain, fog, sand, pour, rainbow: bow } = this.look
    const { width, height } = this.scene.app.screen
    this.shade.visible = dark > 0
    this.shade.alpha = dark * SHADE
    this.shade.position.set(view.x0, view.y0)
    this.shade.setSize(view.x1 - view.x0, view.y1 - view.y0)

    this.drawHaze(Math.max(fog, sand, pour))

    const lit = this.flashes.level(now)
    this.flash.visible = lit > 0
    this.flash.alpha = lit * FLASH
    this.flash.setSize(width, height)

    this.drawBow(bow, width, height)
    const drops = raindrops(rain, this.still, pour)
    this.drawRain(drops, width, height)
    this.drawSplashes(drops, view)
  }

  /** Pod šerem, ale nad jednotkami, pruhy zdraví nezakryje. */
  private drawHaze(power: number): void {
    if (power && !this.haze) {
      const { world } = this.scene
      this.haze = new Haze(this.fog, HAZES[this.mist])
      world.addChildAt(this.haze.mesh, world.getChildIndex(this.shade))
    }
    this.haze?.update(power, this.still ? 0 : this.time)
  }

  private drawBow(strength: number, width: number, height: number): void {
    if (strength && !this.bow) {
      this.bow = new Sprite(rainbow())
      this.bow.anchor.set(0.5, 0)
      this.sky.addChildAt(this.bow, 0)
    }
    if (!this.bow) return
    this.bow.visible = strength > 0
    this.bow.alpha = strength * BOW
    this.bow.position.set(width / 2, height * 0.1)
    this.bow.setSize(width * 0.94, height * 0.8)
  }

  /** Kapky jsou funkce času, jedou s mapou a co vyjede z obrazu, vrátí se na druhé straně. */
  private drawRain(n: number, width: number, height: number): void {
    while (this.drops.length < n) this.drops.push(this.sky.addChildAt(this.drop(this.drops.length), 0))
    const { x, y } = this.scene.world
    const [w, h] = [width + 80, height + 80]
    for (let i = 0; i < this.drops.length; i++) {
      const s = this.drops[i]
      s.visible = i < n
      if (!s.visible) continue
      const speed = RAIN.slow + hash(i, 3, 80) * (RAIN.fast - RAIN.slow)
      s.position.set(wrap(hash(i, 1, 80) * w - this.time * speed * RAIN.slant + x, w) - 40, wrap(hash(i, 2, 80) * h + this.time * speed + y, h) - 40)
    }
  }

  private drop(i: number): Sprite {
    const s = new Sprite(Texture.WHITE)
    const near = hash(i, 3, 80) // rychlejší kapky jsou blíž, tedy delší a jasnější
    s.setSize(1.6, RAIN.length * (0.6 + 0.6 * near))
    s.rotation = RAIN.slant
    s.tint = 0xc4d6ee
    s.alpha = RAIN.alpha * (0.5 + 0.5 * near)
    return s
  }

  /** Kroužky, kde kapky dopadly. */
  private drawSplashes(drops: number, view: Rect): void {
    const n = Math.round((drops / DROPS) * SPLASHES)
    while (this.splashes.length < n) this.splashes.push(this.low.addChild(new Sprite()))
    const [w, h] = [view.x1 - view.x0, view.y1 - view.y0]
    for (let i = 0; i < this.splashes.length; i++) {
      const s = this.splashes[i]
      s.visible = i < n
      if (!s.visible) continue
      const age = this.time / SPLASH_TIME + i / SPLASHES
      const turn = Math.floor(age)
      showSprite(this.art, s, `splash_${Math.floor((age - turn) * 4)}`)
      s.position.set(view.x0 + wrap(hash(i, turn, 81) * w - view.x0, w), view.y0 + wrap(hash(i, turn, 82) * h - view.y0, h))
      s.alpha = 0.55 * (1 - (age - turn))
    }
  }

  // ---------- blesky ----------

  private drawStrikes(events: readonly SeenEvent[], before: number, now: number): void {
    this.fitRings()
    let used = 0
    for (const e of events) {
      if (e.kind === 'meteor' && e.at) this.drawRing((this.strikes[used++] ??= this.strike()), e.at, meteorWarn(e, this.tick), false)
      if (e.kind !== 'storm' || !e.marks) continue
      for (const m of e.marks) {
        const s = (this.strikes[used++] ??= this.strike())
        this.drawStrike(s, e, m)
        if (justFell(m, before, this.tick)) this.flashes.strike(now, nearness(e, this.eye), settings.get().flashes)
      }
    }
    for (let i = used; i < this.strikes.length; i++) this.hide(this.strikes[i])
  }

  private drawStrike(s: Strike, { until, show }: SeenEvent, m: NonNullable<SeenEvent['marks']>[number]): void {
    const { tick } = this
    const { x, y } = tileToWorld(m.x, m.y)
    const left = warnLeft(m, tick)
    const light = boltLight(m, tick)
    this.drawRing(s, m, show ? 0 : left) // bouřka jen na pohled neublíží, před čím by kruh varoval
    s.scar.visible = tick >= m.at && !WET.has(tileAt(this.map, m.x, m.y)?.terrain)
    s.scar.position.set(x, y)
    s.scar.alpha = 0.7 * scorch(m, tick, until)
    s.glow.visible = s.bolt.visible = light > 0
    if (!light) return
    const seed = m.at * 7919 + m.x * 131 + m.y
    if (s.seed !== seed) this.drawBolt(s, seed)
    s.glow.position.set(x, y)
    s.bolt.position.set(x, y)
    s.glow.alpha = s.bolt.alpha = Math.min(1, light * 1.6)
  }

  /** Kruh s odpočtem na místě, kam něco dopadne. `left` 0 = zmizí. Výstrahu má jen to, co ublíží. */
  private drawRing(s: Strike, at: Vec, left: number, harms = true): void {
    if (!harms) this.hide(s) // na tomhle místě mohl být předtím blesk
    const { x, y } = tileToWorld(at.x, at.y)
    s.ring.visible = s.timer.visible = s.rim.visible = s.hand.visible = left > 0
    s.sign.visible = left > 0 && harms
    if (!left) return
    for (const g of [s.ring, s.timer, s.rim, s.hand]) g.position.set(x, y)
    s.rim.alpha = 0.55
    s.timer.scale.set(left)
    s.hand.scale.set(left)
    const size = Math.max(1, 0.85 / this.zoom)
    s.sign.scale.set(size)
    s.sign.position.set(x, y - 74 * size + (this.still ? 0 : Math.sin(this.time * 7) * 5))
  }

  private drawBolt(s: Strike, seed: number): void {
    s.seed = seed
    s.bolt.clear()
    for (const [width, color, alpha] of [[26, 0x7fa8ff, 0.18], [12, 0xa8c6ff, 0.4], [4.5, 0xffffff, 1]] as const) {
      boltLines(seed).forEach((line, i) => {
        s.bolt.poly(line, false).stroke({ width: i ? width * 0.55 : width, color, alpha, join: 'round', cap: 'round' })
      })
    }
  }

  private strike(): Strike {
    this.spot ??= softSpot()
    const spot = (width: number, tint: number): Sprite => {
      const s = new Sprite(this.spot!)
      s.anchor.set(0.5)
      s.setSize(width, width / 2)
      s.tint = tint
      return s
    }
    const s: Strike = {
      seed: NaN,
      scar: spot(REACH * 1.5, 0x140d08),
      ring: new Graphics(this.ringShape),
      timer: new Graphics(this.timerShape),
      rim: new Graphics(this.ringShape),
      hand: new Graphics(this.handShape),
      sign: new Graphics(this.signShape),
      glow: spot(REACH * 3, 0xd8e6ff),
      bolt: new Graphics(),
    }
    s.glow.blendMode = 'add'
    this.low.addChild(s.scar, s.ring, s.timer)
    this.high.addChild(s.rim, s.hand, s.sign, s.glow, s.bolt)
    return s
  }

  private hide(s: Strike): void {
    s.scar.visible = s.ring.visible = s.timer.visible = s.rim.visible = s.hand.visible = s.sign.visible = s.glow.visible = s.bolt.visible = false
  }

  /** Čáry kruhu jsou na obrazovce stejně silné při každém přiblížení. */
  private fitRings(): void {
    const zoom = this.scene.world.scale.x
    if (zoom === this.zoom) return
    this.zoom = zoom
    const w = Math.max(2.5, 3 / zoom)
    this.ringShape.clear().ellipse(0, 0, REACH, REACH / 2).fill({ color: WARN, alpha: 0.16 }).stroke({ width: w * 2.4, color: INK, alpha: 0.75 }).ellipse(0, 0, REACH, REACH / 2).stroke({ width: w, color: WARN })
    this.timerShape.clear().ellipse(0, 0, REACH, REACH / 2).fill({ color: 0xffffff, alpha: 0.22 }).stroke({ width: w, color: 0xffffff, alpha: 0.9 })
    this.handShape.clear().ellipse(0, 0, REACH, REACH / 2).stroke({ width: w * 2, color: INK, alpha: 0.5 }).ellipse(0, 0, REACH, REACH / 2).stroke({ width: w, color: 0xffffff, alpha: 0.9 })
  }

  destroy(): void {
    this.bow?.texture.destroy(true)
    this.haze?.destroy()
    for (const c of [this.low, this.shade, this.high, this.sky]) c.destroy({ children: true })
    for (const c of [this.ringShape, this.timerShape, this.handShape, this.signShape]) c.destroy()
    this.spot?.destroy(true)
  }
}
