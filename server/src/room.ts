import type { Speed } from '@shared/match'
import { randomBytes } from 'node:crypto'
import { SIM_HZ } from '@shared/constants'
import {
  afterMatch,
  applyAction,
  cleanText,
  drawCivs,
  LobbyAction,
  LobbyState,
  MAX_CHAT,
  matchSettings,
  Newcomer,
  newLobby,
  passHost,
  playerSlots,
  randomSeed,
  seat,
  startBlock,
  unseat,
} from '@shared/lobby'
import { allied, hostile } from '@shared/sim/diplomacy'
import { Channel, ChatLine, RoomInfo, ServerMsg } from '@shared/protocol'
import { Command } from '@shared/sim/step'
import { SnapshotEncoder } from '@shared/snapshot'
import { Match } from './match'

const KEEP_SLOT = 120 * SIM_HZ // jak dlouho čeká místo na vypadlého hráče
const KEEP_EMPTY = 60 * SIM_HZ // jak dlouho přežije místnost bez lidí
const KEEP_HOST = 10 * SIM_HZ // obnovení stránky zakladatele nepřipraví o práva
const PAUSE_BEAT = SIM_HZ // jak často v pauze připomenout, že spojení žije
const CHAT_HISTORY = 50
const SLOW = 64 * 1024 // bajtů, které klient ještě nemá: změny stavu mu zatím počkají a pošlou se sloučené
const STUCK = 1024 * 1024 // tolik už nedožene, spojení končí

/** Co místnost potřebuje od spojení (WebSocket, v testech náhrada). */
export interface Socket {
  readonly readyState: number
  readonly bufferedAmount: number
  send(data: string): void
  close(): void
}

interface Member {
  token: string
  slot: number
  ws: Socket | null // null = vypadl, místo mu držíme
  away: number // kolik kroků je pryč
  snapshots: SnapshotEncoder | null // co už o zápase ví
}

export function send(ws: Socket, msg: ServerMsg): void {
  sendText(ws, JSON.stringify(msg))
}

/** Kdo zprávy nečte, toho odpojí, jinak by rostly v paměti serveru. */
function sendText(ws: Socket, data: string): void {
  if (ws.readyState !== 1) return
  if (ws.bufferedAmount > STUCK) ws.close()
  else ws.send(data)
}

/** Místnost: lidé, jejich nastavení, rozhovor a případně běžící zápas. */
export class Room {
  readonly lobby: LobbyState
  private members: Member[] = []
  private match: Match | null = null
  private seats: number[] = [] // hráč v zápase -> místo v místnosti
  private chat: { line: ChatLine; to: Member[] | null }[] = [] // null = všem
  private empty = 0
  private paused: string | null = null // kdo hru zastavil
  private beat = 0

  constructor(code: string, seed = randomSeed()) {
    this.lobby = newLobby(code, seed)
  }

  get dead(): boolean {
    return !this.members.length || this.empty >= KEEP_EMPTY
  }

  info(): RoomInfo | null {
    const { code, listed, phase, slots, host, mapType, size } = this.lobby
    if (!listed || phase !== 'lobby' || !slots.some((s) => s.type === 'open')) return null
    const max = slots.filter((s) => s.type !== 'closed').length
    return { code, host: slots[host].name, mapType, size, players: playerSlots(this.lobby).length, max }
  }

  /** Posadí nového hráče. Vrátí důvod odmítnutí, nebo null. */
  join(ws: Socket, who: Newcomer): string | null {
    if (this.lobby.phase === 'match') return 'V téhle místnosti se už hraje.'
    const slot = seat(this.lobby, who)
    if (slot === null) return 'Místnost je plná.'
    const m: Member = { token: randomBytes(16).toString('hex'), slot, ws, away: 0, snapshots: null }
    this.members.push(m)
    this.welcome(m)
    this.say(`${this.nameOf(m)} přichází.`)
    return null
  }

  /** Vrátí hráče podle tajného klíče na jeho místo. */
  rejoin(ws: Socket, token: string): boolean {
    const m = this.members.find((x) => x.token === token)
    if (!m) return false
    if (m.ws) {
      send(m.ws, { t: 'replaced' })
      m.ws.close()
    }
    const wasAway = m.ws === null
    Object.assign(m, { ws, away: 0 })
    this.empty = 0
    this.lobby.slots[m.slot].online = true
    this.welcome(m)
    if (this.match) this.enter(m, this.match)
    if (wasAway) this.say(`${this.nameOf(m)} je zpátky.`)
    return true
  }

  private welcome(m: Member): void {
    send(m.ws!, { t: 'joined', token: m.token, chat: this.chat.filter(({ to }) => !to || to.includes(m)).map(({ line }) => line) })
    this.publish()
  }

  /** Spojení spadlo, místo zatím počká. */
  drop(ws: Socket): void {
    const m = this.memberOf(ws)
    if (!m) return
    m.ws = null
    const s = this.lobby.slots[m.slot]
    s.online = false
    s.ready = false
    this.say(`${s.name} vypadl, čeká se`)
    this.publish()
  }

  /** Hráč odešel sám. */
  leave(ws: Socket): void {
    const m = this.memberOf(ws)
    if (m) this.remove(m, 'odchází')
  }

  private remove(m: Member, how: string): void {
    this.say(`${this.nameOf(m)} ${how}.`)
    this.members = this.members.filter((x) => x !== m)
    this.match?.command(this.seats.indexOf(m.slot), { type: 'resign', player: -1 })
    unseat(this.lobby, m.slot)
    this.publish()
  }

  act(ws: Socket, a: LobbyAction): void {
    const m = this.memberOf(ws)
    if (!m) return
    applyAction(this.lobby, m.slot, a)
    // zakladatel mohl uvolnit místo po vypadlém hráči
    this.members = this.members.filter((x) => this.lobby.slots[x.slot].type === 'human')
    this.publish() // i po zamítnuté změně, ať klient ukáže, co opravdu platí
  }

  canStart(ws: Socket): boolean {
    return !this.match && this.memberOf(ws)?.slot === this.lobby.host && !startBlock(this.lobby)
  }

  start(ws: Socket): void {
    if (!this.canStart(ws)) return
    this.seats = playerSlots(this.lobby)
    this.match = new Match(drawCivs(matchSettings(this.lobby)), randomSeed())
    this.paused = null
    this.lobby.phase = 'match'
    this.publish()
    for (const m of this.members) {
      m.snapshots = null
      this.enter(m, this.match)
    }
    const civs = this.match.settings.players.map((p) => p.civ)
    if (civs.includes('brnane') && civs.includes('prazaci')) this.say('Derby. Hosté ať parkují na okraji.')
  }

  /** Pošle hráči začátek zápasu. Další zprávy nesou jen změny, po návratu se proto začíná znovu od všeho. */
  private enter(m: Member, match: Match): void {
    const player = this.seats.indexOf(m.slot)
    m.snapshots = new SnapshotEncoder(player, m.snapshots?.amounts)
    if (!m.ws) return
    send(m.ws, match.init(player))
    if (this.paused === null) return
    send(m.ws, m.snapshots.encode(match.state)) // v pauze by jinak až do konce koukal na prázdnou mapu
    send(m.ws, { t: 'paused', by: this.paused })
  }

  /** Pauzu dá i zruší kdokoli, kdo ještě hraje. Příkazy zatím čekají ve frontě zápasu. */
  pause(ws: Socket, on: boolean): void {
    const m = this.memberOf(ws)
    if (!m || !this.plays(m) || on === (this.paused !== null)) return
    this.setPaused(on ? this.nameOf(m) : null)
    this.say(`${this.nameOf(m)} ${on ? 'hru pozastavuje' : 'hru znovu spouští'}.`)
  }

  private setPaused(by: string | null): void {
    this.paused = by
    this.beat = 0
    this.all({ t: 'paused', by })
  }

  private plays(m: Member): boolean {
    return this.match?.state.players[this.seats.indexOf(m.slot)]?.out === false
  }

  /** Zastavená hra. Když nezbyl nikdo, kdo by ji směl pustit, rozběhne se sama. */
  private keepPause(): void {
    const online = this.members.filter((m) => m.ws)
    if (online.length && !online.some((m) => this.plays(m))) return this.setPaused(null)
    if (++this.beat % PAUSE_BEAT === 0) this.all({ t: 'paused', by: this.paused })
  }

  /** Komu zpráva patří. Rozhoduje se tady, klient cizí zprávu nikdy nedostane. */
  private audience(m: Member, channel: Channel): Member[] | null {
    if (channel === 'all') return null
    const state = this.match?.state
    const me = this.seats.indexOf(m.slot)
    const near = channel === 'allies' ? allied : hostile
    const reads = (x: Member): boolean => {
      const p = this.seats.indexOf(x.slot)
      return p >= 0 && p !== me && !state!.players[p].out && near(state!, me, p)
    }
    // padlý píše jen všem, mohl by vidět víc než ostatní
    const to = state && me >= 0 && !state.players[me].out ? this.members.filter(reads) : []
    return to.length ? [m, ...to] : []
  }

  talk(ws: Socket, text: string, channel: Channel = 'all'): void {
    const m = this.memberOf(ws)
    const clean = cleanText(text, MAX_CHAT)
    if (!m || !clean) return
    const { name, color } = this.lobby.slots[m.slot]
    const to = this.audience(m, channel)
    if (to && !to.length) return send(ws, { t: 'error', text: `Mezi ${channel === 'allies' ? 'spojenci' : 'soupeři'} není nikdo, kdo by si zprávu přečetl.` })
    this.post({ from: { name, color }, text: clean, ...(channel !== 'all' && { channel }) }, to)
  }

  /** Ověřený příkaz do zápasu. Vlastnictví jednotek hlídá zápas. */
  command(ws: Socket, cmd: Command): void {
    const m = this.memberOf(ws)
    if (!m || !this.match) return
    const ok = this.match.command(this.seats.indexOf(m.slot), cmd)
    if (ok && cmd.type === 'resign') this.say(`${this.nameOf(m)} se vzdává.`)
  }

  /** Zápas se hýbe jen při tiku své rychlosti, výpadky hráčů počítá vždy ten běžný. */
  tick(speed: Speed = 'normal'): void {
    const deserted = !this.members.some((m) => m.ws)
    if (speed === 'normal') {
      this.checkAway()
      if (deserted) this.empty++ // bez lidí zápas stojí, do minuty se dá vrátit
      if (this.paused !== null) this.keepPause()
    }
    if (deserted || this.paused !== null || !this.match || (this.match.settings.speed ?? 'normal') !== speed) return
    this.match.tick()
    const { state } = this.match
    for (const { ws, snapshots } of this.members) {
      if (ws && snapshots && (ws.bufferedAmount <= SLOW || state.over)) send(ws, snapshots.encode(state))
    }
    if (state.over) this.finish(this.match)
  }

  private checkAway(): void {
    for (const m of this.members) {
      if (m.ws) continue
      if (this.paused !== null && m.away >= KEEP_HOST) continue // na vypadlého se dá počkat pauzou
      m.away++
      if (m.away >= KEEP_SLOT) this.remove(m, 'se už nevrátí')
    }
    this.checkHost()
  }

  /** Zakladatel odešel, nebo se dlouho nevrací. Když není komu práva předat, zkusí se to příště znovu. */
  private checkHost(): void {
    const { host } = this.lobby
    const m = this.members.find((x) => x.slot === host)
    if (m && (m.ws || m.away < KEEP_HOST)) return
    passHost(this.lobby)
    if (this.lobby.host !== host) this.publish()
  }

  /** Výsledek zůstane hráčům na obrazovce, místnost je hned připravená na další hru. */
  private finish({ state, settings }: Match): void {
    const names = state.winners.map((p) => settings.players[p].name).join(', ')
    this.match = null
    this.paused = null
    afterMatch(this.lobby, randomSeed())
    this.say(names ? `Zápas skončil, ${state.winners.length > 1 ? 'vítězové' : 'vítěz'}: ${names}.` : state.truce ? 'Zápas skončil smírem.' : 'Zápas skončil bez vítěze.')
    this.publish()
  }

  private memberOf(ws: Socket): Member | undefined {
    return this.members.find((m) => m.ws === ws)
  }

  private nameOf(m: Member): string {
    return this.lobby.slots[m.slot].name
  }

  private say(text: string): void {
    this.post({ from: null, text })
  }

  private post(line: ChatLine, to: Member[] | null = null): void {
    this.chat = [...this.chat, { line, to }].slice(-CHAT_HISTORY)
    if (!to) return this.all({ t: 'chat', line })
    for (const { ws } of to) if (ws) send(ws, { t: 'chat', line })
  }

  private publish(): void {
    for (const m of this.members) if (m.ws) send(m.ws, { t: 'room', room: this.lobby, you: m.slot })
  }

  private all(msg: ServerMsg): void {
    const data = JSON.stringify(msg)
    for (const { ws } of this.members) if (ws) sendText(ws, data)
  }
}
