import { canForm } from '@shared/sim/formation'
import { raidsCome } from '@shared/sim/nature'
import { hasStance } from '@shared/sim/stance'
import { Entity, GameState, entityById, isUnit } from '@shared/sim/state'
import { isLured } from '@shared/sim/wild'
import { NEXT_FARM, gatherAt, isFarm } from '@shared/sim/farm'
import { Command, canQueue, siteKnown } from '@shared/sim/step'
import { CardAction, CardItem, altarCard, commandCard, gatesIn, trainPlan } from '../input/commandCard'
import { bearerFor } from '../input/offering'
import { ControlGroups } from '../input/groups'
import { KeyAction, ViewAction } from '../input/hotkeys'
import { Viewed, stillThere } from '../input/inspect'
import { Hover, Order, resolveAttackGround, resolveAttackMove, resolveGuard, resolveHide, resolveOrder, resolvePatrol } from '../input/orders'
import { Placement } from '../input/placement'
import { IdleWho, demolishPlan, idleIds, nextIdle } from '../input/selection'
import { settings } from '../settings'
import { refusal } from '../ui/newsText'
import { SimDriver } from './driver'
import { insideIds } from './entering'

const MANY = 5 // kusů na jeden klik se Shiftem
const DEAF = 'Jde za krysařem a neposlouchá. Pošli ke krysaři vojáka.'

/** Co hráč od rozhraní potřebuje, když rozkazuje. */
export interface CommanderUi {
  /** Akce teď nejde. */
  refuse(text: string): void
  confirm(text: string, yes: string, onYes: () => void): void
  centerOn(gx: number, gy: number): void
}

/** Rozkaz jednotkám do fronty, ostatní příkazy beze změny. */
const queued = (c: Command): Command => (canQueue(c) ? { ...c, queue: true } : c)

/** Výběr hráče a příkazy, které z něj vzniknou. Neví nic o myši ani o kreslení. */
export class Commander {
  /** Jeden objekt po celou hru, mění se jen obsah. */
  readonly selected = new Set<number>()
  readonly placement = new Placement()
  /** Cizí věc nebo zdroj, který si hráč jen prohlíží. Rozkazy nedostává, proto není ve výběru. */
  viewed: Viewed | null = null
  /** Rozkaz, který dostane cíl dalším levým klikem do mapy. */
  aim: 'attackMove' | 'patrol' | 'guard' | 'garrison' | 'attackGround' | null = null

  private groups = new ControlGroups()
  private page = 0
  private aimed = false // zamířený rozkaz už se Shiftem něco dostal
  private lastIdle: Record<IdleWho, number | null> = { villager: null, military: null }

  constructor(
    private driver: SimDriver,
    private ui: CommanderUi,
  ) {}

  private get state(): GameState {
    return this.driver.state
  }

  selection(): Entity[] {
    return [...this.selected].map((id) => entityById(this.state, id)).filter((e): e is Entity => !!e)
  }

  /** Kdo z výběru poslouchá. */
  private crew(): Entity[] {
    return this.selection().filter((e) => !isLured(e))
  }

  /** Neposlouchá nikdo z výběru? Hráč se dozví proč. */
  private deaf(): boolean {
    const none = this.selected.size > 0 && !this.crew().length
    if (none) this.ui.refuse(DEAF)
    return none
  }

  select(ids: number[]): void {
    this.selected.clear()
    for (const id of ids) this.selected.add(id)
    this.viewed = null
    this.page = 0
    this.stopAiming()
  }

  /** Ukáže cizí věc v panelu. */
  inspect(what: Viewed): void {
    this.select([])
    this.viewed = what
  }

  viewedEntity(): Entity | null {
    return this.viewed && 'id' in this.viewed ? (entityById(this.state, this.viewed.id) ?? null) : null
  }

  /** Mrtví a přemluvení z výběru zmizí a rozdělané míření s nimi. */
  prune(): void {
    const { me } = this.driver
    for (const id of this.selected) if (entityById(this.state, id)?.owner !== me) this.selected.delete(id)
    if (this.viewed && !stillThere(this.state, me, this.viewed)) this.viewed = null
    const joined = this.viewedEntity()
    if (joined?.owner === me) this.select([joined.id])
    if (this.placement.kind && !this.builders().length) this.placement.cancel()
    if (!this.selected.size) this.aim = null
  }

  get aiming(): boolean {
    return this.aim !== null || this.placement.kind !== null
  }

  stopAiming(): void {
    this.aim = null
    this.aimed = false
    this.placement.cancel()
  }

  card(): (CardItem | null)[] {
    const { viewed, state, driver } = this
    const site = viewed && 'site' in viewed && state.seenSites.find((s) => s.id === viewed.site)
    if (site && site.kind === 'altar') return altarCard(state, driver.me, site, viewed.by, driver.settings.mood ?? 'both')
    return commandCard(this.state, this.driver.me, this.selection(), this.page)
  }

  /** Stisk pole v panelu, myší i klávesou. */
  runSlot(index: number, many: boolean): void {
    const item = this.card()[index]
    if (!item) return
    if (this.deaf()) return
    if (item.blocked) return this.ui.refuse(refusal(this.state.players[this.driver.me].civ, item))
    this.run(item.action, many)
  }

  private run(action: CardAction, many: boolean): void {
    switch (action.type) {
      case 'train': {
        for (const buildingId of trainPlan(this.selection(), action.unit, many ? MANY : 1)) {
          this.driver.command({ type: 'train', buildingId, unit: action.unit })
        }
        break
      }
      case 'build':
        this.stopAiming()
        this.placement.start(action.kind)
        break
      case 'research':
        this.driver.command({ type: 'research', buildingId: action.buildingId, tech: action.tech })
        break
      case 'trade':
        for (let i = 0; i < (many ? MANY : 1); i++) {
          this.driver.command({ type: 'trade', player: this.driver.me, goods: action.goods, buy: action.buy })
        }
        break
      case 'offer':
        this.offer(action, many)
        break
      case 'attackMove':
      case 'patrol':
      case 'guard':
      case 'garrison':
      case 'attackGround':
        this.stopAiming()
        this.aim = action.type
        break
      case 'ungarrison':
        this.letOut()
        break
      case 'stance':
        this.driver.command({ type: 'stance', ids: this.selection().filter((e) => hasStance(e.kind)).map((e) => e.id), stance: action.stance })
        break
      case 'formation':
        this.driver.command({ type: 'formation', ids: this.selection().filter((e) => canForm(e.kind)).map((e) => e.id), formation: action.formation })
        break
      case 'bell':
      case 'bellOff':
        this.driver.command({ type: 'bell', player: this.driver.me, on: action.type === 'bell' })
        break
      case 'lock':
      case 'unlock':
        for (const { id } of gatesIn(this.selection())) this.driver.command({ type: 'lock', id, on: action.type === 'lock' })
        break
      case 'stop':
        this.stopAiming()
        this.driver.command({ type: 'stop', ids: this.selection().filter((e) => isUnit(e.kind)).map((e) => e.id) })
        break
      case 'demolish':
        this.demolish()
        break
      case 'page':
        this.page = action.page
    }
  }

  /** Pošle někoho s obětí. Platí se, až když dojde. */
  private offer({ site: id, gift, by }: Extract<CardAction, { type: 'offer' }>, queue: boolean): void {
    const site = this.state.seenSites.find((s) => s.id === id)
    const man = site && bearerFor(this.state, this.driver.me, site, by)
    if (!man) return this.ui.refuse('K obětišti se nikdo pěšky nedostane, převez někoho lodí')
    const c: Command = { type: 'visit', ids: [man.id], targetId: id, gift }
    this.driver.command(queue ? queued(c) : c)
  }

  /** Vypustí posádky všech vybraných budov a vozů. */
  letOut(): void {
    for (const e of this.selection()) if (e.garrison.length) this.driver.command({ type: 'ungarrison', id: e.id })
  }

  /** Vypustí z budovy jen vybrané. */
  letOutOnly(id: number, who: number[]): void {
    this.driver.command({ type: 'ungarrison', id, who })
  }

  runKey(action: Exclude<KeyAction, ViewAction>): void {
    switch (action.type) {
      case 'slot':
        return this.card()[action.index]?.mouseOnly ? undefined : this.runSlot(action.index, action.many)
      case 'group':
        return this.group(action.op, action.n)
      case 'idle':
        return this.selectIdle(action.who)
      case 'townCenter':
        return this.selectTownCenter()
      case 'demolish':
        return this.demolish()
      case 'cancel':
        if (this.aiming) this.stopAiming()
        else this.select([])
    }
  }

  selectIdle(who: IdleWho): void {
    const id = nextIdle(idleIds(this.state, this.driver.me, who), this.lastIdle[who])
    const e = id === null ? undefined : entityById(this.state, id)
    if (!e) return this.ui.refuse(who === 'villager' ? 'Všichni vesničané pracují' : 'Žádný voják nestojí')
    this.lastIdle[who] = e.id
    this.select([e.id])
    this.ui.centerOn(e.x, e.y)
  }

  private selectTownCenter(): void {
    const all = this.state.entities.filter((e) => e.owner === this.driver.me && e.kind === 'townCenter')
    const now = all.findIndex((e) => this.selected.has(e.id))
    const tc = all[(now + 1) % all.length]
    if (!tc) return
    this.select([tc.id])
    this.ui.centerOn(tc.x, tc.y)
  }

  private group(op: 'set' | 'add' | 'recall', n: number): void {
    if (op !== 'recall') {
      if (!this.selected.size) return
      this.groups[op](n, [...this.selected])
      return
    }
    // schovaný ve skupině zůstává, vybrat jde až venku
    const inside = insideIds(this.state)
    const outside = (id: number): boolean => !!entityById(this.state, id)
    const { ids, center } = this.groups.recall(n, performance.now(), (id) => inside.has(id) || outside(id))
    if (!ids.some(outside)) return
    this.select(ids.filter(outside))
    if (!center) return
    const all = this.selection()
    const mid = (k: 'x' | 'y'): number => all.reduce((sum, e) => sum + e[k], 0) / all.length
    this.ui.centerOn(mid('x'), mid('y'))
  }

  private demolish(): void {
    if (this.deaf()) return
    const plan = demolishPlan(this.crew())
    if (!plan) return
    const go = (): void => plan.ids.forEach((id) => this.driver.command({ type: 'demolish', id }))
    if (plan.ask && settings.get().confirmDemolish) this.ui.confirm(plan.ask, 'Ano', go)
    else go()
  }

  /** Příkaz, který by teď vydal klik: při míření levý, jinak pravý. `hide` = drží se Alt. */
  orderFor(hover: Hover, hide = false, queue = false): Order {
    const selection = this.crew()
    if (this.aim === 'attackMove') return resolveAttackMove(this.state, selection, hover)
    if (this.aim === 'attackGround') return resolveAttackGround(this.state, selection, hover, queue)
    if (this.aim === 'patrol') return resolvePatrol(this.state, selection, hover)
    if (this.aim === 'guard') return resolveGuard(selection, hover)
    if (this.aim === 'garrison') return resolveHide(this.state, selection, hover)
    return resolveOrder(this.state, selection, hover, hide, raidsCome(this.driver.settings))
  }

  /** Vydá rozkaz. `queue` = drží se Shift: zařadí se za ostatní a zamířit jde rovnou znovu. */
  issue(hover: Hover, hide = false, queue = false): Order {
    const order = this.orderFor(hover, hide, queue)
    if (this.deaf()) return order
    for (const c of order.commands) this.driver.command(queue ? queued(c) : c)
    this.countFields(order)
    if (order.opens) this.inspect(order.opens)
    if (order.kind === 'none' && order.note) this.ui.refuse(order.note)
    else if (order.kind === 'none' && (hide || this.aim === 'garrison')) this.ui.refuse('Tam se schovat nejde')
    if (order.kind === 'none' && this.aim === 'guard') this.ui.refuse('Doprovodit jde jen vlastní nebo spojenecká jednotka či budova')
    if (order.kind === 'none' && this.aim === 'attackGround') this.ui.refuse('Tak blízko stroj nedostřelí, zamiř dál nebo s ním popojeď')
    if (queue) this.aimed = true
    else this.aim = null
    return order
  }

  /** Na poli pracuje jen jeden. Když jich hráč pošle víc, než je kolem volných polí, má to vědět. */
  private countFields({ commands }: Order): void {
    const c = commands.find((x) => x.type === 'gather')
    const target = c && gatherAt(this.state, this.driver.me, c.gx, c.gy)
    if (!c || target?.farm === undefined) return
    const sent = this.builders().filter((id) => c.ids.includes(id))
    const taken = new Set(this.state.entities.flatMap((e) => (e.goal?.type === 'gather' && !sent.includes(e.id) ? [`${e.goal.gx},${e.goal.gy}`] : [])))
    const free = this.state.entities.filter(
      (f) => isFarm(f) && f.owner === this.driver.me && f.buildLeft <= 0 && !taken.has(`${f.x},${f.y}`) && Math.hypot(f.x - target.gx, f.y - target.gy) <= NEXT_FARM,
    )
    if (sent.length > free.length) this.ui.refuse('Na každém poli pracuje jen jeden, pro další postav nové')
  }

  /** Shift se pustil: kdo s ním už kliknul, ten domířil. */
  shiftUp(): void {
    if (this.aimed) this.aim = null
    this.aimed = false
  }

  place(gx: number, gy: number, keep: boolean): void {
    const { kind } = this.placement
    if (!kind) return
    const { short, tiles } = this.placement.plan(this.state, this.driver.me, { gx, gy })
    const cmd = this.placement.confirm(this.state, this.driver.me, gx, gy, keep, this.builders())
    if (cmd) this.driver.command(keep ? queued(cmd) : cmd)
    else if (tiles.some((t) => !siteKnown(this.state, this.driver.me, kind, t.gx, t.gy))) this.ui.refuse('Tohle místo neznáš, napřed ho prozkoumej')
    else this.ui.refuse(short ? 'Na zeď nejsou suroviny' : 'Tady stavět nejde')
  }

  private builders(): number[] {
    return this.crew()
      .filter((e) => e.kind === 'villager')
      .map((e) => e.id)
  }
}
