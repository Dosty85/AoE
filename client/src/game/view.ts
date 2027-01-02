import { SIM_HZ } from '@shared/constants'
import { Container } from 'pixi.js'
import { rateOf } from '@shared/match'
import { godOf } from '@shared/sim/legends/altar'
import type { SeenSite } from '@shared/sim/legends/sites'
import { fogLook } from '@shared/sim/nature/fog'
import { canSee, isExplored } from '@shared/sim/sight'
import { isFarm } from '@shared/sim/farm'
import { GameState, News, footprintDist, isUnit, popCap, popUsed } from '@shared/sim/state'
import { tileAt } from '@shared/types'
import { audio } from '../audio/audio'
import { Hover, Order, gatherSource, hoverOnTile, markOf } from '../input/orders'
import { onTheWay } from '../input/offering'
import { Point } from '../input/picking'
import { SitePlan, isLine } from '../input/placement'
import { clickSelection, crewOf, idleIds } from '../input/selection'
import { Rect } from '../render/fauna'
import { FogLayer } from '../render/fog'
import { FogLevels } from '../render/fogLevels'
import { Ground } from '../render/ground'
import { tileToWorld } from '../render/iso'
import { Life } from '../render/life'
import { OrderMark } from '../render/orderMarks'
import { Scene } from '../render/scene'
import { Sprites } from '../render/sprites'
import { Undergrowth } from '../render/undergrowth'
import { burningTrees, skyEvents } from '../render/weather'
import { settings } from '../settings'
import { cursorCss, cursorFor } from '../ui/cursor'
import { DiplomacyPanel } from '../ui/diplomacyPanel'
import { CensusPanel } from '../ui/censusPanel'
import { Hud } from '../ui/hud'
import { Icons } from '../ui/icons'
import { Minimap } from '../ui/minimap'
import { KIND_TEXT, RESOURCE_OF, TECH_TEXT } from '../ui/names'
import { ageState, altarNotes, attackText, blessingState, fireText, newsLine, newsText, wonderText } from '../ui/newsText'
import { entityColor, playerColor } from '../ui/players'
import type { ViewedModel } from '../ui/selectionPanel'
import { Alerts, pings } from './alerts'
import { Cleanup } from './cleanup'
import { Coach } from './coach'
import { Commander } from './commander'
import { Controls } from './controls'
import { DecorLayer } from './decor'
import { GiantLayer } from './giant'
import { GiftLayer } from './gifts'
import { LocalDriver, SimDriver } from './driver'
import { EntityLayer } from './entities'
import { FireLayer } from './fires'
import { Ghost } from './ghost'
import { OutlineLayer } from './outline'
import { KrakenLayer } from './kraken'
import { NatureLayer } from './nature'
import { Overlays, footprint } from './overlays'
import { Picker } from './picker'
import { RelicLayer } from './relics'
import type { SessionEvents } from './session'
import { ShotLayer } from './shots'
import { SightLayer } from './sightLayer'
import { SiteLayer } from './sites'
import { TornadoLayer } from './tornado'

const HUD_STEP = 0.1 // s mezi překresleními panelů, změna výběru je překreslí hned

/** Skládá hru dohromady: každý snímek posune simulaci a rozdá stav vrstvám. */
export class GameView {
  private cleanup = new Cleanup()
  private levels: FogLevels
  private fog: FogLayer
  private ground: Ground
  private life: Life
  private shots: ShotLayer
  private decor: DecorLayer
  private entities: EntityLayer
  private fires: FireLayer
  private relics: RelicLayer
  private nature: NatureLayer
  private kraken: KrakenLayer
  private tornado: TornadoLayer
  private giant: GiantLayer
  private piles: RelicLayer
  private gifts: GiftLayer
  private sites: SiteLayer
  private sights: SightLayer
  private outline: OutlineLayer
  private overlays: Overlays
  private picker: Picker
  private ghost: Ghost
  private commander: Commander
  private controls: Controls
  private alerts: Alerts
  /** Co by teď postavil klik. */
  private site: SitePlan | null = null
  private hud: Hud
  private minimap: Minimap
  private census: CensusPanel
  private diplomacy: DiplomacyPanel
  private coach: Coach | null = null // jen proti počítači

  private me: number
  private time = 0
  private reading = false // otevřený přehled národů, hra proti počítači zatím stojí
  private centered = false
  private hudAge = Infinity
  private hudKey = ''
  private cursor = ''
  private note = '' // co by udělal klik na místo nebo pocestného pod kurzorem

  constructor(
    private scene: Scene,
    art: Sprites,
    private driver: SimDriver,
    private on: Pick<SessionEvents, 'leave' | 'news' | 'civs'>,
  ) {
    const { state, me, settings: match } = driver
    this.me = me
    scene.mapSize = state.map.size

    const litter = new Container() // pařezy, trosky
    this.ground = new Ground(state.map, art)
    const undergrowth = new Undergrowth(state.map, art)
    this.levels = new FogLevels(state, me)
    this.fog = new FogLayer(this.levels)
    this.life = new Life(state.map, art, this.levels)
    scene.ground.addChild(this.ground.mesh, undergrowth.view, this.life.low, litter, this.fog.mesh)
    this.entities = new EntityLayer(art, this.ground, scene.objects, litter, undergrowth, state.map, this.levels)
    this.fires = new FireLayer(art, this.entities, scene.objects)
    this.relics = new RelicLayer(art, scene.objects, this.levels)
    this.nature = new NatureLayer(scene, art, state.map, this.fog, fogLook(match.mapType))
    this.kraken = new KrakenLayer(scene, art, this.entities, this.levels)
    this.tornado = new TornadoLayer(scene, state.map, this.levels)
    this.giant = new GiantLayer(scene, art, this.entities, state.map)
    this.piles = new RelicLayer(art, scene.objects, this.levels, 'goldPile')
    this.gifts = new GiftLayer(art, scene.objects, scene.overlay, this.levels)
    this.sites = new SiteLayer(art, scene.objects, this.levels, godOf(match.mapType))
    this.shots = new ShotLayer(art, this.entities)
    scene.overlay.addChild(this.shots.view, this.life.high)
    this.sights = new SightLayer(art, scene.objects, scene.overlay, this.levels, fogLook(match.mapType), !!match.legends)
    this.decor = new DecorLayer(art, state.map, scene.objects, litter)
    if (this.levels.on) this.decor.shade(this.levels)
    this.outline = new OutlineLayer(scene, art, this.entities, this.decor, me)
    this.overlays = new Overlays(scene, art, this.entities, me, playerColor(match, me))
    this.picker = new Picker(scene, art, state, me, this.entities, this.decor, this.sites)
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
          else if (type === 'help') this.hud.menu.showHelp()
          else if (type === 'civs') this.showCivs()
          else if (type === 'diplomacy') this.diplomacy.toggle()
          else if (this.alerts.last) centerOn(this.alerts.last.x, this.alerts.last.y)
        },
        modalOpen: () => this.hud.menu.open || this.reading,
        closeModal: () => this.hud.menu.close(),
        ordered: (order, hover, at) => this.markOrder(order, hover, at),
      },
      this.cleanup,
    )
    const icons = new Icons(art, me)
    this.hud = new Hud(icons, match, {
      card: (index, many) => this.commander.runSlot(index, many),
      idle: () => this.commander.selectIdle('villager'),
      pick: (id, shift) => {
        const e = state.entities.find((x) => x.id === id) ?? null
        this.commander.select(clickSelection(state, this.commander.selected, e, shift))
      },
      pickMany: (ids) => this.commander.select(ids),
      letOut: (id, who) => this.commander.letOutOnly(id, who),
      age: () => {
        const at = ageState(state, me).next?.at
        if (at === undefined) this.commander.runKey({ type: 'townCenter' })
        else this.commander.select([at])
      },
      cancelTrain: (buildingId, index) => driver.command({ type: 'cancelTrain', buildingId, index }),
      civs: () => this.showCivs(),
      paused: () => driver.paused,
      pause: () => this.togglePause(),
      resign: () => driver.command({ type: 'resign', player: me }),
      leave: () => on.leave(),
    })
    this.minimap = new Minimap(state.map, this.levels, (e) => entityColor(match, e), {
      jump: centerOn,
      order: (gx, gy, queue) => {
        const hover = hoverOnTile(state, me, { gx, gy })
        this.markOrder(this.commander.issue(hover, false, queue), hover, tileToWorld(gx, gy))
      },
      wantsTarget: () => this.commander.aim !== null,
    })
    this.diplomacy = new DiplomacyPanel(state, match, me, icons, !(driver instanceof LocalDriver), {
      command: (c) => driver.command(c),
      confirm: (text, yes, onYes) => this.hud.menu.confirm(text, yes, onYes),
      refuse: (why) => this.refuse(why),
    })
    this.minimap.root.prepend(this.diplomacy.scores, this.diplomacy.bar)
    this.census = new CensusPanel(icons)
    this.minimap.root.append(this.census.box, this.census.button)
    this.hud.root.append(this.minimap.root)
    this.hud.menu.root.before(this.diplomacy.root)
    if (driver instanceof LocalDriver) {
      this.coach = new Coach(state, me, (slot) => this.hud.card.keyOf(slot), () => this.hud.notify('Průvodce je vypnutý. Zapneš ho v nastavení.', false))
      this.minimap.root.before(this.coach.root)
    }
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
      /** Celá místní hra i s tím, co je v mlze. Po síti není. */
      world: this.driver instanceof LocalDriver ? this.driver.world : undefined,
      me: this.me,
      selectedCount: () => this.commander.selected.size,
      selected: () => [...this.commander.selected],
      player: () => this.state.players[this.me],
      cmd: (c: Parameters<SimDriver['command']>[0]) => this.driver.command(c),
      centerOn: (gx: number, gy: number) => this.scene.centerOn(gx, gy),
      /** Které výjevy z legend jsou zrovna vidět. */
      sights: () => this.sights.drawn(),
      /** Přetočí místní hru dopředu. */
      skip: (seconds: number) => {
        if (this.driver instanceof LocalDriver) for (let t = 0; t < seconds; t += 0.25) this.driver.tick(0.25)
      },
      dispose: () => this.dispose(),
    }
  }

  /** Jediná odezva na to, že akce nejde: nedostatek surovin, obsazené místo, není koho vybrat. */
  private refuse(why: string): void {
    this.hud.notify(why)
    audio.play('denied')
  }

  private togglePause(): void {
    const { driver, state, me } = this
    if (!(driver instanceof LocalDriver) && state.players[me]?.out) return this.refuse('Pozastavit hru může jen ten, kdo ještě hraje')
    driver.pause(driver.paused === null)
  }

  private showCivs(): void {
    this.reading = true
    this.on.civs(() => (this.reading = false))
  }

  private update(frame: number): void {
    const stopped = this.driver.paused !== null || ((this.reading || this.hud.menu.open) && this.driver instanceof LocalDriver)
    const rate = rateOf(this.driver.settings)
    const simDt = stopped ? 0 : frame * rate // animace a dojezdy mezi kroky plynou s hrou
    if (!stopped) this.driver.tick(frame)
    if (this.levels.update(frame)) this.decor.shade(this.levels)
    this.fog.update()
    this.entities.update(this.state.entities, simDt)
    this.relics.update(this.state.relics)
    this.piles.update(this.state.items.filter((i) => i.kind === 'gold'))
    this.sites.update(this.state.seenSites, this.state.entities)
    this.kraken.update(this.state, simDt)
    this.commander.prune()
    const dt = Math.min(frame, 0.05) // kamera a animace po záseku neskočí
    const animDt = Math.min(simDt, dt * rate)
    this.time += animDt
    this.ground.update(this.time)
    const view = this.viewRect()
    this.life.update(animDt, view)
    this.decor.animate(this.time)
    // jak hoří budova, kterou si jen pamatuju, nevím
    this.fires.update(this.levels.on ? this.state.entities.filter((e) => canSee(this.state, this.me, e)) : this.state.entities, this.decor.spritesOf(burningTrees(skyEvents(this.state), this.state.map)), this.state.tick, animDt, view)
    this.entities.updateRemains(animDt)
    this.shots.update(this.state, simDt)
    if (this.decor.update()) {
      if (this.levels.on) this.decor.shade(this.levels)
      this.minimap.drawTerrain()
    }
    if (!this.centered) this.tryCenter()
    this.controls.moveCamera(dt)
    this.outline.update(this.state, this.viewRect())
    this.nature.update(this.state, animDt, this.viewRect())
    this.tornado.update(this.state, animDt)
    this.gifts.update(this.state)
    this.giant.update(this.state, simDt, view)
    this.sights.update(this.state, animDt, view)
    this.showAlerts()

    const selection = this.commander.selection()
    this.overlays.drawSelection(selection)
    if (this.controls.queue) this.overlays.drawRoutes(this.state, selection)
    const { viewed } = this.commander
    const seen = this.commander.viewedEntity()
    const { size } = this.state.map
    this.overlays.drawViewed(this.state, seen, viewed && 'tile' in viewed ? { x: viewed.tile % size, y: Math.floor(viewed.tile / size) } : null)
    const site = this.viewedSite()
    if (site) this.overlays.drawSite(site)
    this.overlays.drawCarriers(this.state)
    this.overlays.drawSword(this.state, this.time)
    this.overlays.drawBlessing(this.state, this.time)
    this.overlays.drawRaiders(this.state)
    this.overlays.drawLocks(this.state)
    const pointed = this.coach?.target
    if (pointed) this.overlays.drawPointer(pointed, this.time, this.viewRect())
    this.drawItems()
    this.updateGhost()
    this.overlays.drawOrders(dt)
    this.overlays.drawHealth(this.state, this.commander.selected, seen)
    this.overlays.drawBox(this.controls.box)
    const w = this.scene.world
    this.minimap.update(this.state.entities, this.state.relics, this.state.seenSites, skyEvents(this.state), { x: w.x, y: w.y, scale: w.scale.x }, this.scene.app.screen, dt)
    this.updateHud(frame)
    this.updateCursor()
  }

  /** Kroužek pod věcmi na zemi a kulička. Hromádka zlata má obrázek. */
  private drawItems(): void {
    for (const { kind, x, y } of this.state.items) {
      const w = tileToWorld(x, y)
      this.overlays.ground.ellipse(w.x, w.y, 24, 12).stroke({ width: 2, color: 0xffd24a, alpha: 0.5 + 0.4 * Math.sin(this.time * 5) })
      if (kind !== 'marble') continue
      this.overlays.ground.circle(w.x, w.y - 8, 9).fill(0x9fe3ff).stroke({ width: 2, color: 0x1d1209 })
      this.overlays.ground.circle(w.x - 3, w.y - 11, 3).fill(0xffffff)
    }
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
      else if (a.kind === 'fire') this.hud.notify(fireText(a.building))
      else if (a.kind === 'built') this.hud.notify(`Hotovo: ${KIND_TEXT[a.building].name}`, false)
      else if (a.kind === 'tech') this.hud.notify(`Vyzkoumáno: ${TECH_TEXT[a.tech].name}`, false)
      else if (a.kind === 'news') {
        this.tell(a.news)
        if (a.news.x !== undefined && a.news.y !== undefined && pings(a.news)) this.minimap.ping(a.news.x, a.news.y)
      } else {
        this.hud.notify(attackText(a.target, a.beast, a.raid))
        if (!a.beast) this.coach?.attacked()
        this.minimap.ping(a.x, a.y)
      }
    }
  }

  /** Každá zpráva jde do rozhovoru, důležité i nahoru. Ozve se sama, viz audio/news.ts. */
  private tell(news: News): void {
    const told = newsText(news, this.state, this.me, this.driver.settings)
    if (!told) return
    const text = newsLine(told)
    // tyhle dvě píše do rozhovoru sám server
    if (this.driver instanceof LocalDriver || (news.kind !== 'derby' && news.kind !== 'resigned')) this.on.news(text)
    if (told.big) this.hud.announce(told.title, told.text, told.bad)
    else if (told.bad || !told.quiet) this.hud.notify(text, told.bad)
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
    const active = commander.aim ?? (commander.placement.kind && `build:${commander.placement.kind}`)
    // stisk musí být vidět hned, zbytek stačí desetkrát za sekundu
    const { viewed } = commander
    const key = `${[...commander.selected]}|${JSON.stringify(viewed)}|${active}|${this.driver.paused}|${settings.get().statsMode}`
    this.hudAge += dt
    if (key === this.hudKey && this.hudAge < HUD_STEP) return
    this.hudKey = key
    this.hudAge = 0
    this.diplomacy.update()
    this.census.update(state, me)
    const card = commander.card()
    const selection = commander.selection()
    this.hud.update({
      state,
      player,
      crew: crewOf(state, me),
      time: Math.floor(state.tick / SIM_HZ),
      age: ageState(state, me),
      wonder: wonderText(state, me, this.driver.settings),
      blessing: blessingState(state, me),
      pop: popUsed(state, me),
      cap: popCap(state, me),
      idle: idleIds(state, me, 'villager').length,
      selection,
      viewed: this.viewedModel(),
      card,
      active,
      pointed: this.coach?.update(selection, card, active) ?? null,
      hint: this.hint(),
      wasd: settings.get().wasd,
    })
  }

  private viewedModel(): ViewedModel {
    const { viewed } = this.commander
    if (viewed && 'tile' in viewed) return { ...viewed, picture: this.decor.resources.get(viewed.tile)?.name ?? '' }
    const site = this.viewedSite()
    if (!site) return this.commander.viewedEntity()
    const awake = site.kind === 'lair' && this.state.entities.some((e) => e.kind === 'san' && !e.neutral)
    const notes = site.kind === 'altar' ? altarNotes(this.state, this.me, site, onTheWay(this.state, this.me, site)) : undefined
    return { legend: site.kind, taken: site.taken, awake, numb: site.numb, notes }
  }

  private viewedSite(): SeenSite | undefined {
    const { viewed } = this.commander
    return viewed && 'site' in viewed ? this.state.seenSites.find((s) => s.id === viewed.site) : undefined
  }

  private hint(): string {
    const { aim, placement } = this.commander
    if (aim === 'attackMove') return 'Klikni, kam mají jít bojovat. Pravý klik nebo Esc zruší.'
    if (aim === 'patrol') return 'Klikni, kam až mají hlídat. Pravý klik nebo Esc zruší.'
    if (aim === 'guard') return 'Klikni na jednotku nebo budovu, kterou mají doprovázet. Pravý klik nebo Esc zruší.'
    if (aim === 'attackGround') return 'Klikni na místo, na které mají střílet. Pravý klik nebo Esc zruší.'
    if (aim === 'garrison') return 'Klikni na budovu, beranidlo nebo šalinu, kam se mají schovat. Pravý klik nebo Esc zruší.'
    if (placement.kind && isLine(placement.kind)) return this.wallHint(KIND_TEXT[placement.kind].name)
    if (placement.kind) return `${KIND_TEXT[placement.kind].name}: klik postaví, se Shiftem další. Pravý klik nebo Esc zruší.`
    return this.note
  }

  private wallHint(name: string): string {
    if (!this.commander.placement.from || !this.site) return `${name}: táhni myší odkud kam, se Shiftem další. Pravý klik nebo Esc zruší.`
    const { count, short, cost } = this.site
    const price = (Object.entries(cost) as [keyof typeof RESOURCE_OF, number][]).map(([k, n]) => `${n} ${RESOURCE_OF[k]}`).join(', ')
    return `${name}, dílků: ${count}, cena ${price || 'nic'}${short ? `. Na dalších ${short} nejsou suroviny` : ''}`
  }

  private updateGhost(): void {
    const { placement } = this.commander
    const { kind } = placement
    this.ghost.show(kind)
    this.site = null
    if (!kind || !this.controls.pointer) return
    const at = this.picker.tileAt(this.controls.pointer)
    this.site = placement.plan(this.state, this.me, at)
    const last = this.site.tiles.at(-1) ?? { ...at, ok: false }
    for (const t of this.site.tiles) {
      if (t === last) continue
      footprint(this.overlays.ground, t.gx, t.gy, 0).fill({ color: t.ok ? 0x4cff5a : 0xff3322, alpha: 0.35 })
    }
    this.ghost.update(kind, last, last.ok, this.overlays.ground)
  }

  private markOrder({ kind: deed, commands: [first] }: Order, { enemy, own, ally, stranger }: Hover, click: Point): void {
    if (!first) return
    const kind = markOf(deed)
    const helped = first.type === 'assist' ? first.buildingId : first.type === 'garrison' ? first.targetId : null
    const met = first.type === 'visit' || first.type === 'guard' ? stranger : null
    const target = met ?? (kind === 'attack' && deed !== 'attackGround' ? enemy : ([own, ally].find((e) => e?.id === helped) ?? null))
    const base = target && !isUnit(target.kind) ? { gx: target.x, gy: target.y, radius: target.radius, axis: target.axis } : undefined
    const spot = !target && (first.type === 'gather' || first.type === 'rally') ? this.markArea(first.gx, first.gy) : undefined
    const area = kind === 'attack' ? undefined : (base ?? spot)
    if (target) {
      const rx = isUnit(target.kind) ? 30 : 50 + target.radius * 60
      this.overlays.marks.add({ ...tileToWorld(target.x, target.y), rx, kind, area })
    } else if (first.type === 'gather' || first.type === 'rally') {
      this.overlays.marks.add({ ...tileToWorld(first.gx, first.gy), rx: 40, kind, area })
    } else {
      this.overlays.marks.add({ ...click, rx: 22, kind })
    }
  }

  private markArea(gx: number, gy: number): OrderMark['area'] {
    if (!isExplored(this.state, this.me, gx, gy)) return
    const farm = this.state.entities.find((e) => isFarm(e) && footprintDist(e, gx, gy) === 0)
    if (farm) return { gx: farm.x, gy: farm.y, radius: farm.radius }
    return tileAt(this.state.map, gx, gy)?.resource ? { gx, gy, radius: 0 } : undefined
  }

  /** Kurzor i poznámka u pocestného berou příkaz ze stejné funkce jako klik, takže vždy ukazuje, co se stane. */
  private updateCursor(): void {
    const p = this.controls.overMap
    this.note = ''
    if (!p) return
    const { kind } = this.commander.placement
    const placing = kind && (this.site?.count ? 'ok' : 'blocked')
    const canOrder = !placing && this.commander.selection().some((e) => isUnit(e.kind))
    const order = placing || !this.commander.selected.size ? null : this.commander.orderFor(this.picker.hoverAt(p), this.controls.hide)
    this.note = order?.note ?? ''
    const css = cursorCss(
      cursorFor({
        placing,
        canOrder: canOrder || order?.kind === 'rally',
        order: order?.kind ?? 'none',
        source: order ? gatherSource(this.state, order) : undefined,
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
    this.outline.destroy()
    this.nature.destroy()
    this.kraken.destroy()
    this.tornado.destroy()
    this.giant.destroy()
    this.gifts.destroy()
    this.sights.destroy()
    this.ground.mesh.destroy()
    this.fog.destroy()
    delete (window as { __aoe?: unknown }).__aoe
  }
}
