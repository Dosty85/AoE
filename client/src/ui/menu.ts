import { el } from './dom'
import { controlsPanel } from './controlsPanel'
import { settingsPanel } from './settingsPanel'

export interface MenuCallbacks {
  canPause: boolean
  isPaused(): boolean
  pause(): void
  resign(): void
  leave(): void
  civs(): void
}

function button(label: string, onclick: () => void, className = 'plate'): HTMLButtonElement {
  const b = el('button', className, label)
  b.onclick = onclick
  return b
}

/** Okna přes hru: nabídka, nastavení a potvrzení. Otevřené je nejvýš jedno. */
export class Menu {
  readonly root = el('div', 'shade')

  constructor(private cb: MenuCallbacks) {
    this.root.hidden = true
    this.root.onpointerdown = (e) => {
      if (e.target === this.root) this.close()
    }
  }

  get open(): boolean {
    return !this.root.hidden
  }

  close(): void {
    this.root.hidden = true
    this.root.replaceChildren()
  }

  showMain(): void {
    const items = [button('Pokračovat', () => this.close())]
    if (this.cb.canPause) {
      items.push(
        button(this.cb.isPaused() ? 'Zrušit pauzu' : 'Pozastavit', () => {
          this.close()
          this.cb.pause()
        }),
      )
    }
    items.push(
      button('Přehled národů (F2)', () => {
        this.close()
        this.cb.civs()
      }),
      button('Ovládání', () => this.wide('Ovládání', controlsPanel())),
      button('Nastavení', () => this.wide('Nastavení', settingsPanel(true))),
      button('Vzdát se', () => this.confirm('Opravdu se vzdát? Zápas tím prohraješ.', 'Vzdát se', () => this.cb.resign()), 'plate danger'),
      button('Odejít ze hry', () => this.confirm('Opravdu odejít? Zápas se už nedá vrátit.', 'Odejít', () => this.cb.leave()), 'plate danger'),
    )
    this.show('Nabídka', ...items)
  }

  confirm(text: string, yes: string, onYes: () => void): void {
    const ok = button(
      yes,
      () => {
        this.close()
        onYes()
      },
      'plate danger',
    )
    this.show(text, ok, button('Zpět do hry', () => this.close()))
  }

  private wide(title: string, body: HTMLElement): void {
    this.show(title, body, button('Hotovo', () => this.close()))
    this.root.firstElementChild!.classList.add('roomy')
  }

  private show(title: string, ...body: HTMLElement[]): void {
    this.root.replaceChildren(el('div', 'window wood', el('h3', '', title), ...body))
    this.root.hidden = false
  }
}
