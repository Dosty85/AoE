import { MatchSettings } from '@shared/match'
import { GameState } from '@shared/sim/state'
import { GIFTS, giftBlock, giftCost } from '@shared/sim/market'
import { Command } from '@shared/sim/step'
import { ResourceKind } from '@shared/types'
import { describeBlock } from './blockText'
import { RELATION_TEXT, PlayerRow, notices, playerRows, relationOf, scoreLines, ScoreLine } from './diplomacyModel'
import { el, resizePool, setText } from './dom'
import { Icons } from './icons'
import { mutes, toggleMute } from './mutes'
import { RESOURCE_TEXT } from './names'
import { playerColor, playerName } from './players'
import { settings as prefs } from '../settings'

export interface DiplomacyCallbacks {
  command(c: Command): void
  confirm(text: string, yes: string, onYes: () => void): void
  refuse(why: string): void
}

const GOODS: readonly ResourceKind[] = ['wood', 'food', 'gold', 'stone']

/** Tlačítko, které zůstává na místě a jen mění popisek. Když nejde, řekne proč. */
class DealButton {
  readonly root = el('button', 'plate deal')
  private why = ''
  private run = (): void => {}

  constructor(refuse: (why: string) => void) {
    this.root.type = 'button'
    this.root.onclick = () => (this.why ? refuse(this.why) : this.run())
  }

  update(label: string, why: string, run: () => void): void {
    setText(this.root, label)
    this.why = why
    this.run = run
    this.root.title = why
    this.root.setAttribute('aria-disabled', String(!!why))
  }
}

const dot = (color: string): HTMLElement => {
  const i = el('i', 'dot')
  i.style.background = color
  return i
}

class Row {
  readonly root = el('div', 'dip-row')
  private status = el('b', 'dip-status')
  private about = el('div', 'dip-about')
  private score = el('span', 'dip-score')
  private deals = el('div', 'dip-deals')
  private buttons: DealButton[] = []
  private gifts = el('div', 'dip-gifts', 'Poslat 100:')
  private goods: { kind: ResourceKind; button: HTMLButtonElement }[]
  private mute = el('button', 'plate deal')

  constructor(
    private id: number,
    me: number,
    settings: MatchSettings,
    online: boolean,
    icons: Icons,
    private act: (to: number, act: Extract<Command, { type: 'diplomacy' }>['act']) => void,
    give: (to: number, goods: ResourceKind, amount: number) => void,
    private refuse: (why: string) => void,
  ) {
    const { color, bot } = settings.players[id]
    const head = el('div', 'dip-head', dot(playerColor(settings, id)), el('span', 'dip-name', playerName(settings, id)), this.status, this.score)
    this.goods = GOODS.map((kind) => {
      const button = el('button', 'plate dip-gift', icons.resource(kind))
      button.type = 'button'
      button.setAttribute('aria-label', `Poslat: ${RESOURCE_TEXT[kind]}`)
      button.onclick = (e) => give(id, kind, e.shiftKey ? GIFTS[1] : GIFTS[0])
      this.gifts.append(button)
      return { kind, button }
    })
    this.mute.type = 'button'
    this.mute.hidden = !online || id === me || bot !== null
    this.mute.onclick = () => toggleMute(color)
    this.mute.dataset.color = String(color)
    this.root.append(head, this.about, el('div', 'dip-deals', this.deals, this.mute), this.gifts)
  }

  update(state: GameState, me: number, row: PlayerRow): void {
    this.root.dataset.relation = row.relation
    setText(this.status, row.status)
    setText(this.about, row.about + (row.ends ? '. Přijetím zápas skončí smírem.' : ''))
    setText(this.score, `skóre ${row.score.toLocaleString('cs')}`)
    resizePool(this.buttons, this.deals, row.deals.length, () => new DealButton(this.refuse))
    row.deals.forEach((d, i) => this.buttons[i].update(d.label, d.why, () => this.act(this.id, d.act)))
    setText(this.mute, mutes.has(Number(this.mute.dataset.color)) ? 'Zrušit ztlumení' : 'Ztlumit')
    this.gifts.hidden = row.relation !== 'ally'
    if (this.gifts.hidden) return
    for (const { kind, button } of this.goods) {
      const block = giftBlock(state, me, this.id, kind, GIFTS[0])
      button.setAttribute('aria-disabled', String(!!block))
      button.title = block ? describeBlock(block) : `${RESOURCE_TEXT[kind]}: dorazí 100, zaplatíš ${giftCost(kind, 100)[kind]}. Se Shiftem 500.`
    }
  }
}

/** Kdo je s kým. Vztahy jsou veřejné, takže je vidí všichni. */
class Grid {
  readonly root = el('table', 'dip-grid')
  private cells: { a: number; b: number; td: HTMLElement }[] = []

  constructor(settings: MatchSettings) {
    const label = (id: number): HTMLElement => el('span', '', dot(playerColor(settings, id)), playerName(settings, id))
    const ids = settings.players.map((_, i) => i)
    const heads = ids.map((id) => el('th', '', label(id)))
    this.root.append(el('caption', '', 'Kdo s kým'), el('tr', '', el('td'), ...heads))
    for (const a of ids) {
      const row = ids.map((b) => {
        const td = el('td')
        this.cells.push({ a, b, td })
        return td
      })
      this.root.append(el('tr', '', el('th', '', label(a)), ...row))
    }
  }

  update(state: GameState): void {
    for (const { a, b, td } of this.cells) {
      const relation = relationOf(state, a, b)
      td.dataset.relation = relation
      setText(td, RELATION_TEXT[relation])
    }
  }
}

/** Řádek tabulky skóre. Při změně pořadí se jen přepíše. */
class ScoreRow {
  readonly root = el('tr')
  private dot = dot('')
  private name = el('span')
  private team = el('small')
  private total = el('td')

  constructor() {
    this.root.append(el('th', '', this.dot, this.name, this.team), this.total)
  }

  update(line: ScoreLine, color: string, mine: boolean): void {
    this.dot.style.background = color
    this.root.classList.toggle('my-line', mine)
    this.root.classList.toggle('out', line.out)
    this.root.title = line.out ? `${line.name} už nehraje` : line.name
    setText(this.name, line.name)
    setText(this.team, line.team)
    setText(this.total, line.total.toLocaleString('cs'))
  }
}

/** Nabídka nebo odpočet, viditelné i se zavřeným panelem. */
class Card {
  readonly root = el('div', 'dip-card')
  private text = el('span')
  private yes = el('button', 'plate deal', 'Přijmout')
  private no = el('button', 'plate deal', 'Odmítnout')
  private from = -1

  constructor(answer: (to: number, act: 'accept' | 'decline') => void) {
    this.yes.type = this.no.type = 'button'
    this.yes.onclick = () => answer(this.from, 'accept')
    this.no.onclick = () => answer(this.from, 'decline')
    this.root.append(this.text, this.yes, this.no)
  }

  update(n: ReturnType<typeof notices>[number]): void {
    this.from = n.from
    setText(this.text, n.text)
    this.yes.hidden = this.no.hidden = !n.offer
    this.root.classList.toggle('urgent', n.urgent)
  }
}

/** Diplomacie: kdo je kdo, jak na tom s ním jsem a co s tím můžu udělat. Hra pod panelem běží dál. */
export class DiplomacyPanel {
  readonly root = el('div', 'dip')
  /** Proužek nad minimapou. */
  readonly bar = el('div', 'dip-bar')
  /** Skóre všech, rozbalí se nad proužkem. */
  readonly scores = el('table', 'dip-scores')
  private lines: ScoreRow[] = []
  private panel = el('section', 'dip-panel wood')
  private cards = el('div', 'dip-cards')
  private pool: Card[] = []
  private rows: Row[]
  private grid: Grid
  private score = el('button', 'plate deal')
  private toggleButton = el('button', 'plate deal', 'Diplomacie (F4)')

  constructor(
    private state: GameState,
    private settings: MatchSettings,
    private me: number,
    icons: Icons,
    online: boolean,
    private cb: DiplomacyCallbacks,
  ) {
    const close = el('button', 'plate deal', 'Zavřít')
    close.type = this.toggleButton.type = 'button'
    close.onclick = this.toggleButton.onclick = () => this.toggle()
    this.toggleButton.setAttribute('aria-expanded', 'false')
    this.score.type = 'button'
    this.score.title = 'Skóre všech hráčů'
    this.score.onclick = () => {
      prefs.set('scores', !prefs.get().scores)
      this.update()
    }
    this.scores.setAttribute('aria-label', 'Skóre hráčů')
    this.bar.append(this.toggleButton, this.score)

    const act = (to: number, what: Extract<Command, { type: 'diplomacy' }>['act']): void => this.act(to, what)
    const give = (to: number, goods: ResourceKind, amount: number): void => this.give(to, goods, amount)
    this.rows = settings.players.map((_, id) => new Row(id, me, settings, online, icons, act, give, cb.refuse))
    this.grid = new Grid(settings)
    this.grid.root.hidden = settings.players.length < 3
    const rule =
      state.diplomacy === 'locked'
        ? 'Týmy jsou pro tenhle zápas dané.'
        : state.victory === 'single'
          ? 'Vyhrát může jen jeden hráč, spojenectví je dočasné.'
          : 'Když zbydou samí spojenci, vyhrají společně.'
    this.panel.setAttribute('aria-label', 'Diplomacie')
    this.panel.append(el('div', 'dip-title', el('h3', '', 'Diplomacie'), close), el('p', '', rule), ...this.rows.map((r) => r.root), this.grid.root)
    this.panel.hidden = true
    this.panel.tabIndex = -1
    // s fokusem v panelu patří mezerník a Enter jeho tlačítkům, ostatní klávesy dál hrají
    this.panel.addEventListener('keydown', (e) => {
      if (['Space', 'Enter', 'Escape', 'F4'].includes(e.code)) e.stopPropagation()
      if (e.code !== 'Escape' && e.code !== 'F4') return
      e.preventDefault()
      this.toggle()
    })
    this.cards.setAttribute('role', 'status')
    this.root.append(this.cards, this.panel)
  }

  toggle(): void {
    this.panel.hidden = !this.panel.hidden
    this.toggleButton.setAttribute('aria-expanded', String(!this.panel.hidden))
    if (this.panel.hidden) return (document.activeElement as HTMLElement | null)?.blur()
    this.update()
    const first = this.panel.querySelector<HTMLElement>('.dip-row .deal:not([hidden])') ?? this.panel
    first.focus()
  }

  private act(to: number, act: Extract<Command, { type: 'diplomacy' }>['act']): void {
    const send = (): void => this.cb.command({ type: 'diplomacy', player: this.me, to, act })
    if (act !== 'cancel' || relationOf(this.state, this.me, to) !== 'ally') return send()
    this.cb.confirm('Za 45 sekund budete ve válce. Zrušit spojenectví?', 'Zrušit spojenectví', send)
  }

  private give(to: number, goods: ResourceKind, amount: number): void {
    const block = giftBlock(this.state, this.me, to, goods, amount)
    if (block) this.cb.refuse(describeBlock(block))
    else this.cb.command({ type: 'gift', player: this.me, to, goods, amount })
  }

  update(): void {
    const { state, settings, me } = this
    const { scores: open } = prefs.get()
    setText(this.score, `Skóre ${state.scores[me].total.toLocaleString('cs')} ${open ? '▾' : '▴'}`)
    this.score.setAttribute('aria-expanded', String(open))
    this.scores.hidden = !open
    if (open) {
      const lines = scoreLines(state, settings)
      resizePool(this.lines, this.scores, lines.length, () => new ScoreRow())
      lines.forEach((l, i) => this.lines[i].update(l, playerColor(settings, l.id), l.id === me))
    }
    const waiting = notices(state, settings, me)
    resizePool(this.pool, this.cards, waiting.length, () => new Card((to, act) => this.act(to, act)))
    waiting.forEach((n, i) => this.pool[i].update(n))
    if (this.panel.hidden) return
    playerRows(state, settings, me).forEach((row, i) => this.rows[i].update(state, me, row))
    this.grid.update(state)
  }
}
