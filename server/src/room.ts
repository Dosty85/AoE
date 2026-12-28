import type { WebSocket } from 'ws'
import { MAP_SIZE, SIM_DT, SIM_HZ } from '@shared/constants'
import { generateMap } from '@shared/sim/mapgen'
import { createState, entityById, GameState, isUnit } from '@shared/sim/state'
import { applyCommand, Command, step } from '@shared/sim/step'
import { clearBaseAreas, initMatch } from '@shared/sim/setup'
import { makeSnapshot, ServerMsg } from '@shared/protocol'
import { parseCommand } from './validate'

const ABANDON_TICKS = 60 * SIM_HZ

interface Client {
  ws: WebSocket
  player: number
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

  constructor(readonly seed = 12345) {
    this.reset()
  }

  private reset(): void {
    this.state = createState(generateMap(this.seed, MAP_SIZE))
    initMatch(this.state, this.maxPlayers)
    this.referenceMap = generateMap(this.seed, MAP_SIZE) // baseline pro detekci vytěžených dlaždic
    clearBaseAreas(this.referenceMap, this.maxPlayers)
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
    this.clients.push({ ws, player })
    this.emptyTicks = 0
    this.send(ws, {
      t: 'init',
      seed: this.seed,
      size: MAP_SIZE,
      you: player,
      players: this.maxPlayers,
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
    const safe = this.sanitize(cmd, client.player)
    if (safe) this.queue.push(safe)
  }

  private ownsAll(ids: number[], player: number): number[] {
    return ids.filter((id) => {
      const e = entityById(this.state, id)
      return e && e.owner === player && isUnit(e.kind)
    })
  }

  private sanitize(cmd: Command, player: number): Command | null {
    switch (cmd.type) {
      case 'move':
      case 'gather':
      case 'attack': {
        const ids = this.ownsAll(cmd.ids, player)
        if (!ids.length) return null
        if (cmd.type === 'attack' && entityById(this.state, cmd.targetId)?.owner === player) return null
        return { ...cmd, ids }
      }
      case 'train': {
        const b = entityById(this.state, cmd.buildingId)
        if (!b || b.owner !== player) return null
        return cmd
      }
      case 'build':
        return { ...cmd, player } // vynuť odesílatele
      default:
        return null
    }
  }

  private tick(): void {
    if (!this.clients.length) {
      // prázdná hra stojí; po minutě ji zahodíme, do té doby se dá vrátit (třeba po obnovení stránky)
      if (++this.emptyTicks === ABANDON_TICKS) this.reset()
      return
    }
    for (const cmd of this.queue) applyCommand(this.state, cmd)
    this.queue.length = 0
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
    const msg = JSON.stringify(makeSnapshot(this.state, this.collectDepleted()))
    for (const c of this.clients) {
      if (c.ws.readyState === 1) c.ws.send(msg)
    }
  }
}
