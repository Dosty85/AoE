import { MAP_SIZE, SIM_DT } from '@shared/constants'
import { GameMap, MapTile, ResourceKind } from '@shared/types'
import { generateMap } from '@shared/sim/mapgen'
import { initMatch } from '@shared/sim/setup'
import { GameState, addPlayer, createState } from '@shared/sim/state'
import { step } from '@shared/sim/step'

/** Prázdná travnatá mapa se dvěma hráči. */
export function emptyGame(size = 20): GameState {
  const tiles: MapTile[] = Array.from({ length: size * size }, () => ({
    terrain: 'grass',
    resource: null,
    amount: 0,
    blocked: false,
  }))
  const state = createState({ size, biome: 'temperate', tiles, starts: [] })
  addPlayer(state)
  addPlayer(state)
  return state
}

export function putResource(map: GameMap, gx: number, gy: number, kind: ResourceKind, amount = 100): void {
  Object.assign(map.tiles[gy * map.size + gx], { resource: kind, amount, blocked: true })
}

/** Skutečný začátek zápasu na výchozí mapě. */
export function newMatch(seed = 12345): GameState {
  const state = createState(generateMap(seed, MAP_SIZE))
  initMatch(state)
  return state
}

export function run(state: GameState, seconds: number): void {
  const n = Math.round(seconds / SIM_DT)
  for (let i = 0; i < n; i++) step(state, SIM_DT)
}

/** Změní obdélník mapy na vodu, brod nebo souš. */
export function flood(map: GameMap, x0: number, y0: number, x1: number, y1: number, terrain: 'water' | 'shallow' | 'grass' = 'water'): void {
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) Object.assign(map.tiles[y * map.size + x], { terrain, resource: null, amount: 0, blocked: terrain === 'water' })
}
