import { SIM_HZ, TILE_W } from '@shared/constants'
import { TORNADO } from '@shared/data/nature'
import { funnelAt } from '@shared/sim/nature/tornado'
import { GameState, Vec, footprintDist, isUnit } from '@shared/sim/state'
import { GameMap, TerrainKind, tileAt } from '@shared/types'
import { Container, Graphics, GraphicsContext, Sprite, Texture } from 'pixi.js'
import { FogLevels } from '../render/fogLevels'
import { Funnel, TALL, axisAt, radiusAt } from '../render/funnel'
import { depth, tileToWorld } from '../render/iso'
import { calm } from '../render/life'
import { Motion } from '../render/motion'
import { hash } from '../render/scatter'
import { Scene } from '../render/scene'
import { Strip, TRAIL, Twister, formed, isTwister, scars, strips } from '../render/tornado'
import { skyEvents } from '../render/weather'
import { Countdown, CountdownShapes, INK, WARN, placeCountdown } from './countdown'
import { softSpot } from './nature'

type Color = readonly [number, number, number]
const EARTH: Color = [0.56, 0.47, 0.37]
const DUST: Record<TerrainKind, Color> = {
  grass: EARTH,
  grass_dark: EARTH,
  dirt: [0.63, 0.49, 0.35],
  sand: [0.82, 0.69, 0.47],
  water: [0.74, 0.85, 0.92],
  shallow: [0.74, 0.85, 0.92],
}
const SNOW: Color = [0.86, 0.9, 0.95]
const WET: ReadonlySet<TerrainKind | undefined> = new Set<TerrainKind | undefined>(['water', 'shallow'])
const SOAK = 2 // jak rychle trychtýř změní barvu podle země, víc = rychleji

const REACH = TORNADO.reach * TILE_W * Math.SQRT1_2 // vodorovný poloměr odpočtu v px
const CLOSE = 3 // dlaždic před trychtýřem
const DEBRIS = 22 // prken a větví ve víru
const CHIPS = 12 // třísek z jedné zasažené budovy
const CHIP_TIME = 1.1 // s

/** Všechno k jednomu tornádu. */
interface Whirl extends Countdown {
  ev: Twister
  foot: Motion // v dlaždicích
  body: Container
  funnel: Funnel
  debris: Graphics[]
  shadow: Sprite
  dust: [number, number, number]
  band: { strip: Strip; low: Graphics; high: Graphics }[]
  scars: Sprite[]
  struck: Set<number>
}

/** Tornádo: ohlášená dráha, trychtýř, co s sebou nese, a stopa za ním. Bez tornáda nevzniká nic. */
export class TornadoLayer {
  private whirls = new Map<number, Whirl>()
  private chips: { g: Graphics; x: number; y: number; dx: number; dy: number; age: number }[] = []
  private spot: Texture | null = null
  private rings: CountdownShapes | null = null
  private shapes: GraphicsContext[] = []
  private zoom = 0
  private time = 0
  private still = calm()

  constructor(
    private scene: Scene,
    private map: GameMap,
    private fog: FogLevels,
  ) {}

  update(state: GameState, dt: number): void {
    const { tick } = state
    if (!this.whirls.size && !state.seenEvents.length) return
    this.time += dt
    const lost = new Set(this.whirls.keys())
    for (const e of skyEvents(state)) {
      if (!isTwister(e)) continue
      lost.delete(e.id)
      let w = this.whirls.get(e.id)
      if (!w) this.whirls.set(e.id, (w = this.raise(e, tick)))
      w.ev = e
    }
    for (const id of lost) {
      const { ev } = this.whirls.get(id)!
      // po konci ještě chvíli mizí stopa, kdo o něm přestal vědět dřív, tomu zmizí hned
      if (state.over || tick < ev.until || tick > ev.until + TRAIL * SIM_HZ) this.drop(id)
    }
    const { x: zoom } = this.scene.world.scale
    for (const w of this.whirls.values()) this.draw(w, state, dt, zoom)
    this.zoom = zoom
    this.drawChips(dt)
  }

  private draw(w: Whirl, state: GameState, dt: number, zoom: number): void {
    const { tick } = state
    const { ev } = w
    const power = formed(ev, tick)
    const at = funnelAt(ev, tick)
    w.foot.to(at.x, at.y)
    const foot = w.foot.advance(dt)
    this.drawBand(w, tick, zoom)
    this.drawScars(w, tick)
    w.body.visible = w.shadow.visible = power > 0
    if (!power) return
    const { x, y } = tileToWorld(foot.x, foot.y)
    w.body.position.set(x, y)
    w.body.zIndex = depth(foot.x, foot.y) * 100 + 160 // přední okraj víru je blíž než dům, kterým prochází
    w.shadow.position.set(x + 26, y + 6)
    w.shadow.alpha = 0.5 * power
    const want = this.dustAt(foot)
    const k = 1 - Math.exp(-dt * SOAK)
    for (let i = 0; i < 3; i++) w.dust[i] += (want[i] - w.dust[i]) * k
    const time = this.still ? 0 : this.time
    w.funnel.update(power, w.dust, time)
    this.drawDebris(w, power, time)
    if (tick >= ev.on) this.strikeHomes(w, state, at)
  }

  /** Jaká je pod ním země. Kde hráč nebyl, tam to neví a nic to neprozradí. */
  private landAt({ x, y }: Vec): TerrainKind | undefined {
    return this.fog.on && this.fog.known(x, y) < 0.5 ? undefined : tileAt(this.map, Math.round(x), Math.round(y))?.terrain
  }

  /** Z čeho je prach. */
  private dustAt(at: Vec): Color {
    const land = this.landAt(at)
    if (!land) return EARTH
    return this.map.biome === 'snow' && !WET.has(land) ? SNOW : DUST[land]
  }

  // ---------- dráha ----------

  /** Pruh, kudy půjde. Co už prošlo, zmizí. Nad stromy a domy jsou jen okraje a šipky. */
  private drawBand(w: Whirl, tick: number, zoom: number): void {
    const { ev, band } = w
    const left = Math.max(0, ev.on - tick) / (ev.on - ev.start)
    this.rings!.fit(zoom)
    for (const g of [w.ring, w.timer, w.rim, w.hand]) g.visible = left > 0
    placeCountdown(w, w.ring.x, w.ring.y, left)
    if (zoom !== this.zoom || !band[0]?.low.visible) for (const p of band) paintStrip(p, zoom)
    const far = tick > ev.on ? ((Math.min(tick, ev.until) - ev.on) / SIM_HZ) * TORNADO.speed : 0
    for (const { strip, low, high } of band) {
      low.visible = strip.far > far && tick < ev.until
      high.visible = low.visible && (left > 0 || strip.far > far + CLOSE) // přes trychtýř šipky nejdou
      // po dráze běží světlo tím směrem, kterým tornádo půjde
      const wave = this.still ? 0.5 : 0.5 + 0.5 * Math.cos(strip.far * 0.45 - this.time * 5)
      high.alpha = 0.35 + 0.45 * wave
    }
  }

  private drawScars(w: Whirl, tick: number): void {
    const spots = scars(w.ev, tick)
    while (w.scars.length < spots.length) w.scars.push(this.scene.decals.addChildAt(this.soft(0x2a1a0e), 0))
    w.scars.forEach((s, n) => {
      const spot = spots[n]
      s.visible = !!spot
      if (!spot) return
      const { i, at, left } = spot
      const { x, y } = tileToWorld(at.x, at.y)
      const wet = WET.has(this.landAt(at))
      s.position.set(x + (hash(i, 1, 95) - 0.5) * 34, y + (hash(i, 2, 95) - 0.5) * 17)
      s.setSize(150 + 60 * hash(i, 3, 95), 66 + 26 * hash(i, 4, 95))
      s.tint = wet ? 0xe8f6fb : 0x2a1a0e
      s.alpha = (wet ? 0.5 * left * left : 0.62 * Math.min(1, left * 1.6))
    })
  }

  // ---------- co létá ----------

  private drawDebris(w: Whirl, power: number, time: number): void {
    w.debris.forEach((g, i) => {
      g.visible = !this.still && power > 0.6
      if (!g.visible) return
      const life = (time * (0.16 + 0.12 * hash(i, 1, 96)) + hash(i, 2, 96)) % 1 // stoupá a nahoře zmizí
      const h = 0.02 + life * 0.62
      const turn = time * (7 - 3.5 * life) + hash(i, 3, 96) * Math.PI * 2
      const r = radiusAt(h) * (1.1 + 0.5 * hash(i, 4, 96)) + 14
      g.position.set(axisAt(h, time) + Math.cos(turn) * r, -h * TALL + Math.sin(turn) * r * 0.42)
      g.rotation = time * (4 + 6 * hash(i, 5, 96))
      g.zIndex = Math.sin(turn) > 0 ? 1 : -1
      g.alpha = Math.min(1, life * 8, (1 - life) * 4)
    })
  }

  /** Ze zasažené budovy odletí třísky. */
  private strikeHomes(w: Whirl, { entities }: GameState, at: Vec): void {
    for (const e of entities) {
      if (isUnit(e.kind) || w.struck.has(e.id) || footprintDist(e, at.x, at.y) > TORNADO.reach) continue
      w.struck.add(e.id)
      if (this.still) continue
      const { x, y } = tileToWorld(e.x, e.y)
      for (let i = 0; i < CHIPS; i++) {
        const turn = hash(i, e.id, 97) * Math.PI * 2
        const speed = 90 + 170 * hash(i, e.id, 98)
        const g = this.scene.overlay.addChildAt(new Graphics(this.shapes[i % this.shapes.length]), 0)
        this.chips.push({ g, x, y: y - 30, dx: Math.cos(turn) * speed, dy: Math.sin(turn) * speed * 0.5 - 190, age: 0 })
      }
    }
  }

  private drawChips(dt: number): void {
    if (!this.chips.length) return
    this.chips = this.chips.filter((c) => {
      c.age += dt
      if (c.age >= CHIP_TIME) {
        c.g.destroy()
        return false
      }
      c.g.position.set(c.x + c.dx * c.age, c.y + c.dy * c.age + 260 * c.age * c.age)
      c.g.rotation = c.age * 11 + c.dx
      c.g.alpha = Math.min(1, (CHIP_TIME - c.age) * 3)
      return true
    })
  }

  // ---------- vznik a zánik ----------

  private soft(tint: number): Sprite {
    const s = new Sprite((this.spot ??= softSpot()))
    s.anchor.set(0.5)
    s.tint = tint
    return s
  }

  private raise(ev: Twister, tick: number): Whirl {
    const { decals, objects, overlay } = this.scene
    this.rings ??= new CountdownShapes(REACH)
    if (!this.shapes.length) this.shapes = debrisShapes()
    const body = objects.addChild(new Container())
    body.sortableChildren = true
    const funnel = new Funnel()
    body.addChild(funnel.mesh)
    const debris = Array.from({ length: DEBRIS }, (_, i) => body.addChild(new Graphics(this.shapes[i % this.shapes.length])))
    const band = strips(ev).map((strip) => ({ strip, low: decals.addChild(new Graphics()), high: overlay.addChildAt(new Graphics(), 0) }))
    const shadow = decals.addChild(this.soft(0x000000))
    shadow.setSize(330, 150)
    const ring = this.rings.make()
    decals.addChild(ring.ring, ring.timer)
    overlay.addChildAt(ring.rim, 0)
    overlay.addChildAt(ring.hand, 1)
    const start = tileToWorld(ev.path[0].x, ev.path[0].y)
    placeCountdown(ring, start.x, start.y, 1)
    for (const p of band) paintStrip(p, this.scene.world.scale.x)
    const at = funnelAt(ev, tick)
    const [r, g, b] = this.dustAt(at)
    return { ev, foot: new Motion(at.x, at.y), body, funnel, debris, shadow, dust: [r, g, b], band, scars: [], struck: new Set(), ...ring }
  }

  private drop(id: number): void {
    const w = this.whirls.get(id)!
    this.whirls.delete(id)
    w.funnel.destroy()
    w.body.destroy({ children: true })
    for (const s of [w.shadow, w.ring, w.timer, w.rim, w.hand, ...w.scars, ...w.band.flatMap((p) => [p.low, p.high])]) s.destroy()
  }

  destroy(): void {
    for (const id of [...this.whirls.keys()]) this.drop(id)
    for (const c of this.chips) c.g.destroy()
    this.rings?.destroy()
    for (const s of this.shapes) s.destroy()
    this.spot?.destroy(true)
  }
}

/** Prkna, větve a listí. */
const debrisShapes = (): GraphicsContext[] => [
  new GraphicsContext().rect(-13, -3, 26, 6).fill(0x7a5632).stroke({ width: 1.5, color: INK }),
  new GraphicsContext().rect(-8, -2.5, 16, 5).fill(0x9a7444).stroke({ width: 1.5, color: INK }),
  new GraphicsContext().poly([-11, 0, -2, -3, 10, -7, 3, 0, 9, 6, -2, 3]).fill(0x4f6b2c),
  new GraphicsContext().poly([-5, -4, 5, -2, 3, 5, -4, 3]).fill(0x54453a),
]

/** Jeden kousek pruhu. Čáry jsou na obrazovce stejně silné při každém přiblížení. */
function paintStrip({ strip, low, high }: Whirl['band'][number], zoom: number): void {
  const at = ({ x, y }: Vec): [number, number] => {
    const w = tileToWorld(x, y)
    return [w.x, w.y]
  }
  const w = Math.max(2.5, 3 / zoom)
  const { left, right, mid, way } = strip
  low.clear().poly([...at(left[0]), ...at(left[1]), ...at(right[1]), ...at(right[0])]).fill({ color: WARN, alpha: 0.17 })
  high.clear()
  const tip = (f: number, s: number): [number, number] => at({ x: mid.x + way.x * f - way.y * s, y: mid.y + way.y * f + way.x * s })
  for (const [width, color, alpha] of [[w * 2.4, INK, 0.75], [w, WARN, 1]] as const) {
    for (const [a, b] of [left, right]) low.moveTo(...at(a)).lineTo(...at(b)).stroke({ width, color, alpha })
    for (const [a, b] of [left, right]) high.moveTo(...at(a)).lineTo(...at(b)).stroke({ width: width * 0.7, color, alpha: alpha * 0.8 })
    high.poly([...tip(-0.45, 0.6), ...tip(0.45, 0), ...tip(-0.45, -0.6)], false).stroke({ width: width * 1.5, color, alpha, join: 'round', cap: 'round' })
  }
}
