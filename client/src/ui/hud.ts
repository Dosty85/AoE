import './hud.css'
import { MatchSettings } from '@shared/match'
import { Entity, GameState, Player } from '@shared/sim/state'
import type { ResourceKind } from '@shared/types'
import { CardItem } from '../input/commandCard'
import { settings, toggleMusic, volumes } from '../settings'
import { CardPanel } from './cardPanel'
import { el, image, setImage, setText } from './dom'
import { glyph } from './glyphs'
import { Icons } from './icons'
import { Menu, MenuCallbacks } from './menu'
import { RESOURCE_TEXT } from './names'
import { AgeState, clock } from './newsText'
import { SelectionCallbacks, SelectionPanel, ViewedModel } from './selectionPanel'

const RESOURCES = ['wood', 'food', 'gold', 'stone'] as const
const NEWS_TIME = 4000 // ms
const MAX_NEWS = 4
const BIG_NEWS_TIME = 7000

export interface HudCallbacks extends SelectionCallbacks, MenuCallbacks {
  card(index: number, many: boolean): void
  idle(): void
  age(): void
}

export interface HudModel {
  state: GameState
  player: Player
  crew: Record<(typeof RESOURCES)[number], number> // kolik lidí co těží
  time: number // s od začátku zápasu
  age: AgeState
  wonder: string | null // odpočet do výhry divem
  blessing: { gift: ResourceKind; left: number; text: string } | null // co mi právě dává bůh z obětiště
  pop: number
  cap: number
  idle: number
  selection: Entity[]
  viewed: ViewedModel // co si hráč jen prohlíží
  card: (CardItem | null)[]
  active: string | null // příkaz, který čeká na klik do mapy
  pointed: string | null // příkaz, na který ukazuje průvodce
  hint: string
  wasd: boolean
}

function counter(img: HTMLImageElement, value: HTMLElement, title: string): HTMLElement {
  const box = el('div', 'counter', img, value)
  box.title = title
  return box
}

/** Celé rozhraní nad mapou. Kreslí jen to, co dostane v modelu. */
export class Hud {
  readonly root = el('div', 'hud')
  readonly menu: Menu
  private values = Object.fromEntries(RESOURCES.map((k) => [k, el('span')])) as Record<(typeof RESOURCES)[number], HTMLElement>
  private crews = Object.fromEntries(RESOURCES.map((k) => [k, el('small', 'crew')])) as Record<(typeof RESOURCES)[number], HTMLElement>
  private pop = el('span')
  private popBox: HTMLElement
  private idle = el('span')
  private idleButton: HTMLButtonElement
  private age = el('span')
  private clock = el('span', 'clock')
  private ageBar = el('b')
  private ageButton = el('button', 'plate age', this.age, el('i', '', this.ageBar))
  private wonder = el('div', 'wonder')
  private blessed = Object.assign(image(), { alt: '' })
  private blessedLeft = el('span')
  private blessing = el('div', 'plate blessing', this.blessed, this.blessedLeft)
  private big = el('div', 'big')
  private bigTimer = 0
  private pauseImage = image()
  private mutes: { button: HTMLButtonElement; img: HTMLImageElement; icon: string; label: string; on: () => boolean }[]
  private bottom = el('div', 'bottom wood')
  private selection: SelectionPanel
  readonly card: CardPanel
  private news = el('div', 'news')
  private hint = el('div', 'hint')
  private pausedBy = el('p')
  private paused = el('div', 'paused', el('h2', '', 'Pozastaveno'), this.pausedBy)

  constructor(
    private icons: Icons,
    match: MatchSettings | null,
    private cb: HudCallbacks,
  ) {
    this.menu = new Menu(cb)
    this.selection = new SelectionPanel(icons, match, cb)
    this.card = new CardPanel(icons, cb.card)

    this.popBox = counter(icons.resource('pop'), this.pop, 'Populace')
    this.idleButton = el('button', 'plate', image(icons.src('villager')), el('sup', '', 'zZ'), this.idle)
    this.idleButton.title = 'Nečinní vesničané, klik vybere dalšího ( . )'
    this.idleButton.onclick = () => cb.idle()
    this.ageButton.onclick = () => cb.age()
    this.clock.title = 'Délka zápasu'
    const menu = el('button', 'plate icon', image(icons.src('menu')))
    menu.title = 'Nabídka (F10)'
    menu.onclick = () => this.menu.showMain()
    const pause = el('button', 'plate icon', this.pauseImage)
    pause.title = 'Pauza (P)'
    pause.onclick = () => cb.pause()

    this.mutes = [
      this.muteButton('music', 'Hudba', () => volumes(settings.get()).music > 0, () => settings.change(toggleMusic(settings.get()))),
      this.muteButton('sound', 'Všechen zvuk', () => !settings.get().muteAll, () => settings.set('muteAll', !settings.get().muteAll)),
    ]

    const top = el('div', 'top wood')
    top.append(...RESOURCES.map((k) => {
      const box = counter(icons.resource(k), this.values[k], `${RESOURCE_TEXT[k]}, malé číslo říká, kolik lidí ji těží`)
      box.append(this.crews[k])
      return box
    }))
    top.append(this.popBox, this.idleButton, this.blessing, el('div', 'gap'), this.ageButton, this.clock, el('div', 'gap'), ...this.mutes.map((m) => m.button), pause, menu)
    this.bottom.append(this.selection.root, this.card.root)
    this.root.append(top, this.bottom, this.hint, this.paused, this.wonder, this.big, this.news, this.menu.root)
    this.big.hidden = true
    // tlačítka si neberou fokus, jinak by je mezerník mačkal znovu
    this.root.addEventListener('mousedown', (e) => {
      if (!(e.target instanceof HTMLInputElement)) e.preventDefault()
    })
    this.root.addEventListener('contextmenu', (e) => e.preventDefault())
  }

  private muteButton(icon: string, label: string, on: () => boolean, toggle: () => void): (typeof this.mutes)[number] {
    const img = image()
    const button = el('button', 'plate icon', img)
    button.onclick = () => {
      toggle()
      this.showMutes()
    }
    return { button, img, icon, label, on }
  }

  private showMutes(): void {
    for (const { button, img, icon, label, on } of this.mutes) {
      setImage(img, this.icons.src(on() ? icon : `${icon}Off`))
      button.title = `${label}: ${on() ? 'vypnout' : 'zapnout'}`
      button.setAttribute('aria-label', button.title)
    }
  }

  update(m: HudModel): void {
    this.showMutes()
    for (const k of RESOURCES) {
      setText(this.values[k], String(Math.floor(m.player[k])))
      setText(this.crews[k], String(m.crew[k]))
      this.crews[k].classList.toggle('nobody', !m.crew[k])
    }
    setText(this.pop, `${m.pop}/${m.cap}`)
    this.popBox.classList.toggle('full', m.pop >= m.cap)
    setText(this.idle, String(m.idle))
    this.idleButton.classList.toggle('quiet', m.idle === 0)
    this.showAge(m.age)
    setText(this.clock, clock(m.time))
    this.wonder.hidden = !m.wonder
    setText(this.wonder, m.wonder ?? '')
    this.blessing.hidden = !m.blessing
    if (m.blessing) {
      setImage(this.blessed, glyph(m.blessing.gift)!)
      setText(this.blessedLeft, clock(m.blessing.left))
      this.blessing.title = `Požehnání z obětiště. ${m.blessing.text}`
    }
    this.bottom.hidden = m.selection.length === 0 && !m.viewed
    this.selection.update(m.state, m.selection, m.viewed, m.player.id)
    this.card.update(m.card, m.active, m.pointed, m.wasd)
    setText(this.hint, m.hint)
    this.hint.hidden = !m.hint
    const by = this.cb.paused()
    this.paused.hidden = by === null
    setText(this.pausedBy, by ? `Hru pozastavil hráč ${by}. Pokračovat může kdokoli klávesou P.` : '')
    setImage(this.pauseImage, this.icons.src(by === null ? 'pause' : 'play'))
  }

  private showAge({ name, next }: AgeState): void {
    setText(this.age, next ? `${next.name} za ${clock(next.left)}` : name)
    this.ageButton.classList.toggle('coming', !!next)
    this.ageBar.style.width = `${Math.round((next?.part ?? 0) * 100)}%`
    this.ageButton.title = next ? `Teď: ${name}. Klik vybere budovu, která tě posouvá dál.` : 'Do dalšího věku tě posune Town Center. Klik ho vybere.'
  }

  /** Velké oznámení přes mapu: nový věk, div. */
  announce(title: string, text: string, bad = false): void {
    this.big.replaceChildren(el('h2', '', title), el('p', '', text))
    this.big.classList.toggle('bad', bad)
    this.big.hidden = false
    clearTimeout(this.bigTimer)
    this.bigTimer = window.setTimeout(() => (this.big.hidden = true), BIG_NEWS_TIME)
  }

  /** Krátká zpráva nahoře, `bad` pro varování a odmítnuté akce. */
  notify(text: string, bad = true): void {
    for (const old of [...this.news.children]) if (old.textContent === text) old.remove()
    const line = el('div', bad ? 'bad' : '', text)
    this.news.append(line)
    if (this.news.children.length > MAX_NEWS) this.news.firstChild?.remove()
    setTimeout(() => line.remove(), NEWS_TIME)
  }
}
