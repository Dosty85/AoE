import './settings.css'
import { NumberKey, RANGE, Settings, SwitchKey, settings, DEFAULTS } from '../settings'
import { button, h, openDialog } from './elements'

const percent = (v: number): string => `${Math.round(v * 100)} %`

function slider(key: NumberKey, label: string, enabled = true): HTMLElement {
  const [min, max] = RANGE[key]
  const input = h('input')
  const out = h('output')
  Object.assign(input, { type: 'range', min: String(min), max: String(max), step: '0.05', value: String(settings.get()[key]), disabled: !enabled })
  const show = (): void => {
    out.textContent = percent(Number(input.value))
    input.setAttribute('aria-valuetext', out.textContent)
  }
  input.oninput = () => {
    settings.set(key, Number(input.value))
    show()
  }
  show()
  return h('label', 'opt-slider', label, input, out)
}

function toggle(key: SwitchKey, label: string, changed?: (on: boolean) => void): HTMLElement {
  const input = h('input')
  input.type = 'checkbox'
  input.checked = settings.get()[key]
  input.onchange = () => {
    settings.set(key, input.checked)
    changed?.(input.checked)
  }
  return h('label', 'opt-switch', input, label)
}

function choice<K extends 'uiSize' | 'healthBars' | 'palette'>(key: K, label: string, items: [Settings[K], string][], enabled = true): HTMLElement {
  const group = h('div', 'opt-choice')
  group.setAttribute('role', 'radiogroup')
  group.setAttribute('aria-label', label)
  for (const [value, text] of items) {
    const input = h('input')
    Object.assign(input, { type: 'radio', name: `opt-${key}`, checked: settings.get()[key] === value, disabled: !enabled })
    input.onchange = () => settings.set(key, value)
    group.append(h('label', '', input, h('span', '', text)))
  }
  return h('div', 'opt-row', h('span', '', label), group)
}

const section = (title: string, ...body: HTMLElement[]): HTMLElement => h('section', '', h('h4', '', title), ...body)
const note = (text: string): HTMLElement => h('p', 'opt-note', text)

function edge(): HTMLElement[] {
  const speed = slider('edgeSpeed', 'Rychlost u okraje', settings.get().edgeScroll)
  const on = toggle('edgeScroll', 'Posouvat mapu myší u okraje okna', (v) => (speed.querySelector('input')!.disabled = !v))
  return [on, speed]
}

function sections(inGame: boolean): HTMLElement[] {
  return [
    section(
      'Zvuk',
      toggle('muteAll', 'Ztlumit všechno'),
      toggle('muteMusic', 'Ztlumit hudbu'),
      toggle('chatHidden', 'Zvuk chatu i na pozadí'),
      slider('volumeMaster', 'Celková hlasitost'),
      slider('volumeEffects', 'Zvuky hry'),
      slider('volumeAlert', 'Poplach a vzkazy'),
      slider('volumeAmbient', 'Zvuky přírody'),
      slider('volumeMusic', 'Hudba'),
    ),
    section(
      'Kamera',
      slider('cameraSpeed', 'Rychlost z klávesnice'),
      ...edge(),
      slider('zoomSpeed', 'Rychlost přiblížení'),
      slider('defaultZoom', 'Výchozí přiblížení'),
      toggle('wasd', 'Kamera i na W, A, S, D'),
      note('Šipky fungují vždy. S touhle volbou W, A, S a D nespouštějí příkazy.'),
    ),
    section(
      'Zobrazení',
      choice('uiSize', 'Velikost panelů', [[0.85, 'Malá'], [1, 'Běžná'], [1.15, 'Větší'], [1.3, 'Velká']]),
      choice('healthBars', 'Pruhy zdraví', [['always', 'Vždy'], ['damaged', 'Zraněným'], ['selected', 'Vybraným']]),
      choice('palette', 'Barvy hráčů', [['normal', 'Běžné'], ['safe', 'Pro barvoslepé']], !inGame),
      toggle('lightArt', 'Úsporná grafika, pro slabší počítače'),
      note('Obrázky budou hrubší, ale zaberou čtvrtinu paměti. Platí od dalšího zápasu.'),
      toggle('flashes', 'Záblesky při bouřce'),
      note('Blesk na chvilku ozáří celou obrazovku. Bez záblesků uvidíš jen blesk a místo, kam uhodil.'),
      ...(inGame ? [note('Barvy hráčů jde změnit v menu nebo v místnosti.')] : []),
    ),
    section('Průvodce', toggle('guide', 'Ukazovat cíle a rady'), note('Vede tě první hrou krok za krokem. Jen ve hře proti počítači.')),
    section('Příkazy', toggle('confirmDemolish', 'Ptát se před zbořením a rozpuštěním skupiny')),
  ]
}

/** Nastavení po oddílech. Stejné v menu, v místnosti i ve hře, každá změna platí hned. */
export function settingsPanel(inGame: boolean): HTMLElement {
  const root = h('div', 'opt')
  const fill = (): void => root.replaceChildren(...sections(inGame))
  fill()
  const reset = button('Vrátit výchozí', 'opt-reset', () => {
    // uprostřed zápasu se barvy nemění
    settings.change({ ...DEFAULTS, ...(inGame && { palette: settings.get().palette }) })
    fill()
  })
  return h('div', '', root, reset)
}

/** Okno s nastavením mimo hru. */
export function openSettings(parent: HTMLElement): void {
  const close = button('Hotovo', 'btn primary', () => dialog.close())
  const dialog = openDialog(parent, 'opt-dialog', 'Nastavení', h('div', 'panel', h('h2', '', 'Nastavení'), settingsPanel(false), close))
}
