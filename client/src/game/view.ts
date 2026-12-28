import { Container } from 'pixi.js'
import { Entity, BuildingKind, entityById, isUnit, popCap, popUsed } from '@shared/sim/state'
import { buildBlock, trainBlock } from '@shared/sim/availability'
import { panDirection } from '../render/camera'
import { Ground } from '../render/ground'
import { Scene } from '../render/scene'
import { Sprites } from '../render/sprites'
import { tileToWorld, worldToTile } from '../render/iso'
import { Hover, Order, resolveOrder } from '../input/orders'
import { Point, pickInRect } from '../input/picking'
import { Placement, canBuildAt } from '../input/placement'
import { Hud, HudContext } from '../ui/hud'
import { gameOverScreen } from '../ui/gameOver'
import { describeBlock } from '../ui/blockText'
import { cursorCss, cursorFor } from '../ui/cursor'
import { Minimap } from '../ui/minimap'
import { Cleanup } from './cleanup'
import { DecorLayer } from './decor'
import { SimDriver } from './driver'
import { EntityLayer } from './entities'
import { Ghost } from './ghost'
import { Overlays } from './overlays'
import { Picker } from './picker'

const PAN_SPEED = 700 // px obrazovky za sekundu

export class GameView {
  private cleanup = new Cleanup()
  private ground: Ground
  private litter = new Container() // tráva, květiny, pařezy, trosky
  private decor: DecorLayer
  private entities: EntityLayer
  private overlays: Overlays
  private picker: Picker
  private time = 0
  private selected = new Set<number>()
  private hud: Hud
  private minimap: Minimap
  private me: number
  private centered = false

  private keys = new Set<string>()
  private pointer = { x: -1, y: -1 }
  private boxStart: Point | null = null
  private placement = new Placement()
  private ghost: Ghost
  private overShown = false
  private cursor = ''

  constructor(
    private scene: Scene,
    art: Sprites,
    private driver: SimDriver,
  ) {
    this.me = driver.me
    this.ground = new Ground(driver.state.map, art)
    scene.ground.addChild(this.ground.mesh, this.litter)
    this.entities = new EntityLayer(art, this.ground, scene.objects, this.litter)
    this.decor = new DecorLayer(art, this.map, scene.objects, this.litter)
    this.overlays = new Overlays(scene, art, this.entities, this.me)
    this.picker = new Picker(scene, art, driver.state, this.me, this.entities, this.decor)
    this.ghost = new Ghost(art, scene.objects, this.me)
    this.hud = new Hud({
      trainVillager: () => this.train('townCenter', 'villager'),
      trainSoldier: () => this.train('barracks', 'soldier'),
      buildHouse: () => this.startPlacing('house'),
      buildBarracks: () => this.startPlacing('barracks'),
    })
    scene.mapSize = this.map.size
    this.minimap = new Minimap(this.map.size, 176, (gx, gy) => this.scene.centerOn(gx, gy))
    this.minimap.drawTerrain(this.map)
    this.setupInput()
    const frame = (): void => this.update(scene.app.ticker.deltaMS / 1000)
    scene.app.ticker.add(frame)
    this.cleanup.add(() => scene.app.ticker.remove(frame))
    ;(window as unknown as { __aoe: unknown }).__aoe = {
      state: this.driver.state,
      me: this.me,
      selectedCount: () => this.selected.size,
      player: () => this.driver.state.players[this.me],
      cmd: (c: Parameters<SimDriver['command']>[0]) => this.driver.command(c),
      centerOn: (gx: number, gy: number) => this.scene.centerOn(gx, gy),
    }
  }

  private get map() {
    return this.driver.state.map
  }

  private camTile(): { gx: number; gy: number } {
    const wx = (this.scene.app.screen.width / 2 - this.scene.world.x) / this.scene.world.scale.x
    const wy = (this.scene.app.screen.height / 2 - this.scene.world.y) / this.scene.world.scale.y
    return worldToTile(wx, wy)
  }

  // ---------- smyčka ----------
  private update(dt: number): void {
    this.driver.tick(dt)
    this.entities.update(this.driver.state.entities, dt)
    for (const id of this.selected) if (!entityById(this.driver.state, id)) this.selected.delete(id)
    dt = Math.min(dt, 0.05) // kamera a animace po záseku neskočí
    this.time += dt
    this.ground.update(this.time)
    this.entities.updateRemains(dt)
    if (this.decor.removeDepleted()) this.minimap.drawTerrain(this.map)
    this.minimap.update(this.driver.state.entities, this.me, this.camTile())
    if (!this.centered) this.tryCenter()
    this.handleCameraPan(dt)
    this.overlays.drawSelection(this.selection())
    this.overlays.drawOrders(dt)
    this.overlays.drawHealth(this.driver.state, this.selected)
    this.updateHud()
    if (this.placement.kind) this.updateGhost()
    this.updateCursor()
    if (this.driver.state.over && !this.overShown) this.showGameOver()
  }

  private showGameOver(): void {
    this.overShown = true
    this.cleanup.mount(gameOverScreen(this.driver.state.winner === this.me))
  }

  private tryCenter(): void {
    const tc = this.driver.state.entities.find((e) => e.owner === this.me && e.kind === 'townCenter')
    if (tc) {
      this.scene.centerOn(Math.round(tc.x), Math.round(tc.y))
      this.centered = true
    }
  }

  private updateHud(): void {
    const p = this.driver.state.players[this.me]
    if (!p) return
    this.hud.setResources(p.wood, p.food, p.gold, popUsed(this.driver.state, this.me), popCap(this.driver.state, this.me))
    this.hud.setBlocks({
      villager: this.trainReason('townCenter', 'villager'),
      soldier: this.trainReason('barracks', 'soldier'),
      house: this.buildReason('house'),
      barracks: this.buildReason('barracks'),
    })
    if (this.placement.kind) return
    const { ctx, queueLen } = this.selectionContext()
    this.hud.setContext(ctx, queueLen)
  }

  private selectionContext(): { ctx: HudContext; queueLen: number } {
    let tc: Entity | undefined
    let bar: Entity | undefined
    let hasVillager = false
    for (const id of this.selected) {
      const e = entityById(this.driver.state, id)
      if (!e) continue
      if (e.kind === 'townCenter') tc = e
      else if (e.kind === 'barracks') bar = e
      else if (e.kind === 'villager') hasVillager = true
    }
    if (tc) return { ctx: 'townCenter', queueLen: tc.queue.length }
    if (bar) return { ctx: 'barracks', queueLen: bar.queue.length }
    if (hasVillager) return { ctx: 'villager', queueLen: 0 }
    return { ctx: 'none', queueLen: 0 }
  }

  private handleCameraPan(dt: number): void {
    const { width, height } = this.scene.app.screen
    const inWindow = this.pointer.x >= 0 ? this.pointer : null
    const dir = panDirection(this.keys, inWindow, width, height)
    if (dir.x || dir.y) this.scene.moveCamera(-dir.x * PAN_SPEED * dt, -dir.y * PAN_SPEED * dt)
  }

  // ---------- akce ----------
  /** Budova, která provede výcvik: vybraná, jinak kterákoli hotová, jinak rozestavěná. */
  private trainer(kind: 'townCenter' | 'barracks'): Entity | undefined {
    const own = this.driver.state.entities.filter((e) => e.owner === this.me && e.kind === kind)
    const done = own.filter((e) => e.buildLeft <= 0)
    return done.find((e) => this.selected.has(e.id)) ?? done[0] ?? own[0]
  }

  private trainReason(kind: 'townCenter' | 'barracks', unit: 'villager' | 'soldier'): string | null {
    const b = this.trainer(kind)
    const block = b && trainBlock(this.driver.state, b, unit)
    return block ? describeBlock(block) : null
  }

  private buildReason(kind: BuildingKind): string | null {
    const block = buildBlock(this.driver.state, this.me, kind)
    return block && describeBlock(block)
  }

  private train(building: 'townCenter' | 'barracks', unit: 'villager' | 'soldier'): void {
    const reason = this.trainReason(building, unit)
    if (reason) return this.hud.notify(reason)
    const b = this.trainer(building)
    if (b) this.driver.command({ type: 'train', buildingId: b.id, unit })
  }

  private startPlacing(kind: BuildingKind): void {
    const reason = this.buildReason(kind)
    if (reason) return this.hud.notify(reason)
    this.placement.start(kind)
    this.hud.setPlacing(kind === 'house' ? 'dům' : 'kasárna')
    this.syncGhost()
  }

  private cancelPlacing(): void {
    this.placement.cancel()
    this.syncGhost()
  }

  private syncGhost(): void {
    this.ghost.show(this.placement.kind)
    this.updateGhost()
  }

  private hoverTile(): { gx: number; gy: number } {
    return this.picker.tileAt(this.pointer)
  }

  private updateGhost(): void {
    const kind = this.placement.kind
    if (!kind) return
    const tile = this.hoverTile()
    this.ghost.update(kind, tile, canBuildAt(this.driver.state, kind, tile.gx, tile.gy), this.overlays.ground)
  }

  // ---------- vstup ----------
  private canvasPos(clientX: number, clientY: number): { x: number; y: number } {
    const r = this.scene.app.canvas.getBoundingClientRect()
    return { x: clientX - r.left, y: clientY - r.top }
  }

  private setupInput(): void {
    const canvas = this.scene.app.canvas
    this.cleanup.listen(window, 'keydown', (e) => {
      // se Ctrl/Cmd jde o zkratku prohlížeče; macOS navíc při drženém Cmd nepošle keyup
      if (!e.ctrlKey && !e.metaKey) this.keys.add(e.key.toLowerCase())
      if (e.key === 'Escape') this.cancelPlacing()
    })
    this.cleanup.listen(window, 'keyup', (e) => this.keys.delete(e.key.toLowerCase()))
    // po přepnutí okna už keyup ani pohyb myši nepřijde
    this.cleanup.listen(window, 'blur', () => {
      this.keys.clear()
      this.pointer = { x: -1, y: -1 }
    })

    // na okně, ne na canvasu: okraj obrazovky musí fungovat i přes HUD
    this.cleanup.listen(window, 'pointermove', (e) => {
      this.pointer = this.canvasPos(e.clientX, e.clientY)
      if (this.boxStart) this.overlays.drawBox({ a: this.boxStart, b: this.pointer })
    })
    this.cleanup.listen(document.documentElement, 'pointerleave', () => {
      this.pointer = { x: -1, y: -1 }
    })

    this.cleanup.listen(canvas, 'pointerdown', (e) => {
      const p = this.canvasPos(e.clientX, e.clientY)
      if (e.button === 0) {
        if (this.placement.kind) {
          this.placeBuilding(e.shiftKey)
          return
        }
        this.boxStart = p
      } else if (e.button === 2) {
        if (this.placement.kind) {
          this.cancelPlacing()
          return
        }
        this.issueRightClick(p)
      }
    })

    this.cleanup.listen(window, 'pointerup', (e) => {
      if (e.button !== 0 || !this.boxStart) return
      const p = this.canvasPos(e.clientX, e.clientY)
      const d = Math.hypot(p.x - this.boxStart.x, p.y - this.boxStart.y)
      if (d < 6) this.clickSelect(p, e.shiftKey)
      else this.boxSelect(this.boxStart, p, e.shiftKey)
      this.boxStart = null
      this.overlays.drawBox(null)
    })
  }

  private placeBuilding(keep: boolean): void {
    const { gx, gy } = this.hoverTile()
    const cmd = this.placement.confirm(this.driver.state, this.me, gx, gy, keep)
    if (!cmd) return
    this.driver.command(cmd)
    this.syncGhost()
  }

  private clickSelect(p: { x: number; y: number }, additive: boolean): void {
    const hit = this.picker.ownAt(p)
    if (!additive) this.selected.clear()
    if (hit) this.selected.add(hit.id)
  }

  private boxSelect(a: { x: number; y: number }, b: { x: number; y: number }, additive: boolean): void {
    if (!additive) this.selected.clear()
    const own = this.picker.targets((e) => e.owner === this.me)
    for (const id of pickInRect(own, this.picker.toWorld(a), this.picker.toWorld(b))) this.selected.add(id)
  }

  private selection(): Entity[] {
    return [...this.selected].map((id) => entityById(this.driver.state, id)).filter((e): e is Entity => !!e)
  }

  private selectedUnits(): Entity[] {
    return this.selection().filter((e) => isUnit(e.kind))
  }

  /** Příkaz, který by vydal pravý klik v bodě p. */
  private orderAt(p: { x: number; y: number }): { order: Order; hover: Hover } {
    const hover = this.picker.hoverAt(p)
    return { order: resolveOrder(this.map, this.selectedUnits(), hover), hover }
  }

  private issueRightClick(p: { x: number; y: number }): void {
    const { order, hover } = this.orderAt(p)
    if (!order.command) return
    this.driver.command(order.command)
    this.markOrder(order, hover, this.picker.toWorld(p))
  }

  private markOrder({ kind, command }: Order, { enemy }: Hover, click: { x: number; y: number }): void {
    if (kind === 'attack' && enemy) {
      this.overlays.marks.add({ ...tileToWorld(enemy.x, enemy.y), rx: isUnit(enemy.kind) ? 30 : 50 + enemy.radius * 60, kind })
    } else if (command?.type === 'gather') {
      this.overlays.marks.add({ ...tileToWorld(command.gx, command.gy), rx: 40, kind })
    } else {
      this.overlays.marks.add({ ...click, rx: 22, kind })
    }
  }

  /** Kurzor bere příkaz ze stejné funkce jako pravý klik, takže vždy ukazuje, co se stane. */
  private updateCursor(): void {
    const p = this.pointer
    if (p.x < 0) return
    let placing: 'ok' | 'blocked' | null = null
    const kind = this.placement.kind
    if (kind) {
      const { gx, gy } = this.hoverTile()
      placing = canBuildAt(this.driver.state, kind, gx, gy) ? 'ok' : 'blocked'
    }
    const hasUnits = this.selectedUnits().length > 0
    const css = cursorCss(
      cursorFor({
        placing,
        hasUnits,
        order: hasUnits && !placing ? this.orderAt(p).order.kind : 'none',
        overOwn: !hasUnits && !placing && this.picker.ownAt(p) !== null,
      }),
    )
    if (css === this.cursor) return
    this.cursor = css
    this.scene.app.canvas.style.cursor = css
  }

  dispose(): void {
    this.cleanup.run()
    this.overlays.destroy()
  }
}
