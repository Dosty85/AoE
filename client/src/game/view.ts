import { AnimatedSprite, Graphics, Sprite, Texture } from 'pixi.js'
import { tileAt } from '@shared/types'
import { Entity, EntityKind, BuildingKind, entityById, isUnit, popCap, popUsed } from '@shared/sim/state'
import { buildBlock, trainBlock } from '@shared/sim/availability'
import { ArtPiece, ArtSet } from '../render/art'
import { panDirection } from '../render/camera'
import { Motion } from '../render/motion'
import { OrderMarks } from '../render/orderMarks'
import { Scene } from '../render/scene'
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

export class GameView {
  private sprites = new Map<number, Sprite>()
  private decor = new Map<number, Sprite>() // tileIndex -> dekorace zdroje
  private animState = new Map<number, { sp: AnimatedSprite; anims: Record<string, Texture[]>; current: string; moveTimer: number }>()
  private prevWorld = new Map<number, { x: number; y: number }>()
  private motion = new Map<number, Motion>()
  private time = 0 // herní čas pro procedurální animace (sekání)
  private selected = new Set<number>()
  private artByKind: Record<EntityKind, ArtPiece>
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
    private art: ArtSet,
    private driver: SimDriver,
  ) {
    this.me = driver.me
    this.artByKind = {
      villager: art.villager,
      soldier: art.soldier,
      townCenter: art.townCenter,
      house: art.house,
      barracks: art.barracks,
    }
    scene.decals.addChild(this.selG)
    scene.overlay.addChild(this.markG, this.hpG)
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
    const m = this.map
    const terrain: Record<string, ArtPiece> = {
      grass: this.art.grass,
      grass_dark: this.art.grass_dark,
      dirt: this.art.dirt,
      sand: this.art.sand,
      water: this.art.water,
    }
    for (let gy = 0; gy < m.size; gy++) {
      for (let gx = 0; gx < m.size; gx++) {
        const idx = gy * m.size + gx
        const t = m.tiles[idx]
        const a = terrain[t.terrain]
        const s = new Sprite(a.texture)
        s.anchor.set(a.anchorX, a.anchorY)
        const w = tileToWorld(gx, gy)
        s.position.set(w.x, w.y)
        this.scene.ground.addChild(s)
        const deco = this.decorArt(idx)
        if (deco) {
          const d = this.makeSprite(deco)
          d.position.set(w.x, w.y)
          d.zIndex = depth(gx, gy) * 100 + 1
          this.scene.objects.addChild(d)
          this.decor.set(idx, d)
        }
      }
    }
  }

  private decorArt(idx: number): ArtPiece | null {
    const r = this.map.tiles[idx].resource
    return r === 'wood' ? this.art.tree : r === 'gold' ? this.art.gold : r === 'food' ? this.art.berry : null
  }

  private removeDepletedDecor(): boolean {
    let changed = false
    for (const [idx, s] of this.decor) {
      if (!this.map.tiles[idx].resource) {
        s.destroy()
        this.decor.delete(idx)
        changed = true
      }
    }
    return changed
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

  /** Stojí jednotka u dlaždice se zdrojem? (heuristika pro animaci těžby — funguje i v MP) */
  private nearResource(e: Entity): boolean {
    const gx = Math.round(e.x)
    const gy = Math.round(e.y)
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const t = tileAt(this.map, gx + dx, gy + dy)
        if (t && t.resource && t.amount > 0) return true
      }
    }
    return false
  }

  private makeSprite(a: ArtPiece): Sprite {
    let s: Sprite
    if (a.anims) {
      const as = new AnimatedSprite(a.anims.idle)
      as.animationSpeed = (a.fps ?? 10) / 60
      as.play()
      s = as
    } else {
      s = new Sprite(a.texture)
    }
    s.anchor.set(a.anchorX, a.anchorY)
    if (a.scale) s.scale.set(a.scale)
    return s
  }

  private add(e: Entity): Sprite {
    const art = this.artByKind[e.kind]
    const s = this.makeSprite(art)
    const w = this.worldOf(e)
    s.position.set(w.x, w.y)
    this.scene.objects.addChild(s)
    this.sprites.set(e.id, s)
    if (art.anims && s instanceof AnimatedSprite) {
      this.animState.set(e.id, { sp: s, anims: art.anims, current: 'idle', moveTimer: 0 })
    }
    return s
  }

  private syncSprite(e: Entity, s: Sprite, dt: number): void {
    const w = this.worldOf(e)
    let motion = this.motion.get(e.id)
    if (!motion) this.motion.set(e.id, (motion = new Motion(w.x, w.y)))
    motion.to(w.x, w.y)
    const at = motion.advance(dt)
    s.position.set(at.x, at.y)
    s.zIndex = depth(e.x, e.y) * 100 + (isUnit(e.kind) ? 10 : 5)
    s.alpha = !isUnit(e.kind) && e.buildLeft > 0 ? 0.5 : 1
    s.tint = e.owner === this.me ? 0xffffff : 0xff8a8a

    // přepínání idle/walk (moveTimer překlene mezery mezi snapshoty) + sekání u zdroje
    const st = this.animState.get(e.id)
    if (st) {
      const prev = this.prevWorld.get(e.id)
      if (prev && Math.hypot(w.x - prev.x, w.y - prev.y) > 0.5) st.moveTimer = 15
      else if (st.moveTimer > 0) st.moveTimer--
      const moving = st.moveTimer > 0
      const chopping = !moving && e.kind === 'villager' && this.nearResource(e)
      const want = moving && st.anims.walk ? 'walk' : 'idle'
      if (want !== st.current) {
        st.current = want
        st.sp.textures = st.anims[want]
        st.sp.play()
      }
      // rytmické máchnutí při těžbě: rychlý náklon dopředu, pomalejší návrat; jinak svisle
      if (chopping) {
        const ph = (this.time * 2.4 + e.id * 0.5) % 1
        const chop = ph < 0.32 ? ph / 0.32 : 1 - (ph - 0.32) / 0.68
        st.sp.rotation = chop * 0.27
      } else {
        st.sp.rotation = 0
      }
    }
    this.prevWorld.set(e.id, { x: w.x, y: w.y })
  }

  private reconcile(dt: number): void {
    const alive = new Set<number>()
    for (const e of this.driver.state.entities) {
      alive.add(e.id)
      const s = this.sprites.get(e.id) ?? this.add(e)
      this.syncSprite(e, s, dt)
    }
    for (const [id, s] of this.sprites) {
      if (!alive.has(id)) {
        s.destroy()
        this.sprites.delete(id)
        this.selected.delete(id)
        this.animState.delete(id)
        this.prevWorld.delete(id)
        this.motion.delete(id)
      }
    }
  }

  // ---------- smyčka ----------
  private update(dt: number): void {
    this.driver.tick(dt)
    this.reconcile(dt)
    dt = Math.min(dt, 0.05) // kamera a animace po záseku neskočí
    this.time += dt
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
      const w = this.worldOf(e)
      const rx = isUnit(e.kind) ? 18 : 34 + e.radius * 30
      this.selG.ellipse(w.x, w.y, rx, rx / 2).stroke({ width: 2, color: 0x4cff5a, alpha: 0.9 })
    }
  }

  private drawHealthBars(): void {
    this.hpG.clear()
    for (const e of this.driver.state.entities) {
      if (e.hp >= e.maxHp) continue
      const w = this.worldOf(e)
      const bw = isUnit(e.kind) ? 26 : 44 + e.radius * 24
      const oy = isUnit(e.kind) ? 36 : 70 + e.radius * 24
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
    this.ghost = this.makeSprite(this.artByKind[kind])
    this.ghost.alpha = 0.6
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
    this.ghost.tint = ok ? 0x88ff88 : 0xff7777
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
      const s = this.sprites.get(e.id)
      const mask = this.artByKind[e.kind].mask
      if (!s || !mask || !keep(e)) continue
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
    for (const [idx, s] of this.decor) {
      const mask = this.decorArt(idx)?.mask
      if (mask) targets.push({ id: idx, x: s.x, y: s.y, order: s.zIndex, unit: false, radius: 0, mask })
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
