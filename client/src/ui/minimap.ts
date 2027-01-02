import { EVERYWHERE, NATURE } from '@shared/data/nature'
import { Biome } from '@shared/match'
import type { SeenSite } from '@shared/sim/legends/sites'
import type { SeenEvent } from '@shared/sim/nature'
import { GameMap, TerrainKind } from '@shared/types'
import { Entity, Vec, footprintTiles, isUnit } from '@shared/sim/state'
import { SITE_COLOR } from '../palette'
import { FogLevels } from '../render/fogLevels'
import { el } from './dom'
import { areaOnMini, miniToTile, tileToMini, viewOnMini } from './minimapView'

const TERRAIN_COLOR: Record<TerrainKind, string> = {
  grass: '#5aa045',
  grass_dark: '#4e9038',
  dirt: '#9b7a4e',
  sand: '#d6bd76',
  water: '#3f7fc4',
  shallow: '#79b4c8',
}
/** Čím se krajina liší od zelené louky. */
const BIOME_COLOR: Record<Biome, Partial<Record<TerrainKind, string>>> = {
  temperate: {},
  autumn: { grass: '#a08a3c', grass_dark: '#8c7431' },
  mediterranean: { grass: '#a3a052', grass_dark: '#8d8c43' },
  jungle: { grass: '#3f8a3a', grass_dark: '#33762f' },
  snow: { grass: '#dfe7ec', grass_dark: '#cbd6de', dirt: '#a99a88', sand: '#cfcabb' },
}
const RESOURCE_COLOR = { wood: '#2f6b2a', gold: '#e0c020', stone: '#9aa0a6', food: '#c0392b' }
const FOG_ALPHA = 118 // ztlumení prozkoumaných míst, 0–255
const FISH_COLOR = '#a9d6e8'
const PING_TIME = 4 // s
type Shape = readonly (readonly [number, number])[]
const DIAMOND: Shape = [[0, -1], [1, 0], [0, 1], [-1, 0]] // relikvie
const TRIANGLE: Shape = [[0, -1], [1, 0.8], [-1, 0.8]] // legendární místo

export interface MinimapCallbacks {
  /** Levý klik nebo tažení. */
  jump(gx: number, gy: number): void
  /** Pravý klik, nebo levý, když příkaz čeká na cíl. */
  order(gx: number, gy: number, queue: boolean): void
  wantsTarget(): boolean
}

export class Minimap {
  readonly root = el('div', 'mini wood')
  private canvas = el('canvas')
  private ctx = this.canvas.getContext('2d')!
  private bg = el('canvas') // terén, jeden px na dlaždici
  private veil = el('canvas') // mlha, jeden px na dlaždici
  private rev = -1
  private pings: { x: number; y: number; age: number }[] = []
  private dragging = false

  constructor(
    private map: GameMap,
    private fog: FogLevels,
    private color: (e: Entity) => string,
    private cb: MinimapCallbacks,
  ) {
    this.bg.width = this.bg.height = this.veil.width = this.veil.height = map.size
    this.root.append(this.canvas)
    this.canvas.onpointerdown = (e) => this.press(e)
    this.canvas.onpointermove = (e) => {
      if (this.dragging) this.jumpTo(e)
    }
    this.canvas.onpointerup = this.canvas.onpointercancel = () => (this.dragging = false)
    this.drawTerrain()
  }

  private press(e: PointerEvent): void {
    const t = this.tileAt(e)
    if (e.button === 2 || (e.button === 0 && this.cb.wantsTarget())) return this.cb.order(t.gx, t.gy, e.shiftKey)
    if (e.button !== 0) return
    this.dragging = true
    this.canvas.setPointerCapture(e.pointerId)
    this.jumpTo(e)
  }

  private jumpTo(e: PointerEvent): void {
    const t = this.tileAt(e)
    this.cb.jump(t.gx, t.gy)
  }

  private tileAt(e: PointerEvent): { gx: number; gy: number } {
    const r = this.canvas.getBoundingClientRect()
    return miniToTile(e.clientX - r.left, e.clientY - r.top, this.map.size, r.width)
  }

  ping(x: number, y: number): void {
    this.pings.push({ x, y, age: 0 })
  }

  /** Vykreslí statický terén do cache (volá se jednou + po změnách terénu). */
  drawTerrain(): void {
    const { size, tiles } = this.map
    const c = this.bg.getContext('2d')!
    tiles.forEach((t, i) => {
      c.fillStyle = t.resource && t.terrain === 'water' ? FISH_COLOR : t.resource ? RESOURCE_COLOR[t.resource] : (BIOME_COLOR[this.map.biome][t.terrain] ?? TERRAIN_COLOR[t.terrain])
      c.fillRect(i % size, Math.floor(i / size), 1, 1)
    })
  }

  private drawVeil(): void {
    this.rev = this.fog.rev
    const { size, data } = this.fog
    const c = this.veil.getContext('2d')!
    const img = c.createImageData(size, size)
    for (let i = 0; i < size * size; i++) img.data[i * 4 + 3] = !data[i * 4 + 3] ? 255 : data[i * 4 + 2] ? 0 : FOG_ALPHA
    c.putImageData(img, 0, 0)
  }

  update(
    entities: Entity[],
    relics: readonly Vec[],
    sites: readonly SeenSite[],
    events: readonly SeenEvent[],
    world: { x: number; y: number; scale: number },
    screen: { width: number; height: number },
    dt: number,
  ): void {
    const { ctx, canvas } = this
    const { size } = this.map
    const width = canvas.clientWidth
    const dpr = window.devicePixelRatio || 1
    if (canvas.width !== Math.round(width * dpr)) {
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round((width / 2) * dpr)
    }
    // terén je čtverec, projekci mapy z něj udělá transformace
    const k = canvas.width / (2 * size)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.setTransform(k, k / 2, -k, k / 2, canvas.width / 2, 0)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(this.bg, 0, 0)
    if (this.fog.on) {
      if (this.rev !== this.fog.rev) this.drawVeil()
      ctx.imageSmoothingEnabled = true
      ctx.drawImage(this.veil, 0, 0)
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const unit = width / 90
    for (const e of entities) {
      if (e.hp <= 0) continue // zabité zvíře
      const dots = (e.axis ? footprintTiles(e) : [e]).map((t) => tileToMini(t.x, t.y, size, width))
      const r = isUnit(e.kind) ? unit : unit * (1.3 + (e.axis ? 0 : e.radius) * 0.7)
      ctx.fillStyle = 'rgba(0,0,0,.65)'
      for (const p of dots) ctx.fillRect(p.x - r / 2 - 0.75, p.y - r / 2 - 0.75, r + 1.5, r + 1.5)
      ctx.fillStyle = this.color(e)
      for (const p of dots) ctx.fillRect(p.x - r / 2, p.y - r / 2, r, r)
    }

    for (const s of sites) this.drawMark(tileToMini(s.x, s.y, size, width), TRIANGLE, unit * 2, `#${SITE_COLOR[s.kind].toString(16).padStart(6, '0')}`)
    for (const r of relics) this.drawMark(tileToMini(r.x, r.y, size, width), DIAMOND, unit * 1.6, '#ffd84a')
    for (const ev of events) this.drawEvent(ev, width)

    const v = viewOnMini(world, screen, size, width)
    // tmavý okraj, ať je rámeček vidět i na sněhu
    for (const [color, w] of [['rgba(0,0,0,.6)', 3.25], ['#fff', 1.25]] as const) {
      ctx.strokeStyle = color
      ctx.lineWidth = w
      ctx.strokeRect(v.x + 0.6, v.y + 0.6, v.w - 1.2, v.h - 1.2)
    }
    this.drawPings(dt, width)
  }

  /** Značka místa, tvarem se neplete s jednotkou. */
  private drawMark({ x, y }: { x: number; y: number }, shape: Shape, r: number, color: string): void {
    const { ctx } = this
    ctx.beginPath()
    for (const [dx, dy] of shape) ctx.lineTo(x + dx * r, y + dy * r)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.strokeStyle = 'rgba(0,0,0,.85)'
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.fill()
  }

  /** Kde se něco děje: kruh a dráha. Bez místa a po celé mapě není co kreslit. */
  private drawEvent({ kind, show, at, radius, path }: SeenEvent, width: number): void {
    if (!at || EVERYWHERE.has(kind)) return
    const { ctx } = this
    const { size } = this.map
    const a = areaOnMini(at, radius!, size, width)
    ctx.beginPath()
    ctx.ellipse(a.x, a.y, a.rx, a.ry, 0, 0, Math.PI * 2)
    path?.forEach((p, i) => {
      const { x, y } = tileToMini(p.x, p.y, size, width)
      if (i) ctx.lineTo(x, y)
      else ctx.moveTo(x, y)
    })
    // škoda oranžově, ostatní světle, obojí s tmavým okrajem
    for (const [color, w] of [['rgba(0,0,0,.7)', 3.5], [NATURE[kind].harm && !show ? '#ff8a1e' : '#d8f0ff', 1.75]] as const) {
      ctx.strokeStyle = color
      ctx.lineWidth = w
      ctx.stroke()
    }
  }

  private drawPings(dt: number, width: number): void {
    this.pings = this.pings.filter((p) => (p.age += dt) < PING_TIME)
    this.ctx.strokeStyle = '#ff3b28'
    this.ctx.lineWidth = 2
    for (const p of this.pings) {
      const at = tileToMini(p.x, p.y, this.map.size, width)
      this.ctx.beginPath()
      this.ctx.arc(at.x, at.y, width * 0.08 * (1 - (p.age % 1)) + 2, 0, Math.PI * 2)
      this.ctx.stroke()
    }
  }
}
