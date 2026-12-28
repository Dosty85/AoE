import { GameMap } from '@shared/types'
import { Entity, isUnit } from '@shared/sim/state'
import { el } from './dom'
import { miniToTile, tileToMini, viewOnMini } from './minimapView'

const TERRAIN_COLOR: Record<string, string> = {
  grass: '#5aa045',
  grass_dark: '#4e9038',
  dirt: '#9b7a4e',
  sand: '#d6bd76',
  water: '#3f7fc4',
}
const RESOURCE_COLOR = { wood: '#2f6b2a', gold: '#e0c020', stone: '#9aa0a6', food: '#c0392b' }
const PING_TIME = 4 // s

export interface MinimapCallbacks {
  /** Levý klik nebo tažení. */
  jump(gx: number, gy: number): void
  /** Pravý klik, nebo levý, když příkaz čeká na cíl. */
  order(gx: number, gy: number): void
  wantsTarget(): boolean
}

export class Minimap {
  readonly root = el('div', 'mini wood')
  private canvas = el('canvas')
  private ctx = this.canvas.getContext('2d')!
  private bg = el('canvas') // terén, jeden px na dlaždici
  private pings: { x: number; y: number; age: number }[] = []
  private dragging = false

  constructor(
    private map: GameMap,
    private color: (owner: number) => string,
    private cb: MinimapCallbacks,
  ) {
    this.bg.width = this.bg.height = map.size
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
    if (e.button === 2 || (e.button === 0 && this.cb.wantsTarget())) return this.cb.order(t.gx, t.gy)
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
      c.fillStyle = t.resource ? RESOURCE_COLOR[t.resource] : (TERRAIN_COLOR[t.terrain] ?? '#444')
      c.fillRect(i % size, Math.floor(i / size), 1, 1)
    })
  }

  update(
    entities: Entity[],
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

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const unit = width / 90
    for (const e of entities) {
      const p = tileToMini(e.x, e.y, size, width)
      const r = isUnit(e.kind) ? unit : unit * (1.3 + e.radius * 0.7)
      ctx.fillStyle = 'rgba(0,0,0,.65)'
      ctx.fillRect(p.x - r / 2 - 0.75, p.y - r / 2 - 0.75, r + 1.5, r + 1.5)
      ctx.fillStyle = this.color(e.owner)
      ctx.fillRect(p.x - r / 2, p.y - r / 2, r, r)
    }

    const v = viewOnMini(world, screen, size, width)
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 1.25
    ctx.strokeRect(v.x + 0.6, v.y + 0.6, v.w - 1.2, v.h - 1.2)
    this.drawPings(dt, width)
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
