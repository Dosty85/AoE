import { CIVS, civChoice, RANDOM_CIV } from '@shared/civs'
import { LobbyAction, LobbyState, matchSettings, nextColor, picksTeam, randomSeed, sidesNote, Slot, startBlock, teamOf } from '@shared/lobby'
import { Difficulty, Era, ERAS, FogMode, FOGS, MAP_SIZES, MapSize, MAPS, MapType, MAX_NAME, Mode, MODES, Mood, MOODS, NatureLevel, NATURES, POP_LIMITS, PopLimit, Speed, SPEEDS, Stock, STOCKS, teamsIn, Victory } from '@shared/match'
import { teamColorName } from '../palette'
import { Chat } from './chat'
import { button, cssColor, h, options, setText } from './elements'
import { openHelp } from './helpPanel'
import { drawMapPreview } from './mapPreview'
import { describeNature, moodLabel } from './natureText'
import { openOverview } from './overview'
import { openSettings } from './settingsPanel'

export interface LobbyActions {
  act(a: LobbyAction): void
  start(): void
  leave(): void
  chat(text: string): void
}

const EXAMPLE_SEED = 7 // krajina na ukázku, když je mapa neznámá
const LEVELS: Record<Difficulty, string> = { beginner: 'pro začátečníky', easy: 'lehký', medium: 'střední', hard: 'těžký' }

function describeSeat(s: Slot): string {
  if (s.type === 'open') return 'Volné místo'
  if (s.type === 'closed') return 'Zavřeno'
  return s.type === 'bot' ? `${s.name}, ${LEVELS[s.level]}` : s.name
}

function describeState(s: Slot, host: boolean): string {
  if (s.type !== 'human') return ''
  if (!s.online) return 'Bez spojení'
  if (host) return 'Zakládá hru'
  return s.ready ? 'Připraveno' : 'Vybírá'
}

/** Řádek jednoho místa. Prvky vznikají jednou a update jen mění hodnoty, takže nikdo nepřijde o rozepsané jméno. */
class SlotRow {
  readonly root = h('div', 'slot')
  private color: HTMLButtonElement
  private name = h('span', 'slot-name')
  private input = h('input', 'field')
  private civ = h('select', 'field')
  private seat = h('select', 'field')
  private team = h('select', 'field slot-team')
  private note = h('span', 'slot-note')
  private lobby!: LobbyState
  private mine = false
  private offered: Mode | null = null // pro který režim jsou týmy ve výběru

  constructor(
    private index: number,
    local: boolean,
    act: (a: LobbyAction) => void,
  ) {
    /** Změna patří mně, nebo počítači, kterého nastavuje zakladatel. */
    const edit = (patch: { civ?: string; color?: number; team?: number | null }) =>
      act(this.mine ? { t: 'me', ...patch } : { t: 'slot', index, type: 'bot', ...patch })
    this.color = button('', 'swatch', () => edit({ color: nextColor(this.lobby, this.lobby.slots[index].color + 1, index) }))
    this.input.maxLength = MAX_NAME
    this.input.setAttribute('aria-label', 'Tvoje jméno')
    this.input.onchange = () => act({ t: 'me', name: this.input.value })
    this.input.onkeydown = (e) => {
      if (e.key === 'Enter') this.input.blur()
    }
    this.civ.append(...options([[RANDOM_CIV, civChoice(RANDOM_CIV).name], ...Object.entries(CIVS).map(([id, c]): [string, string] => [id, c.name])]))
    this.civ.setAttribute('aria-label', 'Národ')
    this.civ.onchange = () => edit({ civ: this.civ.value })

    this.team.setAttribute('aria-label', 'Tým')
    this.team.onchange = () => edit({ team: this.team.value ? Number(this.team.value) : null })

    const waiting = new Option('Čeká se na návrat', 'human')
    waiting.hidden = true
    const bots = Object.entries(LEVELS).map(([id, name]) => new Option(`Počítač, ${name}`, `bot-${id}`))
    this.seat.append(waiting, ...(local ? [] : options([['open', 'Volné místo']])), ...options([['closed', 'Zavřeno']]), ...bots)
    this.seat.setAttribute('aria-label', `Kdo hraje na místě ${index + 1}`)
    this.seat.onchange = () => {
      const [type, level] = this.seat.value.split('-') as ['open' | 'closed' | 'bot', Difficulty | undefined]
      act({ t: 'slot', index, type, level })
    }
    this.root.append(this.color, h('div', 'slot-who', this.name, this.input, this.seat), this.team, this.civ)
    if (!local) this.root.append(this.note)
  }

  /** Na výběr jsou jen týmy, které v režimu dávají smysl. */
  private offerTeams(mode: Mode): void {
    if (mode === this.offered) return
    this.offered = mode
    const teams = mode === 'bots' ? [1, 2] : teamsIn(mode)
    this.team.replaceChildren(...options([...(mode === 'teams' ? [['', 'Sám'] as [string, string]] : []), ...teams.map((t): [string, string] => [String(t), `Tým ${t}`])]))
  }

  update(lobby: LobbyState, me: number): void {
    this.lobby = lobby
    const s = lobby.slots[this.index]
    const host = lobby.host === me
    const playing = s.type === 'human' || s.type === 'bot'
    this.mine = this.index === me
    const canSeat = host && !this.mine && !(s.type === 'human' && s.online)
    const editable = this.mine || (host && s.type === 'bot')

    this.root.classList.toggle('free', !playing)
    this.root.classList.toggle('mine', this.mine)
    this.color.classList.toggle('none', !playing)
    this.color.disabled = !editable
    this.color.style.background = playing ? cssColor(s.color) : ''
    this.color.title = !playing ? '' : editable ? `${teamColorName(s.color)}, kliknutím změníš` : teamColorName(s.color)
    this.color.setAttribute('aria-label', playing ? `Barva: ${teamColorName(s.color)}` : 'Bez barvy')

    this.input.hidden = !this.mine
    if (document.activeElement !== this.input) this.input.value = s.name
    this.seat.hidden = !canSeat
    this.seat.value = s.type === 'bot' ? `bot-${s.level}` : s.type
    this.name.hidden = this.mine || (canSeat && s.type !== 'human')
    setText(this.name, describeSeat(s))

    this.team.hidden = lobby.mode === 'ffa'
    this.team.style.visibility = playing ? '' : 'hidden' // sloupec ať zůstane
    this.team.disabled = !editable || !picksTeam(lobby.mode)
    this.offerTeams(lobby.mode)
    this.team.value = String(teamOf(lobby, this.index) ?? '')

    this.civ.hidden = !playing
    this.civ.disabled = !editable
    this.civ.value = s.civ
    this.civ.title = civChoice(s.civ).hint

    const founder = this.index === lobby.host
    this.note.classList.toggle('good', s.online && (s.ready || founder))
    setText(this.note, describeState(s, founder))
  }
}

/** Skupina přepínačů, mezi kterými jde chodit šipkami. */
class Choice {
  readonly root: HTMLElement
  private inputs = new Map<string, HTMLInputElement>()

  constructor(label: string, cls: string, items: [string, string][], pick: (v: string) => void) {
    this.root = h('div', cls)
    this.root.setAttribute('role', 'radiogroup')
    this.root.setAttribute('aria-label', label)
    for (const [value, text] of items) {
      const input = h('input')
      input.type = 'radio'
      input.name = cls
      input.onchange = () => pick(value)
      this.inputs.set(value, input)
      this.root.append(h('label', 'choice', input, h('span', '', text)))
    }
  }

  update(value: string, enabled: boolean): void {
    for (const [v, input] of this.inputs) {
      input.checked = v === value
      input.disabled = !enabled
    }
  }
}

const names = (o: Record<string, { name: string }>): [string, string][] => Object.entries(o).map(([id, x]) => [id, x.name])

/** Čím se začíná, jednou větou. */
function describeStart({ stock, era }: LobbyState): string {
  const { wood, food, gold, stone } = STOCKS[stock].goods
  return `${ERAS[era].hint} Do začátku ${food} jídla, ${wood} dřeva, ${gold} zlata a ${stone} kamene.`
}

/** Místnost před zápasem. Hra proti počítači používá tu samou, jen bez rozhovoru a pozvánky. */
export class LobbyScreen {
  readonly root = h('div', 'screen lobby')
  readonly chat: Chat
  private rows: SlotRow[]
  private paper: HTMLElement
  private mode = h('select', 'field')
  private modeHint = h('p', 'note')
  private victory = h('select', 'field')
  private victoryBox = h('label', '', 'Vyhrává', this.victory)
  private pop = h('select', 'field')
  private stock = h('select', 'field')
  private era = h('select', 'field')
  private start = h('p', 'note')
  private fog = h('select', 'field')
  private speed = h('select', 'field')
  private listed = h('input')
  private wonders = h('input')
  private allTechs = h('input')
  private nature = h('select', 'field')
  private mood = h('select', 'field')
  private legends = h('input')
  private moodName = h('span')
  private natureHint = h('p', 'note')
  private lock = h('input')
  private civName = h('b')
  private civHint = h('span')
  private canvas = h('canvas')
  private types: Choice
  private sizes: Choice
  private hint = h('p', 'note')
  private seed = h('span', 'seed')
  private shuffle: HTMLButtonElement
  private go: HTMLButtonElement
  private reason = h('p', 'reason')
  private lobby: LobbyState
  private me: number
  private drawn = ''

  constructor(
    lobby: LobbyState,
    me: number,
    private on: LobbyActions,
  ) {
    this.lobby = lobby
    this.me = me
    const { code } = lobby
    const local = !code
    this.root.classList.toggle('local', local)
    this.chat = new Chat(on.chat)
    this.rows = lobby.slots.map((_, i) => new SlotRow(i, local, on.act))

    const head = h('header', 'panel lobby-head', h('h1', '', local ? 'Hra proti počítači' : `Místnost ${code}`))
    if (!local) head.append(this.inviteButton(code), this.listedBox())
    head.append(button('Nápověda', 'btn aside', () => openHelp(this.root)), button('Nastavení', 'btn', () => openSettings(this.root)))
    head.append(button(local ? 'Zpět' : 'Odejít', 'btn leave', on.leave))

    const civs = button('Přehled národů', 'btn small', () => this.showCivs())
    this.mode.append(...options(names(MODES)))
    this.mode.setAttribute('aria-label', 'Kdo hraje s kým')
    this.mode.onchange = () => on.act({ t: 'map', mode: this.mode.value as Mode })
    this.victory.append(...options([['shared', 'celé spojenectví'], ['single', 'jen jeden hráč']]))
    this.victory.onchange = () => on.act({ t: 'map', victory: this.victory.value as Victory })
    this.fog.append(...options(names(FOGS)))
    this.fog.onchange = () => on.act({ t: 'map', fog: this.fog.value as FogMode })
    this.speed.append(...options(names(SPEEDS)))
    this.speed.onchange = () => on.act({ t: 'map', speed: this.speed.value as Speed })
    this.pop.append(...options(POP_LIMITS.map((n) => [String(n), String(n)])))
    this.pop.onchange = () => on.act({ t: 'map', pop: Number(this.pop.value) as PopLimit })
    this.stock.append(...options(names(STOCKS)))
    this.stock.onchange = () => on.act({ t: 'map', stock: this.stock.value as Stock })
    this.era.append(...options(names(ERAS)))
    this.era.onchange = () => on.act({ t: 'map', era: this.era.value as Era })
    this.nature.append(...options(names(NATURES)))
    this.nature.onchange = () => on.act({ t: 'map', nature: this.nature.value as NatureLevel })
    this.mood.append(...options(names(MOODS)))
    this.mood.onchange = () => on.act({ t: 'map', mood: this.mood.value as Mood })
    this.paper = h('div', 'paper', ...this.rows.map((r) => r.root))
    const top = h('div', 'mode-row', h('h2', '', 'Hráči'), this.mode, civs)
    const left = h('div', 'lobby-left', h('section', 'panel', top, this.modeHint, this.paper, h('p', 'civ-hint', this.civName, this.civHint)))
    if (!local) left.append(h('section', 'panel lobby-chat', h('h2', '', 'Rozhovor'), this.chat.log, this.chat.input))

    const maps = Object.entries(MAPS).map(([id, m]): [string, string] => [id, m.name])
    this.types = new Choice('Typ mapy', 'map-types', maps, (v) => on.act({ t: 'map', mapType: v as MapType }))
    const sizes = Object.entries(MAP_SIZES)
    this.sizes = new Choice('Velikost mapy', 'map-sizes', sizes, (v) => on.act({ t: 'map', size: Number(v) as MapSize }))
    this.shuffle = button('Jiná mapa', 'btn small', () => on.act({ t: 'map', seed: randomSeed() }))
    // dvojnásobné rozlišení, ať je náhled ostrý i na jemném displeji
    this.canvas.width = 744
    this.canvas.height = 388
    this.canvas.setAttribute('role', 'img')
    this.canvas.setAttribute('aria-label', 'Náhled mapy')
    this.go = button('', 'btn primary wide', () => this.pressGo())
    const look = h('div', 'map-look', this.canvas, h('div', 'row seed-row', this.seed, this.shuffle))
    const pick = h('div', 'map-pick', this.types.root, this.hint, this.sizes.root)
    const right = h('div', 'lobby-right', h('section', 'panel lobby-map', look, pick), this.rules(), h('section', 'panel lobby-go', this.reason, this.go))
    this.root.append(head, h('div', 'lobby-columns', left, right))
    this.update(lobby, me)
  }

  private showCivs(): void {
    const { civ, color } = this.lobby.slots[this.me]
    openOverview(this.root, { civ, color, pick: (c) => this.on.act({ t: 'me', civ: c }) })
  }

  private inviteButton(code: string): HTMLButtonElement {
    const link = `${location.origin}/?hra=${code}`
    const b = button('Zkopírovat odkaz', 'btn', () => {
      // schránka jde jen přes HTTPS, jinak odkaz ukázat k ručnímu zkopírování
      const copied = navigator.clipboard?.writeText(link) ?? Promise.reject(new Error('bez schránky'))
      copied.then(
        () => {
          setText(b, 'Zkopírováno')
          setTimeout(() => setText(b, 'Zkopírovat odkaz'), 2000)
        },
        () => this.showLink(b, link),
      )
    })
    b.title = link
    return b
  }

  private showLink(instead: HTMLElement, link: string): void {
    const field = h('input', 'field link')
    field.readOnly = true
    field.value = link
    field.setAttribute('aria-label', 'Odkaz na místnost')
    field.onfocus = () => field.select()
    instead.replaceWith(field)
    field.focus()
    document.execCommand('copy') // funguje i bez HTTPS, když ne, zůstane označený
  }

  /** Nastavení celé hry, mění ho jen zakladatel. */
  private rules(): HTMLElement {
    const box = (input: HTMLInputElement, text: string, hint: string, key: 'wonders' | 'allTechs' | 'lock' | 'legends'): HTMLElement => {
      input.type = 'checkbox'
      input.onchange = () => this.on.act({ t: 'map', [key]: input.checked })
      const label = h('label', 'check', input, text)
      label.title = hint
      return label
    }
    const picks = h(
      'div',
      'rules',
      h('label', '', 'Mapa na začátku', this.fog),
      h('label', '', 'Doba', this.era),
      h('label', '', 'Suroviny', this.stock),
      h('label', '', 'Populace', this.pop),
      h('label', '', 'Rychlost hry', this.speed),
      this.victoryBox,
    )
    const checks = h(
      'div',
      'rule-checks',
      box(this.wonders, 'Vyhrává i div světa', 'Kdo div postaví a ubrání, vyhrává.', 'wonders'),
      box(this.allTechs, 'Všechny technologie', 'Všichni mají celý technologický strom a žádné bonusy národů.', 'allTechs'),
      box(this.lock, 'Zamčené týmy', 'Týmy se během hry nedají měnit. Bez zámku si spojence hráči domlouvají za hry.', 'lock'),
    )
    const wild = h(
      'div',
      'rules wild',
      h('label', '', 'Události přírody', this.nature),
      h('label', '', this.moodName, this.mood),
      box(this.legends, 'Legendy', 'Do zápasu zasáhnou pověsti, třeba trojský kůň, drak nebo Excalibur.', 'legends'),
    )
    const more = button('Co je co?', 'btn small', () => openHelp(this.root, this.lobby.nature === 'off' && this.lobby.legends ? 'legends' : 'nature'))
    return h('section', 'panel lobby-rules', picks, checks, this.start, wild, h('div', 'row wild-note', this.natureHint, more))
  }

  private listedBox(): HTMLElement {
    this.listed.type = 'checkbox'
    this.listed.onchange = () => this.on.act({ t: 'map', listed: this.listed.checked })
    return h('label', 'check', this.listed, 'Ukázat v seznamu místností')
  }

  private pressGo(): void {
    if (this.me === this.lobby.host) this.on.start()
    else this.on.act({ t: 'me', ready: !this.lobby.slots[this.me].ready })
  }

  update(lobby: LobbyState, me: number): void {
    this.lobby = lobby
    this.me = me
    const host = me === lobby.host
    const mine = lobby.slots[me]
    for (const r of this.rows) r.update(lobby, me)
    this.paper.classList.toggle('with-teams', lobby.mode !== 'ffa')
    this.mode.value = lobby.mode
    this.victory.value = lobby.victory
    this.victoryBox.hidden = lobby.lock
    this.pop.value = String(lobby.pop)
    this.stock.value = lobby.stock
    this.era.value = lobby.era
    setText(this.start, describeStart(lobby))
    this.fog.value = lobby.fog
    this.speed.value = lobby.speed
    this.nature.value = lobby.nature
    this.mood.value = lobby.mood
    const { mode, victory, fog, speed, pop, stock, era, wonders, allTechs, lock, nature, legends } = this
    for (const input of [mode, victory, fog, speed, pop, stock, era, wonders, allTechs, lock, nature, legends]) input.disabled = !host
    // není co ovlivnit, když je příroda i legendy vypnuté
    const idle = lobby.nature === 'off' && !lobby.legends
    this.mood.disabled = !host || idle
    this.mood.parentElement!.classList.toggle('idle', idle)
    setText(this.moodName, moodLabel(lobby))
    setText(this.natureHint, describeNature(lobby))
    this.fog.title = FOGS[lobby.fog].hint
    setText(this.modeHint, MODES[lobby.mode].hint)
    this.listed.checked = lobby.listed
    this.wonders.checked = lobby.wonders
    this.allTechs.checked = lobby.allTechs
    this.lock.checked = lobby.lock
    this.legends.checked = lobby.legends
    this.listed.disabled = !host
    setText(this.civName, civChoice(mine.civ).name)
    setText(this.civHint, civChoice(mine.civ).hint)
    this.types.update(lobby.mapType, host)
    this.sizes.update(String(lobby.size), host)
    // skutečná mapa by prozradila, co má krýt mlha
    const secret = lobby.fog === 'hidden'
    this.shuffle.hidden = !host || secret
    setText(this.seed, secret ? 'Ukázka krajiny, hrát se bude na jiné' : `Mapa ${lobby.seed}, ${lobby.size} × ${lobby.size} polí`)
    setText(this.hint, MAPS[lobby.mapType].hint)

    const block = startBlock(lobby)
    setText(this.go, host ? 'Začít hru' : mine.ready ? 'Ještě počkat' : 'Připraveno')
    this.go.disabled = host && block !== null
    setText(this.reason, host ? (block ?? sidesNote(lobby)) : mine.ready ? `Hru spustí ${lobby.slots[lobby.host].name}.` : '')
    this.drawMap()
  }

  /** Mapa se počítá znovu jen při změně, která je na ní vidět. */
  private drawMap(): void {
    const settings = matchSettings(this.lobby)
    if (this.lobby.fog === 'hidden') settings.seed = EXAMPLE_SEED
    // druhá základna je vidět, i když soupeř ještě nepřišel
    if (settings.players.length < 2) settings.players.push({ name: '', civ: 'britons', color: 6, bot: null })
    const { mapType, size, seed, players } = settings
    const key = JSON.stringify([mapType, size, seed, settings.teams, players.map((p) => [cssColor(p.color), p.civ])])
    if (key === this.drawn) return
    this.drawn = key
    requestAnimationFrame(() => {
      if (key === this.drawn) drawMapPreview(this.canvas, settings)
    })
  }
}
