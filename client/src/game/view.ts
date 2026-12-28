import { Container, Graphics, Sprite } from 'pixi.js'
import { BUILDING_RADIUS } from '@shared/constants'
import { Entity, BuildingKind, entityById, isUnit, popCap, popUsed } from '@shared/sim/state'
import { buildBlock, trainBlock } from '@shared/sim/availability'
import { panDirection } from '../render/camera'
import { Rect } from '../render/fauna'
import { frameAt, unitFrame } from '../render/frames'
import { Ground } from '../render/ground'
import { Life } from '../render/life'
import { Motion } from '../render/motion'
import { OrderMarks } from '../render/orderMarks'
import { resourceSprite, variant } from '../render/scatter'
import { Scene } from '../render/scene'
import { Sprites } from '../render/sprites'
import { Undergrowth } from '../render/undergrowth'
import { tileToWorld, worldToTile, depth } from '../render/iso'
import { Hover, Order, resolveOrder } from '../input/orders'
import { PickTarget, pickInRect, pickTarget } from '../input/picking'
import { Placement, canBuildAt } from '../input/placement'
import { Hud, HudContext } from '../ui/hud'
import { describeBlock } from '../ui/blockText'
import { cursorCss, cursorFor } from '../ui/cursor'
import { Minimap } from '../ui/minimap'
import { SimDriver } from './driver'

/** O kolik px obrazovky smí klik minout jednotku. */
const CLICK_SLACK = 10
const MARK_COLOR = { move: 0x4cff5a, gather: 0xffd24a, attack: 0xff4433, none: 0xffffff }
const PAN_SPEED = 700 // px obrazovky za sekundu

interface EntityView {
  sprite: Sprite
  motion: Motion
  act: Entity['act']
  since: number // jak dlouho dělá totéž
  last: Entity
}

interface Remains {
  sprite: Sprite
  name: (t: number) => string
  age: number
  stay: number
}

export class GameView {
  private views = new Map<number, EntityView>()
  private decor = new Map<number, { sprite: Sprite; name: string }>() // index dlaždice -> zdroj
  private remains: Remains[] = []
  private ground: Ground
  private undergrowth: Undergrowth
  private life: Life
  private litter = new Container() // pařezy, trosky
  private time = 0
  private selected = new Set<number>()
  private hud: Hud
  private minimap: Minimap
  private me: number
  private centered = false

  private selG = new Graphics()
  private boxG = new Graphics()
  private hpG = new Graphics()
  private markG = new Graphics()
  private marks = new OrderMarks()

  private keys = new Set<string>()
  private pointer = { x: -1, y: -1 }
  private boxStart: { x: number; y: number } | null = null
  private placement = new Placement()
  private ghost: Sprite | null = null
  private overShown = false
  private cursor = ''

  constructor(
    private scene: Scene,
    private art: Sprites,
    private driver: SimDriver,
  ) {
    this.me = driver.me
    this.ground = new Ground(driver.state.map, art)
    this.undergrowth = new Undergrowth(driver.state.map, art)
    this.life = new Life(driver.state.map, art)
    scene.ground.addChild(this.ground.mesh, this.undergrowth.view, this.life.low, this.litter)
    scene.decals.addChild(this.selG)
    scene.overlay.addChild(this.life.high, this.markG, this.hpG)
    scene.ui.addChild(this.boxG)
    this.hud = new Hud({
      trainVillager: () => this.train('townCenter', 'villager'),
      trainSoldier: () => this.train('barracks', 'soldier'),
      buildHouse: () => this.startPlacing('house'),
      buildBarracks: () => this.startPlacing('barracks'),
    })
    scene.mapSize = this.map.size
    this.renderMap()
    this.minimap = new Minimap(this.map.size, 176, (gx, gy) => this.scene.centerOn(gx, gy))
    this.minimap.drawTerrain(this.map)
    this.setupInput()
    scene.app.ticker.add(() => this.update(scene.app.ticker.deltaMS / 1000))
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

  // ---------- mapa ----------
  private renderMap(): void {
    const { size, tiles } = this.map
    tiles.forEach((t, idx) => {
      const [gx, gy] = [idx % size, Math.floor(idx / size)]
      if (!t.resource) return
      const w = tileToWorld(gx, gy)
      const { name, x, y, tint, scale } = resourceSprite(this.map, gx, gy)
      const sprite = this.makeSprite(name)
      sprite.position.set(w.x + x, w.y + y)
      sprite.scale.set(sprite.scale.x * scale)
      sprite.tint = tint
      sprite.zIndex = depth(gx, gy) * 100 + 1 + y
      this.scene.objects.addChild(sprite)
      this.decor.set(idx, { sprite, name })
    })
  }

  private onGround(name: string, x: number, y: number): Sprite {
    const s = this.makeSprite(name)
    s.position.set(x, y)
    this.litter.addChild(s)
    return s
  }

  private removeDepletedDecor(): boolean {
    let changed = false
    for (const [idx, { sprite, name }] of this.decor) {
      if (this.map.tiles[idx].resource) continue
      if (name.startsWith('tree_')) this.onGround(variant('stump', 2, idx, 0), sprite.x, sprite.y)
      sprite.destroy()
      this.decor.delete(idx)
      changed = true
    }
    return changed
  }

  /** Kus světa, který je právě vidět. */
  private viewRect(): Rect {
    const { width, height } = this.scene.app.screen
    const [a, b] = [this.toWorld({ x: 0, y: 0 }), this.toWorld({ x: width, y: height })]
    return { x0: a.x, y0: a.y, x1: b.x, y1: b.y }
  }

  private camTile(): { gx: number; gy: number } {
    const wx = (this.scene.app.screen.width / 2 - this.scene.world.x) / this.scene.world.scale.x
    const wy = (this.scene.app.screen.height / 2 - this.scene.world.y) / this.scene.world.scale.y
    return worldToTile(wx, wy)
  }

  // ---------- entity sprity ----------
  private worldOf(e: Entity): { x: number; y: number } {
    return tileToWorld(e.x, e.y)
  }

  private makeSprite(name: string): Sprite {
    const s = new Sprite()
    this.show(s, name)
    return s
  }

  private show(s: Sprite, name: string): void {
    const p = this.art.get(name)
    if (s.texture === p.texture) return
    s.texture = p.texture
    s.anchor.set(p.anchorX, p.anchorY)
    s.scale.set(p.scale)
  }

  /** Jaký obrázek entita právě má. Jednotky animuje činnost ze simulace. */
  private spriteName(e: Entity, since: number): string {
    if (!isUnit(e.kind)) return e.buildLeft > 0 ? `site_${e.radius}` : `${e.kind}_${e.owner}`
    const a = this.art.units[e.kind][e.act]
    return unitFrame(e.kind, e.owner, e.act, e.face, frameAt(since, a.frames, a.time, a.once))
  }

  private addView(e: Entity): EntityView {
    const w = this.worldOf(e)
    const sprite = new Sprite()
    this.scene.objects.addChild(sprite)
    // posun začátku, ať skupina nepochoduje jako jeden muž
    const v = { sprite, motion: new Motion(w.x, w.y), act: e.act, since: (e.id * 0.37) % 1, last: e }
    this.views.set(e.id, v)
    if (!isUnit(e.kind)) {
      this.ground.tread(Math.round(e.x), Math.round(e.y), e.radius)
      this.undergrowth.clear(Math.round(e.x), Math.round(e.y), e.radius)
    }
    return v
  }

  private syncView(e: Entity, v: EntityView, dt: number): void {
    const w = this.worldOf(e)
    v.motion.to(w.x, w.y)
    const at = v.motion.advance(dt)
    v.sprite.position.set(at.x, at.y)
    v.sprite.zIndex = depth(e.x, e.y) * 100 + (isUnit(e.kind) ? 10 : 5)
    v.since += dt
    if (v.act !== e.act) {
      v.act = e.act
      v.since = 0
    }
    v.last = e
    this.show(v.sprite, this.spriteName(e, v.since))
  }

  private reconcile(dt: number): void {
    const alive = new Set<number>()
    for (const e of this.driver.state.entities) {
      alive.add(e.id)
      this.syncView(e, this.views.get(e.id) ?? this.addView(e), dt)
    }
    for (const [id, v] of this.views) {
      if (alive.has(id)) continue
      this.leaveRemains(v)
      this.views.delete(id)
      this.selected.delete(id)
    }
  }

  /** Padlá jednotka se skácí a zmizí, po budově zbudou trosky. */
  private leaveRemains({ sprite, last }: EntityView): void {
    const { x, y } = sprite
    sprite.destroy()
    const unit = isUnit(last.kind)
    const name = (t: number): string => {
      if (!unit) return `rubble_${last.radius}`
      const a = this.art.units[last.kind].die
      return unitFrame(last.kind, last.owner, 'die', last.face, frameAt(t, a.frames, a.time, true))
    }
    this.remains.push({ sprite: this.onGround(name(0), x, y), name, age: 0, stay: unit ? 6 : 25 })
  }

  private updateRemains(dt: number): void {
    this.remains = this.remains.filter((r) => {
      r.age += dt
      this.show(r.sprite, r.name(r.age))
      r.sprite.alpha = Math.min(1, (r.stay - r.age) / 2)
      if (r.age < r.stay) return true
      r.sprite.destroy()
      return false
    })
  }

  // ---------- smyčka ----------
  private update(dt: number): void {
    this.driver.tick(dt)
    this.reconcile(dt)
    dt = Math.min(dt, 0.05) // kamera a animace po záseku neskočí
    this.time += dt
    this.ground.update(this.time)
    this.life.update(dt, this.viewRect())
    this.updateRemains(dt)
    if (this.removeDepletedDecor()) this.minimap.drawTerrain(this.map)
    this.minimap.update(this.driver.state.entities, this.me, this.camTile())
    if (!this.centered) this.tryCenter()
    this.handleCameraPan(dt)
    this.drawSelectionMarkers()
    this.drawOrderMarks(dt)
    this.drawHealthBars()
    this.updateHud()
    if (this.placement.kind) this.updateGhost()
    this.updateCursor()
    if (this.driver.state.over && !this.overShown) this.showGameOver()
  }

  private showGameOver(): void {
    this.overShown = true
    const win = this.driver.state.winner === this.me
    const o = document.createElement('div')
    o.style.cssText =
      'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;' +
      'background:rgba(0,0,0,0.6);z-index:50;font:bold 48px sans-serif;color:' +
      (win ? '#7CFC6B' : '#ff7777') + ';'
    o.textContent = win ? 'VÍTĚZSTVÍ' : 'PORÁŽKA'
    const again = document.createElement('button')
    again.textContent = 'Hrát znovu'
    again.style.cssText =
      'margin-left:32px;padding:12px 20px;border:1px solid #6b5a3a;border-radius:8px;background:#3a2f1c;' +
      'color:#f0e6c8;font:18px sans-serif;cursor:pointer;'
    again.onclick = () => location.reload()
    o.append(again)
    document.body.appendChild(o)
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

  private drawSelectionMarkers(): void {
    this.selG.clear()
    for (const id of this.selected) {
      const e = entityById(this.driver.state, id)
      if (!e) continue
      if (isUnit(e.kind)) {
        const at = this.views.get(id)?.sprite ?? this.worldOf(e)
        this.selG.ellipse(at.x, at.y, 19, 9.5).stroke({ width: 2, color: 0xffffff, alpha: 0.95 })
      } else {
        this.footprint(this.selG, e.x, e.y, e.radius).stroke({ width: 2, color: 0xffffff, alpha: 0.95 })
      }
    }
  }

  /** Obrys půdorysu budovy. */
  private footprint(g: Graphics, gx: number, gy: number, radius: number): Graphics {
    const w = tileToWorld(gx, gy)
    const [rx, ry] = [(radius * 2 + 1) * 64, (radius * 2 + 1) * 32]
    return g.poly([w.x, w.y - ry, w.x + rx, w.y, w.x, w.y + ry, w.x - rx, w.y])
  }

  private drawHealthBars(): void {
    this.hpG.clear()
    for (const e of this.driver.state.entities) {
      if (e.hp >= e.maxHp && !this.selected.has(e.id)) continue
      const w = this.views.get(e.id)?.sprite ?? this.worldOf(e)
      const bw = isUnit(e.kind) ? 30 : 60 + e.radius * 60
      const oy = this.art.get(Sprites.base(e.kind, e.owner)).top + 8
      const frac = Math.max(0, e.hp / e.maxHp)
      const x = w.x - bw / 2
      const y = w.y - oy
      this.hpG.rect(x - 1, y - 1, bw + 2, 6).fill({ color: 0x000000, alpha: 0.6 })
      this.hpG.rect(x, y, bw * frac, 4).fill(e.owner === this.me ? 0x46d65a : 0xe24a3a)
    }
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

  /** Náhled na mapě odpovídá režimu umisťování, starý se vždy uklidí. */
  private syncGhost(): void {
    this.ghost?.destroy()
    this.ghost = null
    const kind = this.placement.kind
    if (!kind) return
    this.ghost = this.makeSprite(`${kind}_${this.me}`)
    this.ghost.alpha = 0.7
    this.scene.objects.addChild(this.ghost)
    this.updateGhost()
  }

  private hoverTile(): { gx: number; gy: number } {
    const w = this.toWorld(this.pointer)
    return worldToTile(w.x, w.y)
  }

  private updateGhost(): void {
    const kind = this.placement.kind
    if (!kind || !this.ghost) return
    const { gx, gy } = this.hoverTile()
    const w = tileToWorld(gx, gy)
    this.ghost.position.set(w.x, w.y)
    this.ghost.zIndex = depth(gx, gy) * 100 + 50
    const ok = canBuildAt(this.driver.state, kind, gx, gy)
    this.ghost.tint = ok ? 0xffffff : 0xff7777
    this.footprint(this.selG, gx, gy, BUILDING_RADIUS[kind]).fill({ color: ok ? 0x4cff5a : 0xff3322, alpha: 0.35 })
  }

  // ---------- vstup ----------
  private canvasPos(clientX: number, clientY: number): { x: number; y: number } {
    const r = this.scene.app.canvas.getBoundingClientRect()
    return { x: clientX - r.left, y: clientY - r.top }
  }

  private toWorld(p: { x: number; y: number }): { x: number; y: number } {
    const w = this.scene.world
    return { x: (p.x - w.x) / w.scale.x, y: (p.y - w.y) / w.scale.y }
  }

  /** Entity tak, jak jsou právě nakreslené, pro trefování myší. */
  private pickTargets(keep: (e: Entity) => boolean): PickTarget[] {
    const out: PickTarget[] = []
    for (const e of this.driver.state.entities) {
      const s = this.views.get(e.id)?.sprite
      if (!s || !keep(e)) continue
      const mask = this.art.mask(e.buildLeft > 0 ? `site_${e.radius}` : Sprites.base(e.kind, e.owner))
      out.push({ id: e.id, x: s.x, y: s.y, order: s.zIndex, unit: isUnit(e.kind), radius: e.radius, mask })
    }
    return out
  }

  private entityAt(p: { x: number; y: number }, keep: (e: Entity) => boolean): Entity | null {
    const w = this.toWorld(p)
    const id = pickTarget(this.pickTargets(keep), w.x, w.y, CLICK_SLACK / this.scene.world.scale.x)
    return id === null ? null : (entityById(this.driver.state, id) ?? null)
  }

  /** Dlaždice zdroje, na jehož sprite ukazuje bod (koruna stromu přesahuje na dlaždice za ním). */
  private resourceAt(p: { x: number; y: number }): { gx: number; gy: number } | null {
    const w = this.toWorld(p)
    const targets: PickTarget[] = []
    for (const [idx, { sprite: s, name }] of this.decor) {
      targets.push({ id: idx, x: s.x, y: s.y, order: s.zIndex, unit: false, radius: 0, mask: this.art.mask(name) })
    }
    const idx = pickTarget(targets, w.x, w.y, 0)
    return idx === null ? null : { gx: idx % this.map.size, gy: Math.floor(idx / this.map.size) }
  }

  private setupInput(): void {
    const canvas = this.scene.app.canvas
    window.addEventListener('keydown', (e) => {
      // se Ctrl/Cmd jde o zkratku prohlížeče; macOS navíc při drženém Cmd nepošle keyup
      if (!e.ctrlKey && !e.metaKey) this.keys.add(e.key.toLowerCase())
      if (e.key === 'Escape') this.cancelPlacing()
    })
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()))
    // po přepnutí okna už keyup ani pohyb myši nepřijde
    window.addEventListener('blur', () => {
      this.keys.clear()
      this.pointer = { x: -1, y: -1 }
    })

    // na okně, ne na canvasu: okraj obrazovky musí fungovat i přes HUD
    window.addEventListener('pointermove', (e) => {
      this.pointer = this.canvasPos(e.clientX, e.clientY)
      if (this.boxStart) this.drawBox()
    })
    document.documentElement.addEventListener('pointerleave', () => {
      this.pointer = { x: -1, y: -1 }
    })

    canvas.addEventListener('pointerdown', (e) => {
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

    window.addEventListener('pointerup', (e) => {
      if (e.button !== 0 || !this.boxStart) return
      const p = this.canvasPos(e.clientX, e.clientY)
      const d = Math.hypot(p.x - this.boxStart.x, p.y - this.boxStart.y)
      if (d < 6) this.clickSelect(p, e.shiftKey)
      else this.boxSelect(this.boxStart, p, e.shiftKey)
      this.boxStart = null
      this.boxG.clear()
    })
  }

  private placeBuilding(keep: boolean): void {
    const { gx, gy } = this.hoverTile()
    const cmd = this.placement.confirm(this.driver.state, this.me, gx, gy, keep)
    if (!cmd) return
    this.driver.command(cmd)
    this.syncGhost()
  }

  private drawBox(): void {
    if (!this.boxStart) return
    const a = this.boxStart
    const b = this.pointer
    const x = Math.min(a.x, b.x)
    const y = Math.min(a.y, b.y)
    this.boxG
      .clear()
      .rect(x, y, Math.abs(a.x - b.x), Math.abs(a.y - b.y))
      .fill({ color: 0x4cff5a, alpha: 0.12 })
      .stroke({ width: 1.5, color: 0x4cff5a, alpha: 0.8 })
  }

  private clickSelect(p: { x: number; y: number }, additive: boolean): void {
    const hit = this.entityAt(p, (e) => e.owner === this.me)
    if (!additive) this.selected.clear()
    if (hit) this.selected.add(hit.id)
  }

  private boxSelect(a: { x: number; y: number }, b: { x: number; y: number }, additive: boolean): void {
    if (!additive) this.selected.clear()
    const own = this.pickTargets((e) => e.owner === this.me)
    for (const id of pickInRect(own, this.toWorld(a), this.toWorld(b))) this.selected.add(id)
  }

  private pickEnemyAt(p: { x: number; y: number }): Entity | null {
    return this.entityAt(p, (e) => e.owner !== this.me && e.owner >= 0)
  }

  private selectedUnits(): Entity[] {
    return [...this.selected]
      .map((id) => entityById(this.driver.state, id))
      .filter((e): e is Entity => !!e && isUnit(e.kind))
  }

  /** Příkaz, který by vydal pravý klik v bodě p. */
  private orderAt(p: { x: number; y: number }): { order: Order; hover: Hover } {
    const w = this.toWorld(p)
    const hover: Hover = { enemy: this.pickEnemyAt(p), resource: this.resourceAt(p), ground: worldToTile(w.x, w.y) }
    return { order: resolveOrder(this.map, this.selectedUnits(), hover), hover }
  }

  private issueRightClick(p: { x: number; y: number }): void {
    const { order, hover } = this.orderAt(p)
    if (!order.command) return
    this.driver.command(order.command)
    this.markOrder(order, hover, this.toWorld(p))
  }

  private markOrder({ kind, command }: Order, { enemy }: Hover, click: { x: number; y: number }): void {
    if (kind === 'attack' && enemy) {
      this.marks.add({ ...this.worldOf(enemy), rx: isUnit(enemy.kind) ? 30 : 50 + enemy.radius * 60, kind })
    } else if (command?.type === 'gather') {
      this.marks.add({ ...tileToWorld(command.gx, command.gy), rx: 40, kind })
    } else {
      this.marks.add({ ...click, rx: 22, kind })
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
        overOwn: !hasUnits && !placing && this.entityAt(p, (e) => e.owner === this.me) !== null,
      }),
    )
    if (css === this.cursor) return
    this.cursor = css
    this.scene.app.canvas.style.cursor = css
  }

  private drawOrderMarks(dt: number): void {
    this.marks.tick(dt)
    this.markG.clear()
    for (const m of this.marks.visible()) {
      this.markG.ellipse(m.x, m.y, m.rx, m.rx / 2).stroke({ width: 3, color: MARK_COLOR[m.kind], alpha: m.alpha })
    }
  }
}
