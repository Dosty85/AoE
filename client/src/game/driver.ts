import { SIM_DT } from '@shared/constants'
import { defaultSettings, MatchSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { createState, Entity, GameState } from '@shared/sim/state'
import { applyCommand, Command, step } from '@shared/sim/step'
import { EntitySnap, ServerMsg } from '@shared/protocol'
import { createMatch } from '@shared/sim/setup'

const MAX_CATCH_UP = 0.25 // s; po delším záseku se hra nedohání skokem

function singlePlayer(): MatchSettings {
  const s = defaultSettings()
  s.players[1] = { ...s.players[1], name: 'Počítač', bot: 'medium' }
  return s
}

/** Abstrakce nad zdrojem simulace — lokální (single-player) nebo síťový (server). */
export interface SimDriver {
  readonly settings: MatchSettings
  readonly state: GameState
  readonly me: number
  command(c: Command): void
  tick(dt: number): void
}

// ---------------- LOKÁLNÍ (single-player + jednoduché AI) ----------------
export class LocalDriver implements SimDriver {
  readonly state: GameState
  readonly me = 0
  private pending = 0 // čas, který simulace ještě neodehrála

  constructor(readonly settings: MatchSettings = singlePlayer()) {
    this.state = createMatch(settings)
  }

  command(c: Command): void {
    applyCommand(this.state, c)
  }

  /** Simulace běží po pevných krocích, aby výsledek nezávisel na FPS. */
  tick(dt: number): void {
    this.pending = Math.min(this.pending + dt, MAX_CATCH_UP)
    while (this.pending >= SIM_DT - 1e-9) {
      runBots(this.state, this.settings)
      step(this.state, SIM_DT)
      this.pending -= SIM_DT
    }
  }
}

// ---------------- SÍŤOVÝ (autoritativní server) ----------------
function fromSnap(es: EntitySnap): Entity {
  return {
    id: es.id,
    owner: es.owner,
    kind: es.kind,
    x: es.x,
    y: es.y,
    hp: es.hp,
    maxHp: es.maxHp,
    speed: 0,
    path: [],
    task: 'idle',
    gather: null,
    carry: 0,
    carryKind: null,
    harvestT: 0,
    target: null,
    atkCd: 0,
    pathCd: 0,
    aggro: false,
    queue: [],
    rally: null,
    buildLeft: es.buildLeft,
    radius: es.radius,
    act: es.act,
    face: es.face,
  }
}

function clearDepleted(map: GameState['map'], depleted: number[]): void {
  for (const idx of depleted) {
    const t = map.tiles[idx]
    if (t) Object.assign(t, { resource: null, amount: 0, blocked: false })
  }
}

export class NetDriver implements SimDriver {
  readonly state: GameState
  readonly me: number
  private ws: WebSocket

  private constructor(ws: WebSocket, readonly settings: MatchSettings, state: GameState, me: number) {
    this.ws = ws
    this.state = state
    this.me = me
    ws.onmessage = (ev) => this.onMessage(ev.data as string)
  }

  static connect(url: string): Promise<NetDriver> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url)
      ws.onerror = () => reject(new Error('WebSocket chyba — běží server? (npm run server)'))
      ws.onmessage = (ev) => {
        const msg: ServerMsg = JSON.parse(ev.data as string)
        if (msg.t === 'init') {
          const { map } = createMatch(msg.settings)
          clearDepleted(map, msg.depleted)
          resolve(new NetDriver(ws, msg.settings, createState(map), msg.you))
        } else if (msg.t === 'full') {
          reject(new Error('Hra je plná, zkus to později.'))
        }
      }
    })
  }

  private onMessage(data: string): void {
    const msg: ServerMsg = JSON.parse(data)
    if (msg.t !== 'snap') return
    this.state.tick = msg.tick
    this.state.entities = msg.ents.map(fromSnap)
    this.state.players = msg.players.map((p, i) => ({ id: i, wood: p.wood, food: p.food, gold: p.gold, stone: p.stone }))
    this.state.over = msg.over
    this.state.winner = msg.winner
    clearDepleted(this.state.map, msg.depleted)
  }

  command(c: Command): void {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ t: 'cmd', cmd: c }))
  }

  tick(): void {
    /* stav řídí snapshoty ze serveru */
  }
}
