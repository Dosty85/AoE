import { MatchSettings } from '@shared/match'
import { Entity, GameState, isUnit } from '@shared/sim/state'
import { defFor } from '@shared/sim/stats'
import { groupKinds } from '../input/selection'
import { el, image, resizePool, setImage, setText } from './dom'
import { Icons } from './icons'
import { KIND_TEXT, RESOURCE_TEXT, itemName } from './names'
import { playerColor, playerName } from './players'
import { unitInfo } from './selectionInfo'

const GRID = 40 // portrétů, zbytek se napíše číslem
const QUEUE = 6
const QUEUE_SHORT = 3 // když je v řádku i posádka

export interface SelectionCallbacks {
  pick(id: number, shift: boolean): void
  pickMany(ids: number[]): void
  letOut(): void
  cancelTrain(buildingId: number, index: number): void
}

/** Obrázek, nebo jméno, když obrázek není. */
function face(): { nodes: HTMLElement[]; show(src: string, name: string): void } {
  const img = image()
  const word = el('span', 'word')
  return {
    nodes: [img, word],
    show(src, name) {
      img.hidden = !src
      word.hidden = !!src
      if (src) setImage(img, src)
      setText(word, name)
    },
  }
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
  private portrait = face()
  private name = el('div', 'name')
  private color = el('i')
  private owner = el('span')
  private hp = bar()
  private stats = el('div', 'stats')
  private statsKey = ''
  private queueRow = el('div', 'queue')
  private queueMore = el('span', 'more')
  private queue: { root: HTMLElement; face: ReturnType<typeof face>; bar: ReturnType<typeof bar> }[] = []
  private crew = el('div', 'crew')
  private crewKey = ''
  private kinds = el('div', 'kinds')
  private kindCells: { root: HTMLElement; face: ReturnType<typeof face>; bar: ReturnType<typeof bar>; count: HTMLElement }[] = []
  private one = el('div', '')
  private many = el('div', 'many')
  private manyMore = el('span', 'more')
  private cells: { root: HTMLElement; face: ReturnType<typeof face>; bar: ReturnType<typeof bar>; badge: HTMLElement }[] = []
  private shown: Entity[] = []

  constructor(
    private icons: Icons,
    private settings: MatchSettings | null,
    private cb: SelectionCallbacks,
  ) {
    const owner = el('div', 'owner', this.color, this.owner)
    const facts = el('div', 'facts', this.name, owner, this.hp.root, this.stats)
    this.one.append(el('div', 'one', el('div', 'portrait plate', ...this.portrait.nodes), facts), el('div', 'work', this.queueRow, this.crew))
    this.root.append(this.one, this.many, this.kinds)
  }

  update(state: GameState, selection: Entity[]): void {
    this.shown = selection
    this.one.hidden = selection.length !== 1
    const mixed = selection.some((e) => e.kind !== selection[0].kind)
    this.many.hidden = selection.length < 2 || mixed
    this.kinds.hidden = !mixed
    if (selection.length === 1) this.showOne(state, selection[0])
    else if (mixed) this.showKinds(selection)
    else if (selection.length) this.showMany(selection)
  }

  private showOne(state: GameState, e: Entity): void {
    const info = unitInfo(state, e)
    this.portrait.show(this.icons.src(e.kind), info.name)
    setText(this.name, info.name)
    setText(this.owner, playerName(this.settings, e.owner))
    this.color.style.background = playerColor(this.settings, e.owner)
    this.hp.set(info.hp / info.maxHp)
    this.showStats(info)
    this.showQueue(e)
    this.showCrew(e, defFor(state, e).garrison)
  }

  private showStats(info: ReturnType<typeof unitInfo>): void {
    const key = JSON.stringify(info)
    if (key === this.statsKey) return
    this.statsKey = key
    const pair = (label: string, value: string): HTMLElement => el('span', '', `${label} `, el('b', '', value))
    const rows = [pair('Zdraví', `${info.hp}/${info.maxHp}`), ...info.stats.map((s) => pair(s.label, s.value))]
    if (info.load) {
      const load = el('span', 'load', 'Nese ', el('b', '', `${info.load.amount}/${info.load.max}`), this.icons.resource(info.load.kind))
      load.title = RESOURCE_TEXT[info.load.kind]
      rows.push(load)
    }
    rows.push(...info.notes.map((n) => el('span', 'doing', n)))
    this.stats.replaceChildren(...rows)
  }

  /** Kdo je schovaný uvnitř, po druzích. */
  private showCrew(e: Entity, room: number): void {
    this.crew.hidden = e.garrison.length === 0
    const groups = groupKinds(e.garrison)
    const key = `${e.id}|${room}|${groups.map((g) => `${g.kind}${g.ids.length}`)}`
    if (this.crew.hidden || key === this.crewKey) return
    this.crewKey = key
    const cells = groups.map((g) => {
      const f = face()
      f.show(this.icons.src(g.kind), KIND_TEXT[g.kind].name)
      const b = el('button', 'plate', ...f.nodes, el('span', 'badge', String(g.ids.length)))
      b.title = `${KIND_TEXT[g.kind].name}: ${g.ids.length}. Klik vypustí všechny ven.`
      b.onclick = () => this.cb.letOut()
      return b
    })
    this.crew.replaceChildren(el('span', 'more', `Uvnitř ${e.garrison.length}/${room}`), ...cells)
  }

  /** Smíšený výběr: jeden obrázek na druh, klik vybere jen je, se Shiftem je odebere. */
  private showKinds(selection: Entity[]): void {
    const groups = groupKinds(selection)
    resizePool(this.kindCells, this.kinds, groups.length, (i) => {
      const f = face()
      const b = bar()
      const count = el('span', 'badge')
      const root = el('button', 'plate', ...f.nodes, count, b.root)
      root.onclick = (ev) => {
        const { kind } = groupKinds(this.shown)[i]
        this.cb.pickMany(this.shown.filter((e) => (e.kind === kind) !== ev.shiftKey).map((e) => e.id))
      }
      return { root, face: f, bar: b, count }
    })
    groups.forEach((g, i) => {
      const cell = this.kindCells[i]
      const { name } = KIND_TEXT[g.kind]
      cell.face.show(this.icons.src(g.kind), name)
      cell.root.title = `${name}: klik vybere jen je, se Shiftem je odebere`
      cell.bar.set(g.health)
      setText(cell.count, String(g.ids.length))
    })
  }

  private showQueue(e: Entity): void {
    const max = e.garrison.length ? QUEUE_SHORT : QUEUE
    this.queueRow.hidden = e.queue.length === 0
    resizePool(this.queue, this.queueRow, Math.min(max, e.queue.length), (i) => {
      const b = bar()
      const f = face()
      const root = el('button', 'plate', ...f.nodes, b.root)
      root.onclick = () => this.cb.cancelTrain(this.shown[0].id, i)
      return { root, face: f, bar: b }
    })
    e.queue.slice(0, max).forEach((item, i) => {
      const cell = this.queue[i]
      cell.face.show(this.icons.src(item.kind), itemName(item.kind))
      cell.root.title = `${itemName(item.kind)}: klik zruší a vrátí cenu`
      cell.bar.root.hidden = i > 0
      if (i === 0) cell.bar.set(1 - item.left / item.total)
      cell.bar.root.classList.remove('low')
    })
    setText(this.queueMore, e.queue.length > max ? `+${e.queue.length - max}` : '')
    if (this.queueRow.lastChild !== this.queueMore) this.queueRow.append(this.queueMore)
  }

  private showMany(selection: Entity[]): void {
    const over = selection.length > GRID
    const n = over ? GRID - 1 : selection.length
    resizePool(this.cells, this.many, n, (i) => {
      const b = bar()
      const f = face()
      const badge = el('span', 'badge')
      const root = el('button', 'plate', ...f.nodes, badge, b.root)
      root.onclick = (ev) => this.cb.pick(this.shown[i].id, ev.shiftKey)
      return { root, face: f, bar: b, badge }
    })
    selection.slice(0, n).forEach((e, i) => {
      const cell = this.cells[i]
      cell.face.show(this.icons.src(e.kind), KIND_TEXT[e.kind].name)
      cell.root.title = KIND_TEXT[e.kind].name
      cell.bar.set(e.hp / e.maxHp)
      setText(cell.badge, !isUnit(e.kind) && e.queue.length ? String(e.queue.length) : '')
    })
    setText(this.manyMore, over ? `+${selection.length - n}` : '')
    if (this.many.lastChild !== this.manyMore) this.many.append(this.manyMore)
  }
}
