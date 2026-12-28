import { SIM_DT } from '@shared/constants'
import { defaultSettings, MatchSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { answerOffers } from '@shared/sim/botDiplomacy'
import { createState, GameState } from '@shared/sim/state'
import { applyCommand, Command, step } from '@shared/sim/step'
import { ClientMsg, ServerMsg } from '@shared/protocol'
import { SnapMsg, SnapshotDecoder } from '@shared/snapshot'
import { createMatch, matchMap } from '@shared/sim/setup'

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
      answerOffers(this.state, this.settings)
      step(this.state, SIM_DT)
      this.pending -= SIM_DT
    }
  }
}

// ---------------- SÍŤOVÝ (autoritativní server) ----------------
function clearDepleted(map: GameState['map'], depleted: number[]): void {
  for (const idx of depleted) {
    const t = map.tiles[idx]
    if (t) Object.assign(t, { resource: null, amount: 0, blocked: t.terrain === 'water' })
  }
}

export class NetDriver implements SimDriver {
  readonly settings: MatchSettings
  readonly state: GameState
  readonly me: number
  private snapshots: SnapshotDecoder

  constructor(
    { settings, you, depleted }: Extract<ServerMsg, { t: 'init' }>,
    private send: (msg: ClientMsg) => void,
  ) {
    this.settings = settings
    this.state = createState(matchMap(settings))
    this.me = you
    this.snapshots = new SnapshotDecoder(you)
    this.resume(depleted)
  }

  /** Po návratu ze ztraceného spojení dožene, co se mezitím vytěžilo. Zbytek přinese první úplná zpráva. */
  resume(depleted: number[]): void {
    clearDepleted(this.state.map, depleted)
  }

  snap(msg: SnapMsg): void {
    this.snapshots.apply(this.state, msg)
  }

  command(cmd: Command): void {
    this.send({ t: 'cmd', cmd })
  }

  tick(): void {
    /* stav řídí snapshoty ze serveru */
  }
}
