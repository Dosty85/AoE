import { Application, Container } from 'pixi.js'
import { clampToMap } from './camera'
import { tileToWorld } from './iso'

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

export class Scene {
  readonly app: Application
  readonly world: Container // kamera (posun + zoom)
  readonly ground: Container // povrch a drobnosti na zemi
  readonly decals: Container // značky pod objekty (výběr, cíle)
  readonly objects: Container // dekorace, budovy, jednotky (řazené dle hloubky)
  readonly overlay: Container // nad objekty, world-space (health bary)
  readonly ui: Container // screen-space overlay (výběrový box, HUD)

  /** Velikost mapy v dlaždicích, střed obrazu z ní nesmí vyjet. */
  mapSize = Infinity

  /** Posluchače na okně, které mají zmizet s koncem hry. */
  readonly off = new AbortController()

  private dragging = false
  private lastX = 0
  private lastY = 0

  private constructor(app: Application) {
    this.app = app
    this.world = new Container()
    this.ground = new Container()
    this.decals = new Container()
    this.objects = new Container()
    this.overlay = new Container()
    this.ui = new Container()
    this.objects.sortableChildren = true
    this.world.addChild(this.ground)
    this.world.addChild(this.decals)
    this.world.addChild(this.objects)
    this.world.addChild(this.overlay)
    app.stage.addChild(this.world)
    app.stage.addChild(this.ui)
    this.setupCamera()
  }

  /** Klientské pixely (vůči canvasu) -> world souřadnice (před iso projekcí). */
  screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const r = this.app.canvas.getBoundingClientRect()
    return {
      x: (clientX - r.left - this.world.x) / this.world.scale.x,
      y: (clientY - r.top - this.world.y) / this.world.scale.y,
    }
  }

  moveCamera(dx: number, dy: number): void {
    this.world.x += dx
    this.world.y += dy
    this.keepOnMap()
  }

  private keepOnMap(): void {
    const { width, height } = this.app.screen
    const { world } = this
    const cx = (width / 2 - world.x) / world.scale.x
    const cy = (height / 2 - world.y) / world.scale.y
    const c = clampToMap(cx, cy, this.mapSize)
    world.x += (cx - c.x) * world.scale.x
    world.y += (cy - c.y) * world.scale.y
  }

  static async create(mount: HTMLElement): Promise<Scene> {
    const app = new Application()
    await app.init({
      background: 0x000000,
      preference: 'webgl', // shader terénu je psaný pro WebGL
      resizeTo: window,
      antialias: true,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
    })
    mount.appendChild(app.canvas)
    return new Scene(app)
  }

  /** Vystředí kameru na grid pozici. */
  centerOn(gx: number, gy: number): void {
    const w = tileToWorld(gx, gy)
    this.world.position.set(
      this.app.screen.width / 2 - w.x * this.world.scale.x,
      this.app.screen.height / 2 - w.y * this.world.scale.y,
    )
  }

  /** Uvolní plátno i grafickou paměť. Obrázky zůstanou pro další hru. */
  dispose(): void {
    this.off.abort()
    this.app.destroy({ removeView: true }, { children: true })
  }

  private setupCamera(): void {
    const canvas = this.app.canvas
    const { signal } = this.off
    // posun pouze prostředním tlačítkem (levé = výběr, pravé = příkaz)
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 1) return
      e.preventDefault()
      this.dragging = true
      this.lastX = e.clientX
      this.lastY = e.clientY
    })
    window.addEventListener('pointerup', (e) => {
      if (e.button === 1) this.dragging = false
    }, { signal })
    window.addEventListener('blur', () => (this.dragging = false), { signal })
    window.addEventListener('pointermove', (e) => {
      if (!this.dragging) return
      this.moveCamera(e.clientX - this.lastX, e.clientY - this.lastY)
      this.lastX = e.clientX
      this.lastY = e.clientY
    }, { signal })
    // potlač kontextové menu, ať pravé tlačítko slouží jako příkaz
    canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12
        const next = clamp(this.world.scale.x * factor, 0.4, 2.5)
        const rect = canvas.getBoundingClientRect()
        const mx = e.clientX - rect.left
        const my = e.clientY - rect.top
        const wx = (mx - this.world.x) / this.world.scale.x
        const wy = (my - this.world.y) / this.world.scale.y
        this.world.scale.set(next)
        this.world.x = mx - wx * next
        this.world.y = my - wy * next
        this.keepOnMap()
      },
      { passive: false },
    )
  }
}
