import { Settings, settings } from '../settings'
import { el } from './dom'

export interface MenuCallbacks {
  canPause: boolean
  isPaused(): boolean
  pause(): void
  resign(): void
  leave(): void
}

type SliderKey = 'cameraSpeed' | 'volumeMaster' | 'volumeEffects' | 'volumeAmbient' | 'volumeMusic'

function button(label: string, onclick: () => void, className = 'plate'): HTMLButtonElement {
  const b = el('button', className, label)
  b.onclick = onclick
  return b
}

function slider(key: SliderKey, label: string, min: number, max: number): HTMLElement {
  const input = el('input')
  const out = el('output')
  Object.assign(input, { type: 'range', min: String(min), max: String(max), step: '0.05', value: String(settings.get()[key]) })
  const show = (): void => void (out.textContent = `${Math.round(Number(input.value) * 100)} %`)
  input.oninput = () => {
    settings.set(key, Number(input.value))
    show()
  }
  show()
  return el('label', '', label, input, out)
}

function checkbox(key: keyof Settings & 'wasd', label: string): HTMLElement {
  const input = el('input')
  input.type = 'checkbox'
  input.checked = settings.get()[key]
  input.onchange = () => settings.set(key, input.checked)
  return el('label', 'toggle', input, label)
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
      button('Nastavení', () => this.showSettings()),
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

  private showSettings(): void {
    this.show(
      'Nastavení',
      slider('cameraSpeed', 'Rychlost kamery', 0.4, 2.5),
      checkbox('wasd', 'Kamera na W, A, S, D'),
      el('small', '', 'Kamera jde vždy ovládat šipkami a okrajem okna. S touhle volbou W, A, S a D nespouštějí příkazy.'),
      slider('volumeMaster', 'Celková hlasitost', 0, 1),
      slider('volumeEffects', 'Zvuky hry', 0, 1),
      slider('volumeAmbient', 'Zvuky přírody', 0, 1),
      slider('volumeMusic', 'Hudba', 0, 1),
      button('Hotovo', () => this.close()),
    )
  }

  private show(title: string, ...body: HTMLElement[]): void {
    this.root.replaceChildren(el('div', 'window wood', el('h3', '', title), ...body))
    this.root.hidden = false
  }
}
