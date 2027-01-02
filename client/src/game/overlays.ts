import { Graphics } from 'pixi.js'
import { SIM_HZ } from '@shared/constants'
import { SWORD } from '@shared/data/nature'
import { hostile } from '@shared/sim/diplomacy'
import type { SeenSite } from '@shared/sim/legends/sites'
import { canSee } from '@shared/sim/sight'
import { Axis, Entity, GameState, isUnit, reachOf } from '@shared/sim/state'
import { isSpared } from '@shared/sim/wild'
import { OrderKind } from '../input/orders'
import { Point } from '../input/picking'
import { routes } from '../input/route'
import { Rect } from '../render/fauna'
import { tileToWorld } from '../render/iso'
import { OrderMarks } from '../render/orderMarks'
import { Scene } from '../render/scene'
import { Sprites } from '../render/sprites'
import { healthColor, WILD_COLOR } from '../palette'
import { settings, showsHealth } from '../settings'
import { EntityLayer } from './entities'
import { siteRing } from './sites'

const MARK_COLOR: Record<OrderKind, number> = {
  move: 0x4cff5a,
  gather: 0xffd24a,
  attack: 0xff4433,
  attackMove: 0xff9a2e,
  patrol: 0x8fe0c0,
  guard: 0x8fe0c0,
  assist: 0x7fd0ff,
  rally: 0x7fd0ff,
  none: 0xffffff,
}

const GUIDE = 0x6ff0ff // jinou barvu nic na mapě nemá
const GLOW = 0xffe48a // Excalibur
const GRACE = 0xffb92e // požehnání, sytější, ať je vidět i na písku
const NEUTRAL = 0xffd24a // příroda, stejná jako značka těžby

/** Obrys půdorysu budovy. */
export function footprint(g: Graphics, gx: number, gy: number, radius: number, axis?: Axis | null): Graphics {
  const [rx, ry] = reachOf({ radius, axis }).map((r) => r + 0.5)
  const corners = [tileToWorld(gx - rx, gy - ry), tileToWorld(gx + rx, gy - ry), tileToWorld(gx + rx, gy + ry), tileToWorld(gx - rx, gy + ry)]
  return g.poly(corners.flatMap(({ x, y }) => [x, y]))
}

/** Značky přes mapu: výběr, zdraví, rozkazy, výběrový rámeček. */
export class Overlays {
  readonly ground = new Graphics()
  readonly marks = new OrderMarks()
  private flags = new Graphics()
  private hp = new Graphics()
  private orders = new Graphics()
  private box = new Graphics()

  constructor(
    scene: Scene,
    private art: Sprites,
    private entities: EntityLayer,
    private me: number,
    private color: string,
  ) {
    scene.decals.addChild(this.ground)
    scene.overlay.addChild(this.orders, this.flags, this.hp)
    scene.ui.addChild(this.box)
  }

  drawSelection(selected: Entity[]): void {
    this.ground.clear()
    this.flags.clear()
    for (const e of selected) {
      if (e.rally) this.drawRally(e, e.rally)
      this.ring(e, 0xffffff)
    }
  }

  /** Zlatý kosočtverec nad mnichem s relikvií. V rukou mu ji zezadu není vidět. */
  drawCarriers(state: GameState): void {
    for (const e of state.entities) {
      const s = e.relics && isUnit(e.kind) ? this.entities.spriteOf(e.id) : undefined
      if (!s) continue
      const y = s.y - 92
      this.flags.poly([s.x, y - 9, s.x + 8, y, s.x, y + 9, s.x - 8, y]).fill(0xffd84a).stroke({ width: 2, color: 0x1d1209 })
    }
  }

  /** Hrdina s Excaliburem jemně září a má nad hlavou meč. Nad kamenem je vidět, jak dlouho se o meč ještě bude tahat. */
  drawSword(state: GameState, time: number): void {
    for (const e of state.entities) {
      const s = e.hero ? this.entities.spriteOf(e.id) : undefined
      if (!s) continue
      const beat = 1 + 0.06 * Math.sin(time * 2.5)
      for (const r of [54, 44, 34, 24]) this.ground.ellipse(s.x, s.y, r * beat, (r / 2) * beat).fill({ color: GLOW, alpha: 0.24 })
      for (const r of [34, 27, 20]) this.flags.ellipse(s.x, s.y - 38, r * beat, r * 1.5 * beat).fill({ color: GLOW, alpha: 0.09 })
      // malý meč nad hlavou, ať je v chumlu poznat i zdálky
      const y = s.y - 96
      this.flags.poly([s.x, y - 22, s.x + 3, y - 18, s.x + 3, y, s.x + 9, y, s.x + 9, y + 4, s.x + 2, y + 4, s.x + 2, y + 11, s.x - 2, y + 11, s.x - 2, y + 4, s.x - 9, y + 4, s.x - 9, y, s.x - 3, y, s.x - 3, y - 18])
      this.flags.fill(GLOW).stroke({ width: 2, color: 0x1d1209, join: 'round' })
    }
    for (const { x, y, busy = 0 } of state.seenSites) {
      if (busy <= state.tick) continue
      const w = tileToWorld(x, y)
      const [left, top, width] = [w.x - 32, w.y - 128, 64]
      this.flags.rect(left - 1, top - 1, width + 2, 8).fill({ color: 0x000000, alpha: 0.6 })
      this.flags.rect(left, top, width * (1 - (busy - state.tick) / (SWORD.takes * SIM_HZ)), 6).fill(GLOW)
    }
  }

  /** Bůh někomu žehná: obětiště jemně září a stoupají od něj jiskry. Komu, to na něm vidět není. */
  drawBlessing(state: GameState, time: number): void {
    for (const { x, y, radius, bless = 0 } of state.seenSites) {
      if (bless <= state.tick) continue
      const { x: cx, y: cy } = tileToWorld(x, y)
      const { rx, ry } = siteRing(radius)
      const beat = 1 + 0.04 * Math.sin(time * 2)
      for (const k of [1.6, 1.45, 1.3, 1.15, 1]) this.ground.ellipse(cx, cy, rx * k * beat, ry * k * beat).fill({ color: GRACE, alpha: 0.17 })
      for (let i = 0; i < 12; i++) {
        const t = (time * 0.22 + i / 12) % 1
        const a = i * 2.4 + time * 0.3
        const [sx, sy, fade] = [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry - t * 170, Math.sin(t * Math.PI)]
        this.flags.circle(sx, sy, 9).fill({ color: GRACE, alpha: 0.35 * fade })
        this.flags.circle(sx, sy, 4).fill({ color: GLOW, alpha: fade })
      }
    }
  }

  /** Zkřížené meče nad nájezdníkem, ať je z dálky vidět, že nepatří žádnému hráči. */
  drawRaiders(state: GameState): void {
    for (const e of state.entities) {
      const s = e.raider ? this.entities.spriteOf(e.id) : undefined
      if (!s) continue
      const y = s.y - this.art.get(this.entities.baseOf(e)).top - 26 // nad pruhem zdraví
      this.flags.circle(s.x, y, 15).fill(WILD_COLOR).stroke({ width: 2, color: 0x1d1209 })
      for (const side of [-1, 1]) {
        const at = (dx: number, dy: number): [number, number] => [s.x + dx * side, y + dy]
        this.flags.moveTo(...at(-8, 8)).lineTo(...at(8, -9)).moveTo(...at(-8, 2)).lineTo(...at(-2, 8)) // čepel a záštita
      }
      this.flags.stroke({ width: 2.5, color: 0xf6e3b8 })
    }
  }

  drawLocks(state: GameState): void {
    for (const e of state.entities) {
      const s = e.locked ? this.entities.spriteOf(e.id) : undefined
      if (!s) continue
      const y = s.y - 40
      for (const [width, color] of [[7, 0x1d1209], [3.5, 0xc3cad2]]) this.flags.moveTo(s.x - 7, y).lineTo(s.x - 7, y - 6).arc(s.x, y - 6, 7, Math.PI, 0).lineTo(s.x + 7, y).stroke({ width, color })
      this.flags.roundRect(s.x - 12, y - 2, 24, 18, 3).fill(0xe2b13c).stroke({ width: 2, color: 0x1d1209 })
      this.flags.moveTo(s.x, y + 5).lineTo(s.x, y + 10).stroke({ width: 4, color: 0x1d1209, cap: 'round' })
    }
  }

  /** Kruh nebo obrys kolem toho, co si hráč jen prohlíží: barva řekne, čí to je. */
  drawViewed(state: GameState, e: Entity | null, tile: Point | null): void {
    const color = !e || e.owner < 0 ? NEUTRAL : healthColor(hostile(state, this.me, e.owner) ? 'foe' : 'ally')
    if (e) this.ring(e, color)
    if (!tile) return
    footprint(this.ground, tile.x, tile.y, 0).stroke({ width: 2, color: MARK_COLOR.move, alpha: 0.95 })
  }

  /** Obrys legendárního místa, které si hráč prohlíží. */
  drawSite({ x, y, radius }: SeenSite): void {
    const at = tileToWorld(x, y)
    const { rx, ry } = siteRing(radius)
    this.ground.ellipse(at.x, at.y, rx, ry).stroke({ width: 2, color: NEUTRAL, alpha: 0.95 })
  }

  private ring(e: Entity, color: number): void {
    if (!isUnit(e.kind)) {
      footprint(this.ground, e.x, e.y, e.radius, e.axis).stroke({ width: 2, color, alpha: 0.95 })
      return
    }
    const at = this.entities.spriteOf(e.id) ?? tileToWorld(e.x, e.y)
    const { x0, x1 } = this.art.mask(this.entities.baseOf(e)).bounds
    const rx = Math.max(19, (x1 - x0) * 0.42) // vůz a loď mají větší kruh než člověk
    this.ground.ellipse(at.x, at.y, rx, rx / 2).stroke({ width: 2, color, alpha: 0.95 })
  }

  /** Praporek na shromaždišti a čára k němu od budovy. */
  private drawRally(from: Entity, rally: Point): void {
    this.drawLine(from, rally)
    this.drawFlag(rally)
  }

  /** Kam vybrané jednotky jdou a co mají ve frontě. */
  drawRoutes(state: GameState, selected: Entity[]): void {
    const { flags, lines } = routes(state, selected)
    for (const [a, b] of lines) this.drawLine(a, b)
    for (const p of flags) this.drawFlag(p)
  }

  /** Sem ukazuje průvodce: pulzující kruh a šipka nad ním. Co není vidět, k tomu míří šipka z kraje. */
  drawPointer(to: Entity | Point, time: number, view: Rect): void {
    const e = 'id' in to ? to : null
    const at = (e && this.entities.spriteOf(e.id)) ?? tileToWorld(to.x, to.y)
    const [w, h] = [view.x1 - view.x0, view.y1 - view.y0]
    const [cx, cy] = [view.x0 + w / 2, view.y0 + h * 0.42] // dole je panel
    const [dx, dy] = [(at.x - cx) / (w * 0.4), (at.y - cy) / (h * 0.3)]
    const bounce = Math.sin(time * 5)
    const tip = at.y - (e ? this.art.get(this.entities.baseOf(e)).top : 90) - 24
    // celá šipka se musí vejít pod horní lištu a nad panel
    if (Math.abs(at.x - cx) > w * 0.47 || tip - 60 < view.y0 + h * 0.06 || at.y > view.y0 + h * 0.75) {
      const push = Math.min(1, 1 / Math.hypot(dx, dy)) * (1 + bounce * 0.03)
      this.drawArrow({ x: cx + dx * w * 0.4 * push, y: cy + dy * h * 0.3 * push }, Math.atan2(at.y - cy, at.x - cx), 1.6)
      return
    }
    const rx = (e && !isUnit(e.kind) ? 70 + e.radius * 110 : 40) + bounce * 5
    this.flags.ellipse(at.x, at.y, rx, rx / 2).stroke({ width: 7, color: 0x1d1209, alpha: 0.5 })
    this.flags.ellipse(at.x, at.y, rx, rx / 2).stroke({ width: 4, color: GUIDE })
    this.drawArrow({ x: at.x, y: tip + bounce * 8 }, Math.PI / 2, 1)
  }

  /** Šipka špičkou v bodě, úhel říká, kam míří. */
  private drawArrow(tip: Point, angle: number, size: number): void {
    const [c, s] = [Math.cos(angle) * size, Math.sin(angle) * size]
    const shape = [0, 0, -26, -22, -26, -9, -52, -9, -52, 9, -26, 9, -26, 22]
    const points = shape.map((_, i) => (i % 2 ? tip.y + shape[i - 1] * s + shape[i] * c : tip.x + shape[i] * c - shape[i + 1] * s))
    this.flags.poly(points).fill(GUIDE).stroke({ width: 3, color: 0x1d1209, join: 'round' })
  }

  private drawLine(from: Point, to: Point): void {
    const a = tileToWorld(from.x, from.y)
    const b = tileToWorld(to.x, to.y)
    this.ground.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 2, color: 0xffffff, alpha: 0.45 })
  }

  private drawFlag(at: Point): void {
    const { x, y } = tileToWorld(at.x, at.y)
    this.ground.ellipse(x, y, 14, 7).stroke({ width: 2, color: 0xffffff, alpha: 0.8 })
    this.flags.moveTo(x, y).lineTo(x, y - 52).stroke({ width: 5, color: 0x1d1209 })
    this.flags.moveTo(x, y).lineTo(x, y - 52).stroke({ width: 2.5, color: 0xd9c08a })
    this.flags.poly([x + 1, y - 52, x + 30, y - 43, x + 1, y - 33]).fill(this.color).stroke({ width: 1.5, color: 0x1d1209 })
  }

  drawHealth(state: GameState, selected: ReadonlySet<number>, viewed: Entity | null): void {
    this.hp.clear()
    const { healthBars } = settings.get()
    for (const e of state.entities) {
      if (e.hp <= 0 || isSpared(state, e) || !showsHealth(healthBars, e.hp < e.maxHp, e === viewed || selected.has(e.id)) || !canSee(state, this.me, e)) continue // nulu má zabité zvíře, pocestným se ublížit nedá
      const w = this.entities.spriteOf(e.id) ?? tileToWorld(e.x, e.y)
      const huge = e.kind === 'giant'
      const [bw, bh] = [huge ? 96 : isUnit(e.kind) ? 30 : 60 + e.radius * 60, huge ? 7 : 4]
      const oy = this.art.get(this.entities.baseOf(e)).top + 8
      const frac = Math.max(0, e.hp / e.maxHp)
      const x = w.x - bw / 2
      const y = w.y - oy
      this.hp.rect(x - 1, y - 1, bw + 2, bh + 2).fill({ color: 0x000000, alpha: 0.6 })
      this.hp.rect(x, y, bw * frac, bh).fill(healthColor(e.owner === this.me ? 'mine' : hostile(state, this.me, e.owner) ? 'foe' : 'ally'))
    }
  }

  drawOrders(dt: number): void {
    this.marks.tick(dt)
    this.orders.clear()
    for (const m of this.marks.visible()) {
      if (m.area) footprint(this.ground, m.area.gx, m.area.gy, m.area.radius, m.area.axis).stroke({ width: 3, color: MARK_COLOR.move, alpha: m.alpha })
      else this.orders.ellipse(m.x, m.y, m.rx, m.rx / 2).stroke({ width: 3, color: MARK_COLOR[m.kind], alpha: m.alpha })
    }
  }

  /** Výběrový rámeček v pixelech obrazovky, null ho schová. */
  drawBox(rect: { a: Point; b: Point } | null): void {
    this.box.clear()
    if (!rect) return
    const { a, b } = rect
    this.box
      .rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(a.x - b.x), Math.abs(a.y - b.y))
      .fill({ color: 0x4cff5a, alpha: 0.12 })
      .stroke({ width: 1.5, color: 0x4cff5a, alpha: 0.8 })
  }

  destroy(): void {
    for (const g of [this.ground, this.flags, this.hp, this.orders, this.box]) g.destroy()
  }
}
