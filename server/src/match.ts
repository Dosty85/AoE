import { SIM_DT } from '@shared/constants'
import { MatchSettings } from '@shared/match'
import { ServerMsg } from '@shared/protocol'
import { runBots } from '@shared/sim/ai'
import { answerOffers } from '@shared/sim/botDiplomacy'
import { createMatch } from '@shared/sim/setup'
import { GameState } from '@shared/sim/state'
import { applyCommand, Command, step } from '@shared/sim/step'
import { authorize } from './authorize'

/** Jeden běžící zápas. Neví nic o spojeních, jen o hráčích podle pořadí. */
export class Match {
  readonly state: GameState
  private queue: Command[] = []
  private resources: number[] // dlaždice, na kterých ještě je zdroj
  private depleted: number[] = []

  constructor(readonly settings: MatchSettings) {
    this.state = createMatch(settings)
    this.resources = this.state.map.tiles.flatMap((t, i) => (t.resource ? [i] : []))
  }

  /** Zařadí příkaz, když na něj hráč má právo. */
  command(player: number, cmd: Command): boolean {
    const safe = authorize(this.state, cmd, player)
    if (safe) this.queue.push(safe)
    return safe !== null
  }

  init(player: number): ServerMsg {
    return { t: 'init', settings: this.settings, you: player, depleted: this.depleted }
  }

  /** Posune zápas o krok. Vrátí nově vytěžené dlaždice. */
  tick(): number[] {
    for (const cmd of this.queue) applyCommand(this.state, cmd)
    this.queue.length = 0
    runBots(this.state, this.settings)
    answerOffers(this.state, this.settings)
    step(this.state, SIM_DT)
    return this.collectDepleted()
  }

  private collectDepleted(): number[] {
    const { tiles } = this.state.map
    const gone = this.resources.filter((i) => !tiles[i].resource)
    if (gone.length) {
      this.resources = this.resources.filter((i) => tiles[i].resource)
      this.depleted.push(...gone)
    }
    return gone
  }
}
