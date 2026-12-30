import { SIM_HZ } from '../../constants'
import { FEW_WORKERS, HARM_FROM, WONDER_PEACE, calmOf } from '../../data/nature'
import type { NatureEvent } from '../nature'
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

/** Má tolik vesničanů, že po škodlivé události neprohraje? */
export const isStrong = (state: GameState, player: number): boolean => workers(state)[player] > FEW_WORKERS

/** Škodlivá událost si našla oběť: počítá se jí do střídání a po ní má klid. */
export function countHit(state: GameState, { targets: [who], until }: NatureEvent): void {
  const { hits, level } = state.nature!
  hits[who].count++
  hits[who].calmUntil = Math.max(hits[who].calmUntil, until + calmOf(level) * SIM_HZ)
}

/** Na koho teď škodlivá událost smí mířit. */
export function eligible(state: GameState): number[] {
  const { hits } = state.nature!
  const count = workers(state)
  return state.players.filter((p) => !p.out && count[p.id] > FEW_WORKERS && hits[p.id].calmUntil <= state.tick).map((p) => p.id)
}

/** Na koho míří další škodlivá událost: na koho jich přišlo nejmíň, při shodě náhodně. Null = na nikoho teď nesmí. `spare` se vynechá. */
export function victim(state: GameState, spare: number | null = null): number | null {
  const { hits } = state.nature!
  const open = eligible(state).filter((p) => p !== spare)
  if (!open.length) return null
  const least = Math.min(...open.map((p) => hits[p].count))
  return pick(state, open.filter((p) => hits[p].count === least))
}

/** Kdo okradl kupce, na toho jdou nájezdníci přednostně. Null = nikdo takový není, nebo na něj teď nic škodlivého nesmí a hledaný zůstává. */
export function thief(state: GameState): number | null {
  const nature = state.nature!
  if (nature.wanted !== null && state.players[nature.wanted].out) nature.wanted = null
  return nature.wanted !== null && eligible(state).includes(nature.wanted) ? nature.wanted : null
}

/** Smí teď začít něco škodlivého? Na začátku zápasu a těsně před vítězstvím divem ne. */
export const mayHarm = (state: GameState): boolean =>
  state.tick >= HARM_FROM * SIM_HZ && (!state.wonder || state.wonder.until - state.tick >= WONDER_PEACE * SIM_HZ)
