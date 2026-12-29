import { SIM_HZ } from '../../constants'
import { FEW_WORKERS, HARM_FROM, WONDER_PEACE } from '../../data/nature'
import { GameState, isWorker } from '../state'
import { pick } from './luck'

/** Kolik má kdo vesničanů, i s těmi schovanými. */
function workers(state: GameState): number[] {
  const n = state.players.map(() => 0)
  for (const e of state.entities) {
    if (e.owner < 0) continue
    if (isWorker(e)) n[e.owner]++
    for (const g of e.garrison) if (isWorker(g)) n[g.owner]++
  }
  return n
}

/** Na koho teď škodlivá událost smí mířit. */
export function eligible(state: GameState): number[] {
  const { hits } = state.nature!
  const count = workers(state)
  return state.players.filter((p) => !p.out && count[p.id] > FEW_WORKERS && hits[p.id].calmUntil <= state.tick).map((p) => p.id)
}

/** Na koho míří další škodlivá událost: na koho jich přišlo nejmíň, při shodě náhodně. Null = na nikoho teď nesmí. */
export function victim(state: GameState): number | null {
  const { hits } = state.nature!
  const open = eligible(state)
  if (!open.length) return null
  const least = Math.min(...open.map((p) => hits[p].count))
  return pick(state, open.filter((p) => hits[p].count === least))
}

/** Na koho jdou nájezdníci: kdo okradl kupce, má přednost před střídáním i klidem, ale jen dokud hraje. */
export function quarry(state: GameState): number | null {
  const { wanted } = state.nature!
  return wanted !== null && !state.players[wanted].out ? wanted : victim(state)
}

/** Smí teď začít něco škodlivého? Na začátku zápasu a těsně před vítězstvím divem ne. */
export const mayHarm = (state: GameState): boolean =>
  state.tick >= HARM_FROM * SIM_HZ && (!state.wonder || state.wonder.until - state.tick >= WONDER_PEACE * SIM_HZ)
