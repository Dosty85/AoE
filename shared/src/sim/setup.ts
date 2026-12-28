import { GameMap } from '../types'
import { MatchSettings } from '../match'
import { generateMap } from './mapgen'
import { GameState, addPlayer, createState, spawn } from './state'

/** Založí zápas. Jediné místo, kde vzniká stav hry, ať server i klient mají totéž. */
export function createMatch(s: MatchSettings): GameState {
  const state = createState(generateMap(s.seed, s.size, s.mapType))
  initMatch(state, s.players.length)
  return state
}

type Spot = [number, number]

/** Rohové pozice základen podle počtu hráčů (zrcadlené). */
export function baseCorners(size: number, players: number): Spot[] {
  const all: Spot[] = [
    [9, 9],
    [size - 10, size - 10],
    [size - 10, 9],
    [9, size - 10],
  ]
  return all.slice(0, players)
}

/**
 * Vyčistí okolí základen (voda → tráva, odstraní suroviny, odblokuje).
 * Deterministické — spouští shodně server i klient, aby seděl terén.
 */
export function clearBaseAreas(map: GameMap, players: number, corners = baseCorners(map.size, players)): void {
  const { size } = map
  for (const [cx, cy] of corners) {
    for (let gy = cy - 4; gy <= cy + 7; gy++) {
      for (let gx = cx - 4; gx <= cx + 4; gx++) {
        if (gx < 0 || gy < 0 || gx >= size || gy >= size) continue
        const t = map.tiles[gy * size + gx]
        if (t.terrain === 'water') t.terrain = 'grass'
        t.resource = null
        t.amount = 0
        t.blocked = false
      }
    }
  }
}

/** Rozmístí základny a jednotky pro N hráčů. */
export function initMatch(state: GameState, players = 2, corners = baseCorners(state.map.size, players), soldiers = 0): void {
  clearBaseAreas(state.map, players, corners)
  corners.forEach(([cx, cy], owner) => {
    addPlayer(state)
    spawn(state, owner, 'townCenter', cx, cy)
    spawn(state, owner, 'house', cx + 3, cy - 2)
    spawn(state, owner, 'barracks', cx - 1, cy + 5)
    for (const [dx, dy] of [[2, 0], [2, 1], [1, 2]]) spawn(state, owner, 'villager', cx + dx, cy + dy)
    for (let i = 0; i < soldiers; i++) spawn(state, owner, 'soldier', cx + 3, cy + 2 + i)
  })
}
