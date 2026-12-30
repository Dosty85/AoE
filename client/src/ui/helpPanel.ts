import './help.css'
import { button, h, openDialog } from './elements'
import { HELP, HelpRow, HelpTab, PICTURES } from './helpText'

const COLS = 6 // obrázků na řádku v help.webp

function row({ picture, name, tag, text }: HelpRow): HTMLElement {
  const body = h('div', '', h('b', '', name), ...(tag ? [h('small', '', tag)] : []), h('p', '', text))
  if (!picture) return h('li', '', body)
  const i = PICTURES.indexOf(picture)
  const image = h('i')
  image.style.setProperty('--x', String(i % COLS))
  image.style.setProperty('--y', String(Math.floor(i / COLS)))
  return h('li', 'with-picture', image, body)
}

/** Rychlá nápověda se záložkami. Stejná v menu, v místnosti i ve hře. */
export function helpPanel(open: HelpTab['id'] = 'game'): HTMLElement {
  const body = h('div', 'help-body')
  body.id = 'help-body'
  body.tabIndex = 0
  body.setAttribute('role', 'tabpanel')
  const tabs = HELP.map((tab) => {
    const b = button(tab.name, 'help-tab', () => show(tab))
    b.setAttribute('role', 'tab')
    b.setAttribute('aria-controls', body.id)
    return b
  })
  const show = (tab: HelpTab): void => {
    tabs.forEach((b, i) => {
      b.setAttribute('aria-selected', String(HELP[i] === tab))
      b.tabIndex = HELP[i] === tab ? 0 : -1
    })
    body.setAttribute('aria-label', tab.name)
    body.replaceChildren(h('p', 'help-intro', tab.intro), ...tab.groups.map((g) => h('section', '', h('h4', '', g.title), h('ul', '', ...g.rows.map(row)))))
    body.scrollTop = 0
  }
  const list = h('div', 'help-tabs', ...tabs)
  list.setAttribute('role', 'tablist')
  list.onkeydown = (e) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!move) return
    const next = tabs[(tabs.findIndex((b) => b.tabIndex === 0) + move + tabs.length) % tabs.length]
    next.click()
    next.focus()
  }
  show(HELP.find((t) => t.id === open)!)
  return h('div', 'help', list, body)
}

/** Okno s nápovědou mimo hru. */
export function openHelp(parent: HTMLElement, open?: HelpTab['id']): void {
  const close = button('Hotovo', 'btn primary plain', () => dialog.close())
  const dialog = openDialog(parent, 'opt-dialog', 'Nápověda', h('div', 'panel', h('h2', '', 'Nápověda'), helpPanel(open), close))
}
