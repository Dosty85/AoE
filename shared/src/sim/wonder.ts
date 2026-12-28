import { SIM_HZ } from '../constants'
import { tell } from './customs'
import { GameState } from './state'

export const WONDER_SECONDS = 300

/** Kdo postaví div a ubrání ho po celou dobu, vyhrál. Zboření odpočet zruší. */
export function wonderSystem(state: GameState): void {
  if (!state.wonders) return
  const { wonder } = state
  if (!wonder) {
    const built = state.entities.find((e) => e.kind === 'wonder' && e.buildLeft <= 0)
    if (!built) return
    state.wonder = { id: built.id, player: built.owner, until: state.tick + WONDER_SECONDS * SIM_HZ }
    tell(state, 'wonder', built.owner, built)
  } else if (!state.entities.some((e) => e.id === wonder.id)) {
    state.wonder = null
    tell(state, 'wonderLost', wonder.player)
  } else if (state.tick >= wonder.until) {
    for (const p of state.players) p.out ||= p.id !== wonder.player
  }
}
