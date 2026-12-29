import { Entity, GameState, entityById } from '@shared/sim/state'
import { ViewAction, cameraKey, isViewAction, keyAction } from '../input/hotkeys'
import { isLine } from '../input/placement'
import { Hover, Order } from '../input/orders'
import { panVelocity } from '../input/pan'
import { Point, pickInRect } from '../input/picking'
import { Click, boxSelection, clickSelection, isDoubleClick, sameKind } from '../input/selection'
import { PanKey } from '../render/camera'
import { Scene } from '../render/scene'
import { settings } from '../settings'
import { Cleanup } from './cleanup'
import { Commander } from './commander'
import { Picker } from './picker'

const PAN_SPEED = 700 // px obrazovky za sekundu
const DRAG = 6 // px, od kdy je tah rámeček a ne klik

export interface ControlsCallbacks {
  key(action: ViewAction): void
  /** Okno přes hru je otevřené: klávesy patří jemu. */
  modalOpen(): boolean
  closeModal(): void
  /** Rozkaz zadaný v bodě mapy (world px). */
  ordered(order: Order, hover: Hover, at: Point): void
}

/** Myš a klávesnice nad mapou. Rozhodnutí dělají čisté funkce v input/, tady se jen sbírají události. */
export class Controls {
  /** Poslední poloha myši v pixelech canvasu, null když je mimo okno. */
  pointer: Point | null = null
  /** Drží se Alt, pravý klik schovává do budov a kupce okrade. */
  hide = false
  /** Drží se Shift, rozkazy se řadí za sebe a je vidět, co jednotky čeká. */
  queue = false

  private keys = new Set<PanKey>()
  private overUi = false
  private boxStart: Point | null = null
  private lastClick: Click | null = null

  constructor(
    private scene: Scene,
    private state: GameState,
    private me: number,
    private picker: Picker,
    private commander: Commander,
    private cb: ControlsCallbacks,
    cleanup: Cleanup,
  ) {
    const { canvas } = scene.app
    cleanup.listen(window, 'keydown', (e) => this.keyDown(e))
    cleanup.listen(window, 'keyup', (e) => {
      const k = cameraKey(e.code, true)
      if (k) this.keys.delete(k)
      this.hide = e.altKey
      this.shift(e.shiftKey)
    })
    // po přepnutí okna už keyup ani pohyb myši nepřijde
    cleanup.listen(window, 'blur', () => {
      this.keys.clear()
      this.hide = false
      this.shift(false)
      this.commander.placement.from = null
      this.pointer = null
      this.boxStart = null
    })
    // na okně, ne na canvasu: okraj obrazovky musí fungovat i přes HUD
    cleanup.listen(window, 'pointermove', (e) => {
      this.pointer = this.canvasPos(e)
      this.hide = e.altKey
      this.shift(e.shiftKey)
      this.overUi = e.target !== canvas
    })
    cleanup.listen(document.documentElement, 'pointerleave', () => (this.pointer = null))
    cleanup.listen(canvas, 'pointerdown', (e) => this.pointerDown(e))
    cleanup.listen(window, 'pointerup', (e) => this.pointerUp(e))
  }

  /** Rozdělaný výběrový rámeček. */
  get box(): { a: Point; b: Point } | null {
    return this.boxStart && this.pointer && { a: this.boxStart, b: this.pointer }
  }

  /** Kurzor je nad mapou, ne nad panelem. */
  get overMap(): Point | null {
    return this.overUi ? null : this.pointer
  }

  moveCamera(dt: number): void {
    const { width, height } = this.scene.app.screen
    const v = panVelocity(this.keys, this.pointer, width, height, this.overUi, settings.get())
    if (v.x || v.y) this.scene.moveCamera(-v.x * PAN_SPEED * dt, -v.y * PAN_SPEED * dt)
  }

  private canvasPos(e: PointerEvent): Point {
    const r = this.scene.app.canvas.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  private shift(on: boolean): void {
    if (this.queue && !on) this.commander.shiftUp()
    this.queue = on
  }

  private keyDown(e: KeyboardEvent): void {
    this.hide = e.altKey
    this.shift(e.shiftKey)
    if (this.cb.modalOpen()) {
      if (e.code === 'Escape') this.cb.closeModal()
      return
    }
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return // píše se do chatu
    const { wasd } = settings.get()
    // se Ctrl/Cmd jde o zkratku prohlížeče; macOS navíc při drženém Cmd nepošle keyup
    const pan = !e.ctrlKey && !e.metaKey && cameraKey(e.code, wasd)
    if (pan) this.keys.add(pan)
    const action = keyAction({ code: e.code, ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey }, wasd)
    if (!action) return
    e.preventDefault()
    // držená klávesa nesmí cvičit desítky jednotek ani se dvojstiskem hýbat kamerou
    if (e.repeat) return
    if (isViewAction(action)) this.cb.key(action)
    else this.commander.runKey(action)
  }

  private pointerDown(e: PointerEvent): void {
    const p = this.canvasPos(e)
    this.pointer = p
    if (e.button === 0) {
      if (this.commander.placement.kind) {
        const at = this.picker.tileAt(p)
        // zeď se dotáhne a postaví až po puštění tlačítka
        if (isLine(this.commander.placement.kind)) this.commander.placement.from = at
        else this.commander.place(at.gx, at.gy, e.shiftKey)
      } else if (this.commander.aim) this.order(p, false, e.shiftKey)
      else this.boxStart = p
    } else if (e.button === 2) {
      if (this.commander.aiming) this.commander.stopAiming()
      else this.order(p, e.altKey, e.shiftKey)
    }
  }

  private order(p: Point, hide: boolean, queue: boolean): void {
    const hover = this.picker.hoverAt(p)
    this.cb.ordered(this.commander.issue(hover, hide, queue), hover, this.picker.toWorld(p))
  }

  private pointerUp(e: PointerEvent): void {
    if (e.button !== 0) return
    if (this.commander.placement.from) {
      const { gx, gy } = this.picker.tileAt(this.canvasPos(e))
      return this.commander.place(gx, gy, e.shiftKey)
    }
    if (!this.boxStart) return
    const a = this.boxStart
    const b = this.canvasPos(e)
    this.boxStart = null
    if (Math.hypot(b.x - a.x, b.y - a.y) < DRAG) this.click(b, e.shiftKey, e.ctrlKey || e.metaKey)
    else {
      this.lastClick = null
      this.commander.select(boxSelection(this.state, this.commander.selected, this.ownInRect(a, b), e.shiftKey))
    }
  }

  private click(p: Point, shift: boolean, whole: boolean): void {
    const seen = this.picker.viewAt(p)
    const it = seen && 'id' in seen ? (entityById(this.state, seen.id) ?? null) : null
    const hit = it?.owner === this.me ? it : null
    if (seen && !hit) {
      this.lastClick = null
      if (!shift) this.commander.inspect(seen) // cizí se k vlastním nepřidává
      return
    }
    const now = hit && { id: hit.id, time: performance.now() }
    if (hit && now && (whole || isDoubleClick(this.lastClick, now))) {
      this.lastClick = null
      const { width, height } = this.scene.app.screen
      const visible = this.picker.targets((e) => e.owner === this.me).filter((t) => {
        const w = this.scene.world
        const [x, y] = [t.x * w.scale.x + w.x, t.y * w.scale.y + w.y]
        return x >= 0 && y >= 0 && x <= width && y <= height
      })
      const same = sameKind(hit, this.entities(visible.map((t) => t.id)))
      this.commander.select(shift ? [...new Set([...this.commander.selected, ...same])] : same)
      return
    }
    this.lastClick = now
    this.commander.select(clickSelection(this.state, this.commander.selected, hit, shift))
  }

  private ownInRect(a: Point, b: Point): Entity[] {
    const own = this.picker.targets((e) => e.owner === this.me)
    return this.entities(pickInRect(own, this.picker.toWorld(a), this.picker.toWorld(b)))
  }

  private entities(ids: number[]): Entity[] {
    return ids.map((id) => entityById(this.state, id)).filter((e): e is Entity => !!e)
  }
}
