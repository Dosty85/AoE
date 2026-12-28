import { SIM_DT } from '@shared/constants'
import { defaultSettings, MatchSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { createState, Entity, GameState } from '@shared/sim/state'
import { applyCommand, Command, step } from '@shared/sim/step'
import { ClientMsg, EntitySnap, ServerMsg } from '@shared/protocol'
import { createMatch } from '@shared/sim/setup'

const MAX_CATCH_UP = 0.25 // s; po delším záseku se hra nedohání skokem

function singlePlayer(): MatchSettings {
  const s = defaultSettings()
  s.players[1] = { ...s.players[1], name: 'Počítač', bot: 'medium' }
  return s
}

/** Abstrakce nad zdrojem simulace — lokální (single-player) nebo síťový (server). */
export interface SimDriver {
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

type Init = Extract<ServerMsg, { t: 'init' }>
type Snap = Extract<ServerMsg, { t: 'snap' }>

export class NetDriver implements SimDriver {
  readonly state: GameState
  readonly me: number

  constructor(
    { settings, you, depleted }: Init,
    private send: (msg: ClientMsg) => void,
  ) {
    this.state = createState(createMatch(settings).map)
    this.me = you
    this.resume(depleted)
  }

  /** Po návratu ze ztraceného spojení dožene, co se mezitím vytěžilo. */
  resume(depleted: number[]): void {
    clearDepleted(this.state.map, depleted)
  }

  snap(msg: Snap): void {
    this.state.tick = msg.tick
    this.state.entities = msg.ents.map(fromSnap)
    this.state.players = msg.players.map((p, i) => ({ id: i, wood: p.wood, food: p.food, gold: p.gold, stone: p.stone }))
    this.state.over = msg.over
    this.state.winner = msg.winner
    clearDepleted(this.state.map, msg.depleted)
  }

  command(cmd: Command): void {
    this.send({ t: 'cmd', cmd })
  }

  tick(): void {
    /* stav řídí snapshoty ze serveru */
  }
}
