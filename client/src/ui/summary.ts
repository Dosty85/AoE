import { SIM_HZ } from '@shared/constants'
import { CIVS } from '@shared/civs'
import { MatchSettings } from '@shared/match'
import { GameState } from '@shared/sim/state'
import { button, h } from './elements'
import { playerColor, playerName } from './players'
import { Tab, clock, summaryTabs, teamLine, verdict } from './summaryModel'
import { Timeline } from './timeline'

export interface SummaryActions {
  rematch(): void
  room(): void
}

/** Národ je jen v první záložce, ostatní mají víc sloupců a méně místa. */
function table(tab: Tab, withCiv: boolean, state: GameState, settings: MatchSettings, me: number): HTMLElement {
  const head = h('tr', '', h('th', '', 'Hráč'), ...tab.columns.map(([label]) => h('th', '', label)))
  const rows = state.summary!.players.map((p, id) => {
    const dot = h('i')
    dot.style.background = playerColor(settings, id)
    const name = h('th', '', dot, h('span', '', playerName(settings, id)))
    if (withCiv) name.append(h('small', '', CIVS[settings.players[id].civ].name))
    return h('tr', id === me ? 'is-me' : '', name, ...tab.columns.map(([, value]) => h('td', '', value(p, id))))
  })
  return h('table', 'result-table', h('thead', '', head), h('tbody', '', ...rows))
}

/** Obrazovka po zápase. Odveta má fokus, takže stačí Enter. */
export function summaryScreen(state: GameState, settings: MatchSettings, me: number, on: SummaryActions): HTMLElement {
  const { cls, title, text } = verdict(state, settings, me)
  const summary = state.summary!
  const tabs = summaryTabs(state)
  const body = h('div', 'result-body')
  body.setAttribute('role', 'tabpanel')
  const list = h('div', 'result-tabs')
  list.setAttribute('role', 'tablist')
  const heads = tabs.map((tab, i) => {
    const b = button(tab.name, 'btn small', () => show(i))
    b.setAttribute('role', 'tab')
    return b
  })
  const show = (i: number): void => {
    heads.forEach((b, k) => {
      b.setAttribute('aria-selected', String(k === i))
      b.tabIndex = k === i ? 0 : -1
    })
    body.replaceChildren(table(tabs[i], i === 0, state, settings, me))
  }
  list.onkeydown = (e) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    const next = (heads.indexOf(document.activeElement as HTMLButtonElement) + step + heads.length) % heads.length
    show(next)
    heads[next].focus()
  }
  list.append(...heads)
  show(0)

  const again = button('Odveta', 'btn primary', on.rematch)
  requestAnimationFrame(() => again.focus())
  const graph = summary.timeline[0].length > 1 ? new Timeline(summary, settings).root : h('p', 'note', 'Na graf byl zápas moc krátký.')
  const foot = h('div', 'row result-foot', h('span', 'note', teamLine(state)), again, button('Zpět do místnosti', 'btn', on.room))
  const head = h('header', '', h('h1', '', title), h('p', '', `${text} Zápas trval ${clock(summary.ticks / SIM_HZ)}.`))
  return h('div', `cover ${cls}`, h('div', 'panel result', head, graph, list, body, foot))
}
