import { MatchSettings } from '@shared/match'
import { Entity, isUnit } from '@shared/sim/state'
import { el, image, resizePool, setImage, setText } from './dom'
import { Icons } from './icons'
import { KIND_TEXT, RESOURCE_TEXT, itemName } from './names'
import { playerColor, playerName } from './players'
import { unitInfo } from './selectionInfo'

const GRID = 40 // portrétů, zbytek se napíše číslem
const QUEUE = 6

export interface SelectionCallbacks {
  pick(id: number, shift: boolean): void
  cancelTrain(buildingId: number, index: number): void
}

function bar(): { root: HTMLElement; set(part: number): void } {
  const fill = el('b')
  const root = el('div', 'bar', fill)
  return {
    root,
    set(part) {
      fill.style.width = `${Math.round(Math.max(0, Math.min(1, part)) * 100)}%`
      root.classList.toggle('low', part < 0.35)
    },
  }
}

/** Kdo je vybraný: jeden podrobně, víc jako mřížka portrétů. */
export class SelectionPanel {
  readonly root = el('div', 'info')
  private portrait = image()
  private name = el('div', 'name')
  private color = el('i')
  private owner = el('span')
  private hp = bar()
  private stats = el('div', 'stats')
  private statsKey = ''
  private queueRow = el('div', 'queue')
  private queueMore = el('span', 'more')
  private queue: { root: HTMLElement; img: HTMLImageElement; bar: ReturnType<typeof bar> }[] = []
  private one = el('div', '')
  private many = el('div', 'many')
  private manyMore = el('span', 'more')
  private cells: { root: HTMLElement; img: HTMLImageElement; bar: ReturnType<typeof bar>; badge: HTMLElement }[] = []
  private shown: Entity[] = []

  constructor(
    private icons: Icons,
    private settings: MatchSettings | null,
    private cb: SelectionCallbacks,
  ) {
    const owner = el('div', 'owner', this.color, this.owner)
    const facts = el('div', 'facts', this.name, owner, this.hp.root, this.stats)
    this.one.append(el('div', 'one', el('div', 'portrait plate', this.portrait), facts), this.queueRow)
    this.root.append(this.one, this.many)
  }

  update(selection: Entity[]): void {
    this.shown = selection
    this.one.hidden = selection.length !== 1
    this.many.hidden = selection.length < 2
    if (selection.length === 1) this.showOne(selection[0])
    else if (selection.length) this.showMany(selection)
  }

  private showOne(e: Entity): void {
    const info = unitInfo(e)
    setImage(this.portrait, this.icons.src(e.kind))
    setText(this.name, info.name)
    setText(this.owner, playerName(this.settings, e.owner))
    this.color.style.background = playerColor(this.settings, e.owner)
    this.hp.set(info.hp / info.maxHp)
    this.showStats(info)
    this.showQueue(e)
  }

  private showStats(info: ReturnType<typeof unitInfo>): void {
    const key = JSON.stringify(info)
    if (key === this.statsKey) return
    this.statsKey = key
    const pair = (label: string, value: string): HTMLElement => el('span', '', `${label} `, el('b', '', value))
    const rows = [pair('Zdraví', `${info.hp}/${info.maxHp}`), ...info.stats.map((s) => pair(s.label, s.value))]
    if (info.load) {
      const load = el('span', 'load', 'Nese ', el('b', '', String(info.load.amount)), this.icons.resource(info.load.kind))
      load.title = RESOURCE_TEXT[info.load.kind]
      rows.push(load)
    }
    if (info.note) rows.push(el('span', '', info.note))
    this.stats.replaceChildren(...rows)
  }

  private showQueue(e: Entity): void {
    this.queueRow.hidden = e.queue.length === 0
    resizePool(this.queue, this.queueRow, Math.min(QUEUE, e.queue.length), (i) => {
      const b = bar()
      const img = image()
      const root = el('button', 'plate', img, b.root)
      root.onclick = () => this.cb.cancelTrain(this.shown[0].id, i)
      return { root, img, bar: b }
    })
    e.queue.slice(0, QUEUE).forEach((item, i) => {
      const cell = this.queue[i]
      setImage(cell.img, this.icons.src(item.kind))
      cell.root.title = `${itemName(item.kind)}: klik zruší výcvik`
      cell.bar.root.hidden = i > 0
      if (i === 0) cell.bar.set(1 - item.left / item.total)
      cell.bar.root.classList.remove('low')
    })
    setText(this.queueMore, e.queue.length > QUEUE ? `+${e.queue.length - QUEUE}` : '')
    if (this.queueRow.lastChild !== this.queueMore) this.queueRow.append(this.queueMore)
  }

  private showMany(selection: Entity[]): void {
    const over = selection.length > GRID
    const n = over ? GRID - 1 : selection.length
    resizePool(this.cells, this.many, n, (i) => {
      const b = bar()
      const img = image()
      const badge = el('span', 'badge')
      const root = el('button', 'plate', img, badge, b.root)
      root.onclick = (ev) => this.cb.pick(this.shown[i].id, ev.shiftKey)
      return { root, img, bar: b, badge }
    })
    selection.slice(0, n).forEach((e, i) => {
      const cell = this.cells[i]
      setImage(cell.img, this.icons.src(e.kind))
      cell.root.title = KIND_TEXT[e.kind].name
      cell.bar.set(e.hp / e.maxHp)
      setText(cell.badge, !isUnit(e.kind) && e.queue.length ? String(e.queue.length) : '')
    })
    setText(this.manyMore, over ? `+${selection.length - n}` : '')
    if (this.many.lastChild !== this.manyMore) this.many.append(this.manyMore)
  }
}
