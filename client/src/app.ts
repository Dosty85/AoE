import { afterMatch, applyAction, drawCivs, LobbyAction, LobbyState, matchSettings, newLobby, randomSeed, seat, startBlock } from '@shared/lobby'
import { CIVS, DEFAULT_CIV } from '@shared/civs'
import { MAPS, MAX_PLAYERS } from '@shared/match'
import { ChatLine, ServerMsg } from '@shared/protocol'
import { winningSide } from '@shared/sim/victory'
import { audio } from './audio/audio'
import { LocalDriver, NetDriver, SimDriver } from './game/driver'
import { GameSession } from './game/session'
import { Connection, Status } from './net/connection'
import { settings } from './settings'
import { preload } from './render/sprites'
import { firstMatch } from './guide/firstMatch'
import { hasWon, loadProfile, loadTicket, rememberWin, saveProfile, saveTicket } from './player'
import { GameChat, channelsFor } from './ui/chat'
import { h } from './ui/elements'
import { LobbyScreen } from './ui/lobby'
import { Menu } from './ui/mainMenu'
import { mutes } from './ui/mutes'
import { openOverview } from './ui/overview'
import { Banner, dialog, Toast } from './ui/notices'
import { summaryScreen } from './ui/summary'

const PRELOAD_MS = 400 // kdo si prokliká národy, nestáhne je všechny
const POLL_MS = 3000 // jak často se v menu obnovuje seznam místností

/** Cesta hráče: menu → místnost → hra → zpátky do místnosti. Jediné místo, kde se obrazovky střídají. */
export class App {
  private ui = h('div')
  private screen = h('div') // menu nebo místnost
  private cover = h('div') // výsledek zápasu a zprávy přes celou obrazovku
  private banner = new Banner()
  private toast = new Toast()

  private menu: Menu | null = null
  private lobbyUi: LobbyScreen | null = null
  private game: GameSession | null = null
  private gameChat: GameChat | null = null

  private profile = loadProfile()
  private conn: Connection
  private online = false
  private invite = new URLSearchParams(location.search).get('hra') ?? '' // kód z odkazu
  private room: LobbyState | null = null
  private you = 0
  private lines: ChatLine[] = []
  private preloading?: ReturnType<typeof setTimeout>

  constructor(
    private mount: HTMLElement,
    wsUrl: string,
  ) {
    const applySize = () => document.documentElement.style.setProperty('--ui-size', String(settings.get().uiSize))
    applySize()
    settings.subscribe(() => {
      applySize()
      if (this.room) this.lobbyUi?.update(this.room, this.you) // barvy hráčů
    })
    this.ui.id = 'ui'
    this.ui.append(this.screen, this.cover, this.banner.root, this.toast.root)
    document.body.append(this.ui)
    this.conn = new Connection(
      wsUrl,
      (msg) => this.receive(msg),
      (s) => this.setStatus(s),
    )
    const ticket = loadTicket()
    // pozvánka do jiné místnosti má přednost před návratem do staré
    if (ticket && (!this.invite || this.invite === ticket.code)) this.conn.token = ticket.token
    this.showMenu()
    // zápas proti počítači nikde uložený není, obnovením stránky by zmizel
    window.addEventListener('beforeunload', (e) => {
      if (this.local && this.game && !this.game.driver.state.over) e.preventDefault()
    })
    setInterval(() => this.menu && this.conn.send({ t: 'rooms' }), POLL_MS)
  }

  /** Hra na tomto počítači, bez serveru. */
  private get local(): boolean {
    return this.room !== null && !this.room.code
  }

  private setAddress(code: string): void {
    history.replaceState(null, '', location.pathname + (code ? `?hra=${encodeURIComponent(code)}` : ''))
  }

  // ---------- obrazovky ----------
  private showMenu(): void {
    this.closeGame()
    this.room = this.lobbyUi = null
    this.banner.show(null)
    this.setAddress(this.invite)
    this.menu = new Menu(this.profile.name, !hasWon(), {
      name: (name) => this.remember({ name }),
      first: () => this.playFirst(),
      single: () => this.playLocal(),
      create: () => this.conn.send({ t: 'create', ...this.profile }),
      civs: () => this.showCivs(),
      join: (code) => this.conn.send({ t: 'join', code, ...this.profile }),
    })
    this.screen.replaceChildren(this.menu.root)
    this.menu.setOnline(this.online)
    this.conn.open()
    this.conn.send({ t: 'rooms' })
  }

  /** Přehled národů z menu, výběr si hráč odnese do příští místnosti. */
  private showCivs(): void {
    const { civ = DEFAULT_CIV, color = 0 } = this.profile
    openOverview(this.menu!.root, { civ, color, pick: (c) => this.remember({ civ: c }) })
  }

  private showLobby(): void {
    this.closeGame()
    this.menu = null
    this.lobbyUi = new LobbyScreen(this.room!, this.you, {
      act: (a) => this.act(a),
      start: () => (this.local ? this.startLocal() : this.conn.send({ t: 'start' })),
      leave: () => this.leaveRoom(),
      chat: (text) => this.conn.send({ t: 'chat', text }),
    })
    this.screen.replaceChildren(this.lobbyUi.root)
    this.lobbyUi.chat.reset(this.lines)
    this.lobbyUi.root.querySelector<HTMLElement>('.lobby-chat input, .primary')?.focus()
    this.preload()
  }

  /** Stáhne obrázky už v místnosti, ať se po startu nečeká. Případnou chybu ukáže až start hry. */
  private preload(): void {
    clearTimeout(this.preloading)
    this.preloading = setTimeout(() => {
      if (!this.lobbyUi || !this.room) return
      const { mapType, slots, nature } = this.room
      const civs = slots.filter((s) => s.type === 'human' || s.type === 'bot').map((s) => s.civ).filter((id) => Object.hasOwn(CIVS, id)) // vylosovaný ještě není
      preload({ biome: MAPS[mapType].biome, civs, nature }).catch(() => {})
    }, PRELOAD_MS)
  }

  private remember(patch: Partial<typeof this.profile>): void {
    this.profile = { ...this.profile, ...patch }
    saveProfile(this.profile)
  }

  /** Změna v místnosti od tohoto hráče. */
  private act(a: LobbyAction): void {
    if (a.t === 'me') {
      const { name = this.profile.name, civ = this.profile.civ, color = this.profile.color } = a
      this.remember({ name, civ, color })
    }
    if (!this.local) return this.conn.send(a)
    applyAction(this.room!, this.you, a)
    this.lobbyUi?.update(this.room!, this.you)
    this.preload()
  }

  private leaveRoom(): void {
    if (!this.local) {
      this.conn.send({ t: 'leave' })
      this.forgetRoom()
    }
    this.showMenu()
  }

  private forgetRoom(): void {
    this.conn.token = null
    this.invite = ''
    saveTicket(null)
  }

  // ---------- hra proti počítači ----------
  private playLocal(): void {
    this.conn.close()
    this.online = false
    this.room = newLobby('', randomSeed())
    this.you = seat(this.room, this.profile)!
    applyAction(this.room, this.you, { t: 'slot', index: 1, type: 'bot' })
    for (let index = 2; index < MAX_PLAYERS; index++) applyAction(this.room, this.you, { t: 'slot', index, type: 'closed' })
    this.showLobby()
  }

  /** První zápas začne rovnou, bez místnosti, a vždycky s průvodcem. */
  private playFirst(): void {
    this.conn.close()
    this.online = false
    this.room = firstMatch(this.profile, randomSeed())
    this.you = this.room.host
    settings.set('guide', true)
    this.startLocal()
  }

  private startLocal(): void {
    if (!startBlock(this.room!)) this.startGame(new LocalDriver(drawCivs(matchSettings(this.room!))))
  }

  // ---------- hra ----------
  private startGame(driver: SimDriver): void {
    this.closeGame()
    this.menu = this.lobbyUi = null
    this.screen.replaceChildren(h('div', 'cover loading', h('p', '', 'Připravuji mapu…')))
    mutes.clear()
    const chat = (this.gameChat = new GameChat({
      send: this.local ? null : (text, channel) => this.conn.send({ t: 'chat', text, channel }),
      channels: () => channelsFor(driver.state, driver.me),
    }))
    this.ui.prepend(chat.root)
    this.conn.expectTraffic(!this.local)
    const game = (this.game = new GameSession(driver, this.mount, {
      over: () => this.showResult(),
      out: () => this.showOut(),
      leave: () => this.quit(),
      civs: (closed) => {
        const { players, allTechs } = driver.settings
        const { civ, color } = players[driver.me]
        const note = allTechs ? 'V téhle hře mají všichni celý strom a bonusy národů neplatí.' : ''
        openOverview(this.ui, { civ, color, note }).addEventListener('close', closed)
      },
      news: (text) => chat.add({ from: null, text }),
    }))
    game.start().then(
      () => this.game === game && this.screen.replaceChildren(),
      (err: Error) => {
        if (this.game !== game) return
        this.toast.show(err.message)
        if (this.local) this.showLobby()
        else this.leaveRoom()
      },
    )
  }

  private closeGame(): void {
    this.game?.dispose()
    this.gameChat?.dispose()
    this.game = this.gameChat = null
    this.conn.expectTraffic(false)
    this.cover.replaceChildren()
  }

  /** Odchod z rozehrané hry. */
  private quit(): void {
    if (!this.local) return this.leaveRoom()
    afterMatch(this.room!, randomSeed())
    this.showLobby()
  }

  private showOut(): void {
    const { state, me } = this.game!.driver
    const actions = [
      { label: 'Dívat se dál', run: () => this.cover.replaceChildren() },
      { label: 'Odejít', run: () => this.quit() },
    ]
    // v zamčeném týmu ještě není konec, spojenec může vyhrát za oba
    const hope = state.diplomacy === 'locked' && winningSide(state, me).some((p) => !state.players[p].out)
    const [title, text] = hope
      ? ['Tvoje město padlo', 'Tvůj tým hraje dál. Když vyhraje, vyhráváš s ním.']
      : ['Porážka', 'Tvoje město padlo, ostatní ještě hrají.']
    this.cover.replaceChildren(dialog('loss', title, text, actions))
  }

  private showResult(): void {
    const { state, settings: match, me } = this.game!.driver
    if (this.local) {
      afterMatch(this.room!, randomSeed())
      if (state.winners.includes(me)) {
        rememberWin()
        settings.set('guide', false) // kdo vyhrál, ten už vést nepotřebuje
      }
    }
    this.conn.expectTraffic(false)
    const actions = { rematch: () => this.rematch(), room: () => this.showLobby() }
    this.cover.replaceChildren(summaryScreen(state, match, me, actions))
  }

  /** Odveta: zpátky v místnosti a rovnou připravený. Když už není na koho čekat, hra hned začne. */
  private rematch(): void {
    this.showLobby()
    if (this.you !== this.room!.host) this.act({ t: 'me', ready: true })
    else if (this.local) this.startLocal()
    else if (!startBlock(this.room!)) this.conn.send({ t: 'start' })
  }

  // ---------- server ----------
  private setStatus(s: Status): void {
    this.online = s === 'online'
    this.menu?.setOnline(this.online)
    if (this.room) this.updateBanner()
  }

  /** Pruh nahoře: moje spojení, jinak na koho se čeká. */
  private updateBanner(): void {
    if (!this.online) {
      const leave = { label: 'Do menu', run: () => this.leaveRoom() }
      return this.banner.show('Spojení se přerušilo. Vracím tě zpátky do hry…', leave)
    }
    const { phase, slots } = this.room!
    const missing = phase === 'match' ? slots.filter((s) => s.type === 'human' && !s.online).map((s) => s.name) : []
    this.banner.show(missing.length ? `${missing.join(', ')}: výpadek spojení, může se vrátit. ${this.game?.driver.paused == null ? 'Hra běží dál' : 'Hra je pozastavená'}.` : null)
  }

  private receive(msg: ServerMsg): void {
    switch (msg.t) {
      case 'hello':
        if (this.conn.token) return // server odpoví místností, nebo že už není
        return this.conn.send(this.invite ? { t: 'join', code: this.invite, ...this.profile } : { t: 'rooms' })
      case 'version':
        return this.showFull('Vyšla nová verze hry', 'Obnov stránku, ať máš stejnou verzi jako ostatní.', 'Obnovit stránku', () =>
          location.reload(),
        )
      case 'replaced':
        return this.showFull('Hraješ v jiné záložce', 'Tahle se proto odpojila.', 'Hrát tady', () => {
          this.cover.replaceChildren()
          this.conn.open()
        })
      case 'rooms':
        return this.menu?.setRooms(msg.rooms)
      case 'joined':
        this.conn.token = msg.token
        this.lines = msg.chat
        this.lobbyUi?.chat.reset(this.lines)
        return
      case 'room':
        return this.updateRoom(msg.room, msg.you)
      case 'chat':
        this.lines = [...this.lines, msg.line].slice(-50)
        this.lobbyUi?.chat.add(msg.line)
        this.gameChat?.add(msg.line)
        return this.chime(msg.line)
      case 'gone':
        return this.roomGone()
      case 'error':
        this.toast.show(msg.text)
        // neplatnou pozvánku ať obnovení stránky nezkouší dokola
        if (this.menu && this.invite) this.setAddress((this.invite = ''))
        return
      case 'init':
        if (this.game && !this.game.driver.state.over) (this.game.driver as NetDriver).resume(msg.depleted)
        else this.startGame(new NetDriver(msg, (m) => this.conn.send(m)))
        if (this.game) this.conn.expectTraffic(true)
        return this.updateBanner()
      case 'paused':
        if (this.game) (this.game.driver as NetDriver).paused = msg.by
        return this.updateBanner()
      case 'snap':
        if (this.game) (this.game.driver as NetDriver).snap(msg)
    }
  }

  private chime({ from }: ChatLine): void {
    if (!from || from.color === this.room?.slots[this.you].color || (this.gameChat && mutes.has(from.color))) return
    audio.play('chat')
  }

  private updateRoom(room: LobbyState, you: number): void {
    if (!this.room) {
      this.invite = room.code
      saveTicket({ token: this.conn.token!, code: room.code })
      this.setAddress(room.code)
    }
    this.room = room
    this.you = you
    this.updateBanner()
    if (this.lobbyUi) {
      this.lobbyUi.update(room, you)
      this.preload()
    } else if (room.phase === 'lobby' && !this.game?.driver.state.over) this.showLobby() // i když zápas skončil, zatímco byl hráč pryč
  }

  /** Místnost zmizela: server se restartoval, nebo v ní dlouho nikdo nebyl. */
  private roomGone(): void {
    const { invite, room } = this
    this.forgetRoom()
    if (!room && invite) {
      this.invite = invite
      return this.conn.send({ t: 'join', code: invite, ...this.profile })
    }
    this.showMenu()
    this.toast.show('Místnost už neexistuje. Server se restartoval, nebo v ní dlouho nikdo nebyl.')
  }

  private showFull(title: string, text: string, label: string, run: () => void): void {
    this.screen.querySelector('dialog')?.close() // jinak by zprávu zakrylo
    this.cover.replaceChildren(dialog('', title, text, [{ label, run }]))
  }
}
