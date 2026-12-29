import { SIM_DT } from '@shared/constants'
import { MatchSettings } from '@shared/match'
import { ServerMsg } from '@shared/protocol'
import { runBots } from '@shared/sim/ai'
import { answerOffers } from '@shared/sim/botDiplomacy'
import { createMatch } from '@shared/sim/setup'
import { knownCleared } from '@shared/sim/sight'
import { GameState } from '@shared/sim/state'
import { applyCommand, Command, step } from '@shared/sim/step'
import { authorize } from './authorize'

const QUEUE = 40 // příkazů jednoho hráče, další se zahodí
// Hledání cest pro stovky jednotek trvá desítky milisekund. Kdo svůj díl vyčerpá, toho příkazy počkají na další krok.
const UNITS_PER_TICK = 30
const UNITS_AT_ONCE = 600

/** Kolik práce příkaz stojí, v jednotkách, které dostanou rozkaz. */
const weight = (cmd: Command): number => ('ids' in cmd ? cmd.ids.length : 0) + 1

/** Jeden běžící zápas. Neví nic o spojeních, jen o hráčích podle pořadí. */
export class Match {
  readonly state: GameState
  private queue: { player: number; cmd: Command }[] = []
  private credit: number[]

  /** `secret` = tajné číslo pro přírodu. Do `settings` nepatří, ty dostanou klienti. */
  constructor(readonly settings: MatchSettings, secret?: number) {
    this.state = createMatch(settings, secret)
    this.credit = this.state.players.map(() => UNITS_AT_ONCE)
  }

  /** Zařadí příkaz, když na něj hráč má právo. */
  command(player: number, cmd: Command): boolean {
    if (cmd.type === 'resign') return this.resign(player)
    const safe = authorize(this.state, cmd, player)
    if (!safe || this.queue.filter((q) => q.player === player).length >= QUEUE) return false
    this.queue.push({ player, cmd: safe })
    return true
  }

  /** Vzdát se jde jen jednou a hned, co čekalo ve frontě, už nemá smysl. */
  private resign(player: number): boolean {
    if (!this.state.players[player] || this.state.players[player].out || this.queue.some((q) => q.player === player && q.cmd.type === 'resign')) return false
    this.queue = [...this.queue.filter((q) => q.player !== player), { player, cmd: { type: 'resign', player } }]
    return true
  }

  init(player: number): ServerMsg {
    return { t: 'init', settings: this.settings, you: player, depleted: knownCleared(this.state, player) }
  }

  /** Posune zápas o krok. */
  tick(): void {
    this.credit = this.credit.map((c) => Math.min(UNITS_AT_ONCE, c + UNITS_PER_TICK))
    this.queue = this.queue.filter(({ player, cmd }) => {
      if (this.credit[player] <= 0 && cmd.type !== 'resign') return true
      // než na příkaz došlo, mohla jednotka změnit majitele
      const safe = authorize(this.state, cmd, player)
      if (safe) {
        this.credit[player] -= weight(safe)
        applyCommand(this.state, safe)
      }
      return false
    })
    runBots(this.state, this.settings)
    answerOffers(this.state, this.settings)
    step(this.state, SIM_DT)
  }
}
