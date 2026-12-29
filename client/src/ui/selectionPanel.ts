import { CIVS } from '@shared/civs'
import type { SiteKind } from '@shared/data/nature'
import { MatchSettings } from '@shared/match'
import { godOf } from '@shared/sim/legends/altar'
import { Entity, GameState, isUnit } from '@shared/sim/state'
import { defFor } from '@shared/sim/stats'
import { groupKinds } from '../input/selection'
import { el, image, resizePool, setImage, setText } from './dom'
import { Icons } from './icons'
import { altarLook } from '../render/looks'
import { GOD_TEXT, KIND_TEXT, RESOURCE_TEXT, SITE_TEXT, itemName, siteHint } from './names'
import { entityColor, playerColor, playerName } from './players'
import { UnitInfo, resourceInfo, resourceNotes, unitInfo } from './selectionInfo'

const GRID = 40 // portrétů, zbytek se napíše číslem
const QUEUE = 6
const QUEUE_SHORT = 3 // když je v řádku i posádka

export interface SelectionCallbacks {
  pick(id: number, shift: boolean): void
  pickMany(ids: number[]): void
  letOut(host: number, who: number[]): void
  cancelTrain(buildingId: number, index: number): void
}

/** Cizí jednotka nebo budova, případně dlaždice se zdrojem a jméno jeho obrázku, nebo legendární místo. */
export type ViewedModel = Entity | { tile: number; picture: string } | { legend: SiteKind; taken?: true; awake: boolean; numb?: true; notes?: string[] } | null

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

  update(state: GameState, selection: Entity[], viewed: ViewedModel, me: number): void {
    this.shown = selection
    this.one.hidden = selection.length !== 1 && !viewed
    const mixed = selection.some((e) => e.kind !== selection[0].kind)
    this.many.hidden = selection.length < 2 || mixed
    this.kinds.hidden = !mixed
    if (viewed && 'tile' in viewed) this.showResource(state, viewed.tile, viewed.picture, me)
    else if (viewed && 'legend' in viewed) this.showSite(viewed)
    else if (viewed) this.showOne(state, viewed, me)
    else if (selection.length === 1) this.showOne(state, selection[0], me)
    else if (mixed) this.showKinds(selection)
    else if (selection.length) this.showMany(selection)
  }

  private showOne(state: GameState, e: Entity, me: number): void {
    const info = unitInfo(state, e, me)
    this.portrait.show(this.icons.src(e.kind, e.owner), info.name)
    setText(this.name, info.name)
    const civ = e.owner === me ? undefined : CIVS[state.players[e.owner]?.civ]?.name
    setText(this.owner, playerName(this.settings, e.owner) + (civ ? `, ${civ}` : ''))
    this.color.style.background = entityColor(this.settings, e)
    this.hp.root.hidden = !info.maxHp // vyplavená velryba a pocestní zdraví nemají
    this.hp.set(info.hp / (info.maxHp || 1))
    this.showStats(info)
    this.showQueue(e)
    this.showCrew(e, defFor(state, e).garrison)
  }

  private showResource(state: GameState, tile: number, picture: string, me: number): void {
    const info = resourceInfo(state.map, tile)
    if (!info) return
    this.portrait.show(this.icons.nature(picture), info.name)
    setText(this.name, info.name)
    setText(this.owner, playerName(this.settings, -1))
    this.color.style.background = playerColor(this.settings, -1)
    this.hp.root.hidden = this.queueRow.hidden = this.crew.hidden = true
    const notes = resourceNotes(state, me, tile)
    const key = `${tile}|${info.left}|${notes}`
    if (key === this.statsKey) return
    this.statsKey = key
    const left = el('span', 'load', 'Zbývá ', el('b', '', String(info.left)), this.icons.resource(info.kind))
    left.title = RESOURCE_TEXT[info.kind]
    this.stats.replaceChildren(left, ...notes.map((n) => el('span', 'doing', n)))
  }

  private showSite(site: { legend: SiteKind; taken?: true; awake: boolean; numb?: true; notes?: string[] }): void {
    const kind = site.legend
    const god = kind === 'altar' && this.settings ? godOf(this.settings.mapType) : null
    const name = god ? `${SITE_TEXT.altar.name} ${GOD_TEXT[god].of}` : SITE_TEXT[kind].name
    const model = kind === 'horse' ? 'trojanHorse' : god ? altarLook(god) : kind
    this.portrait.show(this.icons.src(model, -1), name)
    setText(this.name, name)
    setText(this.owner, playerName(this.settings, -1))
    this.color.style.background = playerColor(this.settings, -1)
    this.hp.root.hidden = this.queueRow.hidden = this.crew.hidden = true
    const lines = [siteHint(kind, site), ...(site.notes ?? [])]
    const key = lines.join('|')
    if (this.statsKey === key) return
    this.statsKey = key
    this.stats.replaceChildren(...lines.map((text) => el('span', 'doing', text)))
  }

  private showStats(info: UnitInfo): void {
    const key = JSON.stringify(info)
    if (key === this.statsKey) return
    this.statsKey = key
    const pair = (label: string, value: string): HTMLElement => el('span', '', `${label} `, el('b', '', value))
    const rows = [...(info.maxHp ? [pair('Zdraví', `${info.hp}/${info.maxHp}`)] : []), ...info.stats.map((s) => pair(s.label, s.value))]
    if (info.load) {
      const load = el('span', 'load', 'Nese ', el('b', '', `${info.load.amount}/${info.load.max}`), this.icons.resource(info.load.kind))
      load.title = RESOURCE_TEXT[info.load.kind]
      rows.push(load)
    }
    rows.push(...info.notes.map((n) => el('span', 'doing', n)))
    this.stats.replaceChildren(...rows)
  }

  /** Kdo je schovaný uvnitř, po druzích. Klik vypustí jednoho, se Shiftem celý druh. */
  private showCrew(e: Entity, room: number): void {
    this.crew.hidden = e.garrison.length === 0
    const groups = groupKinds(e.garrison)
    const key = `${e.id}|${room}|${groups.map((g) => `${g.kind}${g.ids}`)}`
    if (this.crew.hidden || key === this.crewKey) return
    this.crewKey = key
    const cells = groups.map((g) => {
      const f = face()
      f.show(this.icons.src(g.kind), KIND_TEXT[g.kind].name)
      const b = el('button', 'plate', ...f.nodes, el('span', 'badge', String(g.ids.length)))
      b.title = `${KIND_TEXT[g.kind].name}: ${g.ids.length}. Klik vypustí ven jednoho, se Shiftem všechny tyhle.`
      b.onclick = (ev) => this.cb.letOut(e.id, ev.shiftKey ? g.ids : g.ids.slice(0, 1))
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
