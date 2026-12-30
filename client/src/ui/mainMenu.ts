import { MAPS, MAX_NAME } from '@shared/match'
import { RoomInfo } from '@shared/protocol'
import { openControls } from './controlsPanel'
import { button, h, setText } from './elements'
import { openHelp } from './helpPanel'
import { openSettings } from './settingsPanel'

export interface MenuActions {
  name(name: string): void
  first(): void // zápas s průvodcem, začne hned
  single(): void
  create(): void
  join(code: string): void
  civs(): void
}

/** Úvodní obrazovka: jméno, hra proti počítači, založení a hledání místnosti. */
export class Menu {
  readonly root = h('div', 'screen menu')
  private online: HTMLButtonElement[] = []
  private status = h('p', 'note')
  private list = h('div', 'room-list')
  private shown = ''

  constructor(
    name: string,
    newcomer: boolean, // ještě nevyhrál, první zápas je hlavní tlačítko
    private on: MenuActions,
  ) {
    const who = h('input', 'field')
    who.id = 'menu-name'
    who.maxLength = MAX_NAME
    who.value = name
    who.placeholder = 'Jak ti máme říkat?'
    who.setAttribute('autocomplete', 'nickname')
    who.oninput = () => on.name(who.value)
    const label = h('label', 'label', 'Tvoje jméno')
    label.htmlFor = who.id

    const create = button('Založit místnost', 'btn wide', on.create)
    const left = h(
      'section',
      'panel menu-main',
      label,
      who,
      ...(newcomer
        ? [button('První zápas', 'btn primary wide', on.first), h('p', 'note', 'Začne hned. Lehký soupeř a průvodce, který ti řekne, co dělat.')]
        : []),
      button('Hrát proti počítači', newcomer ? 'btn wide' : 'btn primary wide', on.single),
      h('p', 'note', 'Bez připojení. Mapu i soupeře si vybereš.'),
      create,
      h('p', 'note', 'Pro 2 až 8 hráčů, ostatním pošleš odkaz.'),
    )

    const code = h('input', 'field code')
    code.maxLength = 8
    code.placeholder = 'KÓD'
    code.autocomplete = 'off'
    code.setAttribute('aria-label', 'Kód místnosti')
    const enter = h('button', 'btn', 'Připojit')
    const form = h('form', 'row', code, enter)
    form.onsubmit = (e) => {
      e.preventDefault()
      if (code.value.trim()) on.join(code.value)
      else code.focus()
    }
    this.online.push(create, enter)
    const rooms = [h('h2', '', 'Připojit se ke hře'), form, h('h3', '', 'Veřejné místnosti'), this.list, this.status]
    const again = newcomer ? [] : [button('První zápas', 'btn', on.first)]
    const more = h('div', 'row', ...again, button('Přehled národů', 'btn', on.civs), button('Nápověda', 'btn', () => openHelp(this.root)), button('Ovládání', 'btn', () => openControls(this.root)), button('Nastavení', 'btn', () => openSettings(this.root)))
    const title = h('header', 'title', h('h1', '', 'Betelná řež'), h('p', '', 'Postav osadu, vycvič armádu a dobyj soupeřovo město'))
    this.root.append(title, h('div', 'menu-columns', left, h('section', 'panel menu-rooms', ...rooms)), more)
    this.setRooms([])
    this.setOnline(false)
  }

  setOnline(on: boolean): void {
    for (const b of this.online) b.disabled = !on
    this.list.hidden = !on
    setText(this.status, on ? '' : 'Připojuji se k serveru. Proti počítači můžeš hrát hned.')
  }

  setRooms(rooms: RoomInfo[]): void {
    const key = JSON.stringify(rooms)
    if (key === this.shown) return // ať tlačítko nezmizí pod myší
    this.shown = key
    const items = rooms.map((r) => {
      const b = button('', 'room-item', () => this.on.join(r.code))
      const map = `${MAPS[r.mapType].name}, ${r.size} × ${r.size}`
      b.append(h('b', '', r.host), h('span', '', map), h('span', 'count', `${r.players} / ${r.max}`))
      return b
    })
    this.list.replaceChildren(...(items.length ? items : [h('p', 'empty', 'Zatím žádná nečeká. Založ první.')]))
  }
}
