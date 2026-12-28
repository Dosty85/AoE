import { MAP_SIZE, SIM_DT } from '@shared/constants'
import type { FogMode } from '@shared/match'
import { GameMap, MapTile, ResourceKind } from '@shared/types'
import { generateMap } from '@shared/sim/mapgen'
import { initMatch } from '@shared/sim/setup'
import { startFog } from '@shared/sim/sight'
import { GameState, addPlayer, createState, spawn } from '@shared/sim/state'
import { applyCommand, step } from '@shared/sim/step'

/** Prázdná travnatá mapa, bez dalšího se dvěma hráči. */
export function emptyGame(size = 20, players = 2): GameState {
  const tiles: MapTile[] = Array.from({ length: size * size }, () => ({
    terrain: 'grass',
    resource: null,
    amount: 0,
    blocked: false,
  }))
  const state = createState({ size, biome: 'temperate', tiles, starts: [] })
  for (let i = 0; i < players; i++) addPlayer(state)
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

/** Volná diplomacie: každý hráč má Town Center v rohu, ať nikdo nevypadne. */
export function freeGame(players = 4, size = 40): GameState {
  const state = emptyGame(size, players)
  state.diplomacy = 'free'
  const far = size - 4
  const corners = [[3, 3], [far, 3], [far, far], [3, far]]
  for (let i = 0; i < players; i++) spawn(state, i, 'townCenter', corners[i][0], corners[i][1])
  return state
}

/** Dva hráči se rovnou domluví. */
export function befriend(state: GameState, a: number, b: number): void {
  applyCommand(state, { type: 'diplomacy', player: a, to: b, act: 'offer' })
  applyCommand(state, { type: 'diplomacy', player: b, to: a, act: 'accept' })
}

/** Prázdná mapa 40 × 40 s mlhou války. Dva hráči mají Town Center vlevo dole a vpravo nahoře, ať nikdo nevypadne. */
export function foggyGame(mode: FogMode = 'hidden'): GameState {
  const state = emptyGame(40)
  spawn(state, 0, 'townCenter', 3, 36)
  spawn(state, 1, 'townCenter', 36, 3)
  startFog(state, mode)
  return state
}
