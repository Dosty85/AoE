import { Container } from 'pixi.js'
import { GameState, isUnit, popCap, popUsed } from '@shared/sim/state'
import { siteFree } from '@shared/sim/step'
import { audio } from '../audio/audio'
import { Hover, Order, hoverOnTile } from '../input/orders'
import { Point } from '../input/picking'
import { clickSelection, idleIds } from '../input/selection'
import { Rect } from '../render/fauna'
import { Ground } from '../render/ground'
import { tileToWorld } from '../render/iso'
import { Life } from '../render/life'
import { Scene } from '../render/scene'
import { Sprites } from '../render/sprites'
import { Undergrowth } from '../render/undergrowth'
import { settings } from '../settings'
import { cursorCss, cursorFor } from '../ui/cursor'
import { Hud } from '../ui/hud'
import { Icons } from '../ui/icons'
import { Minimap } from '../ui/minimap'
import { KIND_TEXT } from '../ui/names'
import { playerColor } from '../ui/players'
import { Alerts } from './alerts'
import { Cleanup } from './cleanup'
import { Commander } from './commander'
import { Controls } from './controls'
import { DecorLayer } from './decor'
import { LocalDriver, SimDriver } from './driver'
import { EntityLayer } from './entities'
import { FireLayer } from './fires'
import { Ghost } from './ghost'
import { Overlays } from './overlays'
import { Picker } from './picker'
import { ShotLayer } from './shots'

const HUD_STEP = 0.1 // s mezi překresleními panelů, změna výběru je překreslí hned

/** Skládá hru dohromady: každý snímek posune simulaci a rozdá stav vrstvám. */
export class GameView {
  private cleanup = new Cleanup()
  private ground: Ground
  private life: Life
  private shots: ShotLayer
  private decor: DecorLayer
  private entities: EntityLayer
  private fires: FireLayer
  private overlays: Overlays
  private picker: Picker
  private ghost: Ghost
  private commander: Commander
  private controls: Controls
  private alerts: Alerts
  private hud: Hud
  private minimap: Minimap

  private me: number
  private time = 0
  private paused = false
  private centered = false
  private hudAge = Infinity
  private hudKey = ''
  private cursor = ''

  constructor(
    private scene: Scene,
    art: Sprites,
    private driver: SimDriver,
    leave: () => void,
  ) {
    const { state, me, settings: match } = driver
    this.me = me
    scene.mapSize = state.map.size

    const litter = new Container() // pařezy, trosky
    this.ground = new Ground(state.map, art)
    const undergrowth = new Undergrowth(state.map, art)
    this.life = new Life(state.map, art)
    scene.ground.addChild(this.ground.mesh, undergrowth.view, this.life.low, litter)
    this.entities = new EntityLayer(art, this.ground, scene.objects, litter, undergrowth, state.map)
    this.fires = new FireLayer(art, this.entities, scene.objects)
    this.shots = new ShotLayer(art, this.entities)
    scene.overlay.addChild(this.shots.view, this.life.high)
    this.decor = new DecorLayer(art, state.map, scene.objects, litter)
    this.overlays = new Overlays(scene, art, this.entities, me, playerColor(match, me))
    this.picker = new Picker(scene, art, state, me, this.entities, this.decor)
    this.ghost = new Ghost(art, scene.objects, me, this.entities.around)
    this.alerts = new Alerts(me)

    const centerOn = (gx: number, gy: number): void => scene.centerOn(gx, gy)
    this.commander = new Commander(driver, {
      refuse: (text) => this.refuse(text),
      confirm: (text, yes, onYes) => this.hud.menu.confirm(text, yes, onYes),
      centerOn,
    })
    this.controls = new Controls(
      scene,
      state,
      me,
      this.picker,
      this.commander,
      {
        key: ({ type }) => {
          if (type === 'pause') this.togglePause()
          else if (type === 'menu') this.hud.menu.showMain()
          else if (this.alerts.last) centerOn(this.alerts.last.x, this.alerts.last.y)
        },
        modalOpen: () => this.hud.menu.open,
        closeModal: () => this.hud.menu.close(),
        ordered: (order, hover, at) => this.markOrder(order, hover, at),
      },
      this.cleanup,
    )
    this.hud = new Hud(new Icons(art, me), match, {
      card: (index, many) => this.commander.runSlot(index, many),
      idle: () => this.commander.selectIdle('villager'),
      pick: (id, shift) => {
        const e = state.entities.find((x) => x.id === id) ?? null
        this.commander.select(clickSelection(state, this.commander.selected, e, shift))
      },
      cancelTrain: (buildingId, index) => driver.command({ type: 'cancelTrain', buildingId, index }),
      canPause: driver instanceof LocalDriver,
      isPaused: () => this.paused,
      pause: () => this.togglePause(),
      resign: () => driver.command({ type: 'resign', player: me }),
      leave,
    })
    this.minimap = new Minimap(state.map, (owner) => playerColor(match, owner), {
      jump: centerOn,
      order: (gx, gy) => {
        const hover = hoverOnTile(state, me, { gx, gy })
        this.markOrder(this.commander.issue(hover), hover, tileToWorld(gx, gy))
      },
      wantsTarget: () => this.commander.attackMoving,
    })
    this.hud.root.append(this.minimap.root)
    this.cleanup.mount(this.hud.root)

    let zoom = settings.get().defaultZoom
    scene.setZoom(zoom)
    this.cleanup.add(
      settings.subscribe(({ defaultZoom }) => {
        if (defaultZoom !== zoom) scene.setZoom((zoom = defaultZoom))
      }),
    )
    this.cleanup.add(audio.attach({ driver, scene, units: art.units, selected: this.commander.selected }))

    const frame = (): void => this.update(scene.app.ticker.deltaMS / 1000)
    scene.app.ticker.add(frame)
    this.cleanup.add(() => scene.app.ticker.remove(frame))
    this.exposeForTests()
  }

  private get state(): GameState {
    return this.driver.state
  }

  /** Na tohle sahají test_*.mjs v kořeni. */
  private exposeForTests(): void {
    ;(window as unknown as { __aoe: unknown }).__aoe = {
      state: this.state,
      me: this.me,
      selectedCount: () => this.commander.selected.size,
      selected: () => [...this.commander.selected],
      player: () => this.state.players[this.me],
      cmd: (c: Parameters<SimDriver['command']>[0]) => this.driver.command(c),
      centerOn: (gx: number, gy: number) => this.scene.centerOn(gx, gy),
      dispose: () => this.dispose(),
    }
  }

  /** Jediná odezva na to, že akce nejde: nedostatek surovin, obsazené místo, není koho vybrat. */
  private refuse(why: string): void {
    this.hud.notify(why)
    audio.play('denied')
  }

  private togglePause(): void {
    if (this.driver instanceof LocalDriver) this.paused = !this.paused
  }

  private update(frame: number): void {
    const simDt = this.paused ? 0 : frame
    if (!this.paused) this.driver.tick(frame)
    this.entities.update(this.state.entities, simDt)
    this.commander.prune()
    const dt = Math.min(frame, 0.05) // kamera a animace po záseku neskočí
    const animDt = Math.min(simDt, dt)
    this.time += animDt
    this.ground.update(this.time)
    const view = this.viewRect()
    this.life.update(animDt, view)
    this.fires.update(this.state.entities, animDt, view)
    this.entities.updateRemains(animDt)
    this.shots.update(this.state, simDt)
    if (this.decor.removeDepleted()) this.minimap.drawTerrain()
    if (!this.centered) this.tryCenter()
    this.controls.moveCamera(dt)
    this.showAlerts()

    this.overlays.drawSelection(this.commander.selection())
    this.updateGhost()
    this.overlays.drawOrders(dt)
    this.overlays.drawHealth(this.state, this.commander.selected)
    this.overlays.drawBox(this.controls.box)
    const w = this.scene.world
    this.minimap.update(this.state.entities, { x: w.x, y: w.y, scale: w.scale.x }, this.scene.app.screen, dt)
    this.updateHud(frame)
    this.updateCursor()
  }

  /** Kus světa, který je právě vidět. */
  private viewRect(): Rect {
    const { world, app } = this.scene
    const at = (x: number, y: number): Point => ({ x: (x - world.x) / world.scale.x, y: (y - world.y) / world.scale.y })
    const [a, b] = [at(0, 0), at(app.screen.width, app.screen.height)]
    return { x0: a.x, y0: a.y, x1: b.x, y1: b.y }
  }

  private showAlerts(): void {
    for (const a of this.alerts.observe(this.state, this.time)) {
      if (a.kind === 'popFull') this.hud.notify('Plná populace, postav dům')
      else if (a.kind === 'built') this.hud.notify(`Hotovo: ${KIND_TEXT[a.building].name}`, false)
      else {
        this.hud.notify('Útočí na tebe! Mezerník tě tam přenese.')
        this.minimap.ping(a.x, a.y)
      }
    }
  }

  private tryCenter(): void {
    const tc = this.state.entities.find((e) => e.owner === this.me && e.kind === 'townCenter')
    if (!tc) return
    this.scene.centerOn(Math.round(tc.x), Math.round(tc.y))
    this.centered = true
  }

  private updateHud(dt: number): void {
    const { commander, state, me } = this
    const player = state.players[me]
    if (!player) return
    const active = commander.attackMoving ? 'attackMove' : commander.placement.kind && `build:${commander.placement.kind}`
    // stisk musí být vidět hned, zbytek stačí desetkrát za sekundu
    const key = `${[...commander.selected]}|${active}|${this.paused}`
    this.hudAge += dt
    if (key === this.hudKey && this.hudAge < HUD_STEP) return
    this.hudKey = key
    this.hudAge = 0
    this.hud.update({
      player,
      pop: popUsed(state, me),
      cap: popCap(state, me),
      idle: idleIds(state, me, 'villager').length,
      selection: commander.selection(),
      card: commander.card(),
      active,
      hint: this.hint(),
      wasd: settings.get().wasd,
    })
  }

  private hint(): string {
    const { attackMoving, placement } = this.commander
    if (attackMoving) return 'Klikni, kam mají jít bojovat. Pravý klik nebo Esc zruší.'
    if (placement.kind) return `${KIND_TEXT[placement.kind].name}: klik postaví, se Shiftem další. Pravý klik nebo Esc zruší.`
    return ''
  }

  private updateGhost(): void {
    const { kind } = this.commander.placement
    this.ghost.show(kind)
    if (!kind || !this.controls.pointer) return
    const tile = this.picker.tileAt(this.controls.pointer)
    this.ghost.update(kind, tile, siteFree(this.state, this.me, kind, tile.gx, tile.gy), this.overlays.ground)
  }

  private markOrder({ kind, commands: [first] }: Order, { enemy, own }: Hover, click: Point): void {
    if (!first) return
    const target = kind === 'attack' ? enemy : kind === 'assist' ? own : null
    if (target) {
      const rx = isUnit(target.kind) ? 30 : 50 + target.radius * 60
      this.overlays.marks.add({ ...tileToWorld(target.x, target.y), rx, kind })
    } else if (first.type === 'gather' || first.type === 'rally') {
      this.overlays.marks.add({ ...tileToWorld(first.gx, first.gy), rx: 40, kind })
    } else {
      this.overlays.marks.add({ ...click, rx: 22, kind })
    }
  }

  /** Kurzor bere příkaz ze stejné funkce jako klik, takže vždy ukazuje, co se stane. */
  private updateCursor(): void {
    const p = this.controls.overMap
    if (!p) return
    const { kind } = this.commander.placement
    const tile = this.picker.tileAt(p)
    const placing = kind && (siteFree(this.state, this.me, kind, tile.gx, tile.gy) ? 'ok' : 'blocked')
    const canOrder = !placing && this.commander.selection().some((e) => isUnit(e.kind))
    const order = placing || !this.commander.selected.size ? 'none' : this.commander.orderFor(this.picker.hoverAt(p)).kind
    const css = cursorCss(
      cursorFor({
        placing,
        canOrder: canOrder || order === 'rally',
        order,
        overOwn: !canOrder && !placing && this.picker.ownAt(p) !== null,
      }),
    )
    if (css === this.cursor) return
    this.cursor = css
    this.scene.app.canvas.style.cursor = css
  }

  /** Zastaví hru a uklidí po ní posluchače i panely. Scénu uklízí ten, kdo ji vytvořil. */
  dispose(): void {
    this.cleanup.run()
    this.ghost.show(null)
    this.overlays.destroy()
    this.ground.mesh.destroy()
    delete (window as { __aoe?: unknown }).__aoe
  }
}
