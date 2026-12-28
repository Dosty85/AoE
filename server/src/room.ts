import type { WebSocket } from 'ws'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { defaultSettings, MatchSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { GameState } from '@shared/sim/state'
import { applyCommand, Command, step } from '@shared/sim/step'
import { createMatch } from '@shared/sim/setup'
import { ServerMsg } from '@shared/protocol'
import { SnapshotEncoder } from '@shared/snapshot'
import { authorize } from './authorize'
import { parseCommand } from './validate'

const ABANDON_TICKS = 60 * SIM_HZ

interface Client {
  ws: WebSocket
  player: number
  snapshots: SnapshotEncoder // co už tenhle klient ví
}

export class Room {
  private state!: GameState
  private referenceMap!: GameState['map']
  private depleted = new Set<number>()
  private clients: Client[] = []
  private queue: Command[] = []
  private timer: ReturnType<typeof setInterval> | null = null
  private emptyTicks = 0
  readonly maxPlayers = 2

  readonly settings: MatchSettings

  constructor(seed = 12345) {
    this.settings = defaultSettings({ seed })
    this.reset()
  }

  private reset(): void {
    this.state = createMatch(this.settings)
    this.referenceMap = createMatch(this.settings).map // baseline pro detekci vytěžených dlaždic
    this.depleted.clear()
    this.queue.length = 0
    this.emptyTicks = 0
  }

  start(): void {
    if (this.timer) return
    this.timer = setInterval(() => this.tick(), 1000 / SIM_HZ)
  }

  /** Přidá hráče do volného slotu. Když je plno, spojení odmítne a vrátí null. */
  addClient(ws: WebSocket): number | null {
    if (this.state.over) this.startNewMatch()
    const taken = new Set(this.clients.map((c) => c.player))
    let player = 0
    while (taken.has(player)) player++
    if (player >= this.maxPlayers) {
      this.send(ws, { t: 'full' })
      ws.close()
      return null
    }
    this.clients.push({ ws, player, snapshots: new SnapshotEncoder(player) })
    this.emptyTicks = 0
    this.send(ws, {
      t: 'init',
      settings: this.settings,
      you: player,
      depleted: [...this.depleted],
    })
    return player
  }

  /** Dohraný zápas skončí s prvním, kdo přijde hrát znovu. Ostatním zůstane na obrazovce výsledek. */
  private startNewMatch(): void {
    const old = this.clients
    this.clients = []
    for (const c of old) c.ws.close()
    this.reset()
  }

  removeClient(ws: WebSocket): void {
    this.clients = this.clients.filter((c) => c.ws !== ws)
  }

  /** Příkaz od klienta — ověř tvar a vlastnictví, pak zařaď. */
  receive(ws: WebSocket, raw: unknown): void {
    const client = this.clients.find((c) => c.ws === ws)
    const cmd = parseCommand(raw)
    if (!client || !cmd) return
    const safe = authorize(this.state, cmd, client.player)
    if (safe) this.queue.push(safe)
  }

  private tick(): void {
    if (!this.clients.length) {
      // prázdná hra stojí; po minutě ji zahodíme, do té doby se dá vrátit (třeba po obnovení stránky)
      if (++this.emptyTicks === ABANDON_TICKS) this.reset()
      return
    }
    for (const cmd of this.queue) applyCommand(this.state, cmd)
    this.queue.length = 0
    runBots(this.state, this.settings)
    step(this.state, SIM_DT)
    this.broadcast()
  }

  private collectDepleted(): number[] {
    const out: number[] = []
    const tiles = this.state.map.tiles
    const ref = this.referenceMap.tiles
    for (let i = 0; i < tiles.length; i++) {
      if (ref[i].resource && !tiles[i].resource && !this.depleted.has(i)) {
        this.depleted.add(i)
        out.push(i)
      }
    }
    return out
  }

  private send(ws: WebSocket, msg: ServerMsg): void {
    ws.send(JSON.stringify(msg))
  }

  private broadcast(): void {
    const depleted = this.collectDepleted()
    for (const c of this.clients) {
      if (c.ws.readyState === 1) this.send(c.ws, c.snapshots.encode(this.state, depleted))
    }
  }
}
