import type { Speed } from '@shared/match'
import { randomInt } from 'node:crypto'
import { ClientMsg, PROTOCOL, RoomInfo } from '@shared/protocol'
import { Bucket } from './limit'
import { parseMessage } from './messages'
import { Room, send, Socket } from './room'

export const LIMITS = {
  connections: 400,
  connectionsPerIp: 16, // škola nebo kancelář za jednou adresou se vejde
  rooms: 60,
  roomsPerIp: 4,
  helloMs: 10_000, // kdo se do té doby nepředstaví, ten nehraje
  flood: 300, // tolik zahozených zpráv a spojení končí
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // bez I, O, 0 a 1, pletou se
const CODE_LENGTH = 5

interface Session {
  ws: Socket
  ip: string
  since: number
  hello: boolean
  room: Room | null
  dropped: number
  all: Bucket
  commands: Bucket
  chat: Bucket
  pauses: Bucket
  doors: Bucket // zakládání a hledání místností
}

/** Vstup do hry: kdo je připojený, jaké jsou místnosti a co komu projde. */
export class Gateway {
  private sessions = new Map<Socket, Session>()
  private rooms = new Map<string, { room: Room; ip: string }>()
  private starts = new Map<string, Bucket>() // začátky zápasů podle adresy, nové spojení limit neobnoví

  constructor(private now: () => number = Date.now) {}

  /** Přijme spojení. False = je jich moc, volající ho má zavřít. */
  connect(ws: Socket, ip: string): boolean {
    const same = [...this.sessions.values()].filter((s) => s.ip === ip).length
    if (this.sessions.size >= LIMITS.connections || same >= LIMITS.connectionsPerIp) {
      send(ws, { t: 'error', text: 'Z téhle adresy je připojených moc hráčů.' })
      return false
    }
    const bucket = (rate: number, burst: number) => new Bucket(rate, burst, this.now)
    this.sessions.set(ws, {
      ws,
      ip,
      since: this.now(),
      hello: false,
      room: null,
      dropped: 0,
      all: bucket(40, 80),
      commands: bucket(20, 40),
      chat: bucket(0.7, 5),
      pauses: bucket(0.2, 4),
      doors: bucket(0.5, 6),
    })
    return true
  }

  disconnect(ws: Socket): void {
    this.sessions.get(ws)?.room?.drop(ws)
    this.sessions.delete(ws)
  }

  receive(ws: Socket, raw: string): void {
    const s = this.sessions.get(ws)
    if (!s) return
    if (!s.all.take()) {
      if (++s.dropped >= LIMITS.flood) ws.close()
      return
    }
    const msg = parseMessage(raw)
    if (!msg) return
    try {
      if (msg.t === 'hello') this.hello(s, msg)
      else if (s.hello) this.handle(s, msg)
    } catch (err) {
      // neodchycená chyba by shodila celý proces i s ostatními zápasy
      console.error(`[server] zpráva ${msg.t} spadla:`, err)
      if (s.room) this.close(s.room.lobby.code, s.room)
    }
  }

  private hello(s: Session, msg: Extract<ClientMsg, { t: 'hello' }>): void {
    if (s.hello) return
    if (msg.v !== PROTOCOL) {
      send(s.ws, { t: 'version' })
      s.ws.close()
      return
    }
    s.hello = true
    send(s.ws, { t: 'hello' })
    if (!msg.token) return
    for (const { room } of this.rooms.values()) {
      if (!room.rejoin(s.ws, msg.token)) continue
      s.room = room
      return
    }
    send(s.ws, { t: 'gone' })
  }

  private handle(s: Session, msg: Exclude<ClientMsg, { t: 'hello' }>): void {
    const { ws, room } = s
    switch (msg.t) {
      case 'rooms':
        return send(ws, { t: 'rooms', rooms: this.list() })
      case 'create':
        return this.create(s, msg)
      case 'join':
        return this.join(s, msg)
      case 'leave':
        room?.leave(ws)
        s.room = null
        return
      case 'start':
        return this.start(s)
      case 'chat':
        if (s.chat.take()) room?.talk(ws, msg.text, msg.channel)
        else send(ws, { t: 'error', text: 'Píšeš moc rychle, chvíli počkej.' })
        return
      case 'pause':
        // rozběhnout hru jde vždycky, omezuje se jen zastavování
        if (!msg.on || s.pauses.take()) room?.pause(ws, msg.on)
        else send(ws, { t: 'error', text: 'Moc pauz za sebou, chvíli počkej.' })
        return
      case 'cmd':
        if (s.commands.take()) room?.command(ws, msg.cmd)
        return
      default:
        room?.act(ws, msg)
    }
  }

  list(): RoomInfo[] {
    return [...this.rooms.values()].flatMap(({ room }) => room.info() ?? [])
  }

  private create(s: Session, msg: Extract<ClientMsg, { t: 'create' }>): void {
    if (s.room) return
    const refuse = (text: string) => send(s.ws, { t: 'error', text })
    if (!s.doors.take()) return refuse('Moc pokusů za sebou, chvíli počkej.')
    if ([...this.rooms.values()].filter((r) => r.ip === s.ip).length >= LIMITS.roomsPerIp) {
      return refuse('Máš otevřených moc místností, nejdřív některou opusť.')
    }
    if (this.rooms.size >= LIMITS.rooms) return refuse('Server je plný, zkus to za chvíli.')
    const room = new Room(this.freeCode())
    this.rooms.set(room.lobby.code, { room, ip: s.ip })
    room.join(s.ws, msg)
    s.room = room
  }

  /** Postavit velkou mapu trvá i desetinu sekundy a server na to stojí. */
  private start({ ws, ip, room }: Session): void {
    if (!room?.canStart(ws)) return
    const bucket = this.starts.get(ip) ?? new Bucket(0.2, 6, this.now)
    this.starts.set(ip, bucket)
    if (bucket.take()) room.start(ws)
    else send(ws, { t: 'error', text: 'Moc zápasů za sebou, chvíli počkej.' })
  }

  private join(s: Session, msg: Extract<ClientMsg, { t: 'join' }>): void {
    if (s.room) return
    const refuse = (text: string) => send(s.ws, { t: 'error', text })
    if (!s.doors.take()) return refuse('Moc pokusů za sebou, chvíli počkej.')
    const found = this.rooms.get(msg.code.trim().toUpperCase())
    if (!found) return refuse('Taková místnost není. Zkontroluj kód.')
    const reason = found.room.join(s.ws, msg)
    if (reason) return refuse(reason)
    s.room = found.room
  }

  private freeCode(): string {
    for (;;) {
      const code = Array.from({ length: CODE_LENGTH }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('')
      if (!this.rooms.has(code)) return code
    }
  }

  /** Jeden krok všech zápasů dané rychlosti. Chyba v jednom nesmí shodit ostatní. */
  tick(speed: Speed = 'normal'): void {
    for (const [code, { room }] of this.rooms) {
      try {
        room.tick(speed)
      } catch (err) {
        console.error(`[server] místnost ${code} spadla:`, err)
        this.close(code, room)
        continue
      }
      if (room.dead) this.close(code, room)
    }
    if (speed !== 'normal') return
    for (const [ip, bucket] of this.starts) if (bucket.full) this.starts.delete(ip)
    for (const s of this.sessions.values()) {
      if (!s.hello && this.now() - s.since > LIMITS.helloMs) s.ws.close()
    }
  }

  private close(code: string, room: Room): void {
    this.rooms.delete(code)
    for (const s of this.sessions.values()) {
      if (s.room !== room) continue
      s.room = null
      send(s.ws, { t: 'gone' })
    }
  }
}
