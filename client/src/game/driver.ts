import { SIM_DT } from '@shared/constants'
import { randomSeed } from '@shared/lobby'
import { defaultSettings, MatchSettings, rateOf } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { answerOffers } from '@shared/sim/botDiplomacy'
import { createState, GameState } from '@shared/sim/state'
import { applyCommand, Command, step } from '@shared/sim/step'
import { ClientMsg, ServerMsg } from '@shared/protocol'
import { SnapMsg, SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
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
  readonly state: GameState // jen to, co hráč ví; mlhu už odfiltroval server nebo LocalDriver
  readonly me: number
  readonly paused: string | null // kdo hru zastavil, prázdné = já ve hře na tomhle počítači, null = běží
  pause(on: boolean): void
  command(c: Command): void
  tick(dt: number): void
}

// ---------------- LOKÁLNÍ (single-player + jednoduché AI) ----------------
/** Drží celou hru a rozhraní z ní dostává totéž, co by poslal server: jen změny a jen to, co hráč vidí. */
export class LocalDriver implements SimDriver {
  readonly world: GameState // celá pravda, rozhraní na ni nesahá
  readonly state: GameState
  readonly me = 0
  paused: string | null = null
  private encoder = new SnapshotEncoder(this.me)
  private decoder = new SnapshotDecoder(this.me)
  private pending = 0 // čas, který simulace ještě neodehrála

  constructor(readonly settings: MatchSettings = singlePlayer()) {
    this.world = createMatch(settings, randomSeed())
    this.state = createState(matchMap(settings))
    this.sync()
  }

  private sync(): void {
    this.decoder.apply(this.state, this.encoder.encode(this.world))
  }

  /** Čas zastavuje ten, kdo volá tick. */
  pause(on: boolean): void {
    this.paused = on ? '' : null
  }

  command(c: Command): void {
    applyCommand(this.world, c)
    this.sync() // i při pauze je hned vidět, co hráč zadal
  }

  /** Simulace běží po pevných krocích, aby výsledek nezávisel na FPS. Čas je skutečný, zrychlí se až tady. */
  tick(dt: number): void {
    this.pending = Math.min(this.pending + dt * rateOf(this.settings), MAX_CATCH_UP)
    const { tick } = this.world
    while (this.pending >= SIM_DT - 1e-9) {
      runBots(this.world, this.settings)
      answerOffers(this.world, this.settings)
      step(this.world, SIM_DT)
      this.pending -= SIM_DT
    }
    if (this.world.tick !== tick) this.sync()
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
  paused: string | null = null // nastavuje zpráva ze serveru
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
    this.paused = null // když pauza trvá, server to hned řekne
    clearDepleted(this.state.map, depleted)
  }

  snap(msg: SnapMsg): void {
    this.snapshots.apply(this.state, msg)
  }

  pause(on: boolean): void {
    this.send({ t: 'pause', on })
  }

  command(cmd: Command): void {
    this.send({ t: 'cmd', cmd })
  }

  tick(): void {
    /* stav řídí snapshoty ze serveru */
  }
}
