import { MatchSettings } from '../match'
import { GameMap } from '../types'
import { generateMap, rotate } from './mapgen'
import { EntityKind, GameState, addPlayer, createState, spawn } from './state'

/** Krajina bez budov. Ty klient dostane od serveru. */
export const matchMap = (s: MatchSettings): GameMap => generateMap(s.seed, s.size, s.mapType, s.players.length)

/** Založí zápas. Jediné místo, kde vzniká stav hry, ať server i klient mají totéž. */
export function createMatch(s: MatchSettings): GameState {
  const state = createState(matchMap(s))
  initMatch(state)
  return state
}

/** Výchozí základna: co kde stojí vůči Town Center. Pootočí se podle rohu mapy. */
const CAMP: readonly [EntityKind, number, number][] = [
  ['townCenter', 0, 0],
  ['house', 3, -2],
  ['barracks', -1, 5],
  ['villager', 2, 0],
  ['villager', 2, 1],
  ['villager', 1, 2],
]

/** Rozmístí základny všech hráčů, pro které je mapa udělaná. */
export function initMatch(state: GameState): void {
  state.map.starts.forEach(({ x, y, turn }, owner) => {
    addPlayer(state)
    for (const [kind, ox, oy] of CAMP) {
      const [dx, dy] = rotate([ox, oy], turn)
      spawn(state, owner, kind, x + dx, y + dy)
    }
  })
}
