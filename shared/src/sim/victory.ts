import { SIM_HZ } from '../constants'
import { tell } from './customs'
import { NOTICE, allFriends, allied } from './diplomacy'
import { mark, summarize } from './score'
import { GameState, Player } from './state'

const holdsTownCenter = (state: GameState, p: number): boolean =>
  state.entities.some((e) => e.owner === p && e.kind === 'townCenter' && e.buildLeft <= 0)

/** Konec zápasu. Bez vítězů jde o remízu, nebo o smír, když se na něm živí dohodli. */
export function finish(state: GameState, winners: number[], truce = false): void {
  Object.assign(state, { over: true, winners, truce })
  state.summary = summarize(state)
}

/** S kým hráč vyhrává: s živými spojenci, v zamčených týmech i s těmi, kdo už padli. */
export function winningSide(state: GameState, player: number): number[] {
  if (state.victory === 'single') return [player]
  const team = state.diplomacy === 'locked' ? (state.teams[player] ?? null) : null
  return state.players.filter((p) => p.id === player || (team === null ? !p.out && allied(state, p.id, player) : state.teams[p.id] === team)).map((p) => p.id)
}

/** Hráč v zápase končí: přišel o město, nebo se vzdal. */
export function drop(state: GameState, p: Player, how: 'out' | 'resigned'): void {
  if (p.out) return
  p.out = true
  tell(state, how, p.id)
  mark(state, 'out', p.id)
}

/** Kdo přijde o poslední hotové Town Center, prohrál. Ostatní hrají dál, dokud jsou mezi živými nepřátelé. */
export function checkVictory(state: GameState): void {
  if (state.over || state.players.length < 2) return
  for (const p of state.players) {
    if (!p.out && !holdsTownCenter(state, p.id)) drop(state, p, 'out')
  }
  const alive = state.players.filter((p) => !p.out)
  if (!alive.length) return finish(state, [])
  if (alive.length === 1 || (state.victory === 'shared' && allFriends(state))) return finish(state, winningSide(state, alive[0].id))
  if (allFriends(state)) dissolveAll(state)
  if (alive.length === state.players.length) return
  // za rozpuštěnou armádu poraženého už nikdo body nedostane
  for (const e of state.entities) if (state.players[e.owner]?.out) Object.assign(e, { hp: 0, hurtBy: -1 })
}

/** Vyhrát může jen jeden a zbyli samí spojenci: všechna spojenectví dostanou výpověď. */
function dissolveAll(state: GameState): void {
  for (const p of state.pacts) {
    if (p.state !== 'ally' || state.players[p.a].out || state.players[p.b].out) continue
    Object.assign(p, { state: 'ending', until: state.tick + NOTICE * SIM_HZ, broke: -1 })
    tell(state, 'dissolved', p.a, undefined, { other: p.b })
  }
}
