import { button, h } from './elements'

interface Action {
  label: string
  run: () => void
}

/** Pruh nahoře: výpadek spojení nebo čekání na spoluhráče. */
export class Banner {
  readonly root = h('div', 'banner')
  private shown: string | null = null

  constructor() {
    this.root.setAttribute('role', 'status')
    this.root.hidden = true
  }

  show(text: string | null, action?: Action): void {
    if (text === this.shown) return
    this.shown = text
    this.root.hidden = text === null
    this.root.replaceChildren(h('span', '', text ?? ''))
    if (action) this.root.append(button(action.label, 'btn small', action.run))
  }
}

/** Krátká zpráva dole, sama zmizí. */
export class Toast {
  readonly root = h('div', 'toast')
  private timer = 0

  constructor() {
    this.root.setAttribute('role', 'alert')
  }

  show(text: string): void {
    this.root.textContent = text
    this.root.classList.add('on')
    clearTimeout(this.timer)
    this.timer = window.setTimeout(() => this.root.classList.remove('on'), 5000)
  }
}

/** Zpráva přes celou obrazovku. První tlačítko dostane fokus. */
export function dialog(cls: string, title: string, text: string, actions: Action[]): HTMLElement {
  const buttons = actions.map((a, i) => button(a.label, i ? 'btn' : 'btn primary', a.run))
  requestAnimationFrame(() => buttons[0].focus())
  return h('div', `cover ${cls}`, h('div', 'panel dialog', h('h1', '', title), h('p', '', text), h('div', 'row', ...buttons)))
}
