import { Entity, GameState, entityById, isUnit } from '@shared/sim/state'
import { CardAction, CardItem, commandCard, trainPlan } from '../input/commandCard'
import { ControlGroups } from '../input/groups'
import { KeyAction, ViewAction } from '../input/hotkeys'
import { Hover, Order, resolveAttackMove, resolveOrder } from '../input/orders'
import { Placement } from '../input/placement'
import { IdleWho, demolishPlan, idleIds, nextIdle } from '../input/selection'
import { settings } from '../settings'
import { SimDriver } from './driver'

const MANY = 5 // kusů na jeden klik se Shiftem

/** Co hráč od rozhraní potřebuje, když rozkazuje. */
export interface CommanderUi {
  /** Akce teď nejde. */
  refuse(text: string): void
  confirm(text: string, yes: string, onYes: () => void): void
  centerOn(gx: number, gy: number): void
}

/** Výběr hráče a příkazy, které z něj vzniknou. Neví nic o myši ani o kreslení. */
export class Commander {
  /** Jeden objekt po celou hru, mění se jen obsah. */
  readonly selected = new Set<number>()
  readonly placement = new Placement()
  /** Další levý klik do mapy zadá útok za pochodu. */
  attackMoving = false

  private groups = new ControlGroups()
  private page = 0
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

  select(ids: number[]): void {
    this.selected.clear()
    for (const id of ids) this.selected.add(id)
    this.page = 0
    this.stopAiming()
  }

  /** Mrtví z výběru zmizí a rozdělané míření s nimi. */
  prune(): void {
    for (const id of this.selected) if (!entityById(this.state, id)) this.selected.delete(id)
    if (this.placement.kind && !this.builders().length) this.placement.cancel()
    if (this.attackMoving && !this.selected.size) this.attackMoving = false
  }

  get aiming(): boolean {
    return this.attackMoving || this.placement.kind !== null
  }

  stopAiming(): void {
    this.attackMoving = false
    this.placement.cancel()
  }

  card(): (CardItem | null)[] {
    return commandCard(this.state, this.driver.me, this.selection(), this.page)
  }

  /** Stisk pole v panelu, myší i klávesou. */
  runSlot(index: number, many: boolean): void {
    const item = this.card()[index]
    if (!item) return
    if (item.blocked) return this.ui.refuse(item.blocked)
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
      case 'attackMove':
        this.stopAiming()
        this.attackMoving = true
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

  runKey(action: Exclude<KeyAction, ViewAction>): void {
    switch (action.type) {
      case 'slot':
        return this.runSlot(action.index, action.many)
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
    const { ids, center } = this.groups.recall(n, performance.now(), (id) => !!entityById(this.state, id))
    if (!ids.length) return
    this.select(ids)
    if (!center) return
    const all = this.selection()
    const mid = (k: 'x' | 'y'): number => all.reduce((sum, e) => sum + e[k], 0) / all.length
    this.ui.centerOn(mid('x'), mid('y'))
  }

  private demolish(): void {
    const plan = demolishPlan(this.selection())
    if (!plan) return
    const go = (): void => plan.ids.forEach((id) => this.driver.command({ type: 'demolish', id }))
    if (plan.ask && settings.get().confirmDemolish) this.ui.confirm(plan.ask, 'Ano', go)
    else go()
  }

  /** Příkaz, který by teď vydal klik: v režimu útoku za pochodu levý, jinak pravý. */
  orderFor(hover: Hover): Order {
    const resolve = this.attackMoving ? resolveAttackMove : resolveOrder
    return resolve(this.state.map, this.selection(), hover)
  }

  issue(hover: Hover): Order {
    const order = this.orderFor(hover)
    for (const c of order.commands) this.driver.command(c)
    this.attackMoving = false
    return order
  }

  place(gx: number, gy: number, keep: boolean): void {
    const cmd = this.placement.confirm(this.state, this.driver.me, gx, gy, keep, this.builders())
    if (cmd) this.driver.command(cmd)
    else this.ui.refuse('Tady stavět nejde')
  }

  private builders(): number[] {
    return this.selection()
      .filter((e) => e.kind === 'villager')
      .map((e) => e.id)
  }
}
