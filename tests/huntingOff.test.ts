import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { defaultSettings, MAPS, MapType } from '@shared/match'
import { createMatch } from '@shared/sim/setup'
import { dist } from '@shared/sim/shots'
import { GameState, spawn } from '@shared/sim/state'
import { applyCommand } from '@shared/sim/step'
import { run } from './helpers'

/** Vesničan jde na nejbližší srnu, kance i vlka, jezdec srny plaší. */
function hunt(mapType: MapType): GameState {
  const s = createMatch(defaultSettings({ seed: 7, size: 90, mapType, fog: 'revealed' }))
  const home = s.entities.find((e) => e.owner === 0 && e.kind === 'townCenter')!
  for (const kind of ['deer', 'boar', 'wolf'] as const) {
    const prey = s.entities.filter((e) => e.kind === kind).sort((a, b) => dist(a, home) - dist(b, home) || a.id - b.id)[0]
    if (!prey) continue
    const man = spawn(s, 0, 'villager', prey.x + 3, prey.y)
    applyCommand(s, { type: 'attack', ids: [man.id], targetId: prey.id })
    if (kind === 'deer') spawn(s, 0, 'scoutCavalry', prey.x, prey.y + 2)
  }
  run(s, 40)
  return s
}

const print = (s: GameState): string =>
  createHash('sha256')
    .update(JSON.stringify([s.rng, s.players.map((p) => p.food), s.entities.map((e) => [e.id, e.owner, e.kind, e.x, e.y, e.hp, e.food, e.target, e.path, e.pace])]))
    .digest('hex')
    .slice(0, 16)

// Spočítáno před tahem zvěře a smečkou: obyčejná zvířata se bez přírody chovají pořád stejně.
const BEFORE: Record<MapType, string> = {
  arabia: '49aa3062b9948d37',
  arena: '5d9a19427763b74b',
  blackForest: '130ebcc7318b384b',
  coast: '17836e6522f178d3',
  goldRush: 'f9e070d6d88a78ff',
  islands: '59f4ac2ff85e973e',
  rivers: '7c9a2b6e57f4df7a',
  yucatan: '013d413a5c653932',
}

describe('lov bez přírody', () => {
  it('srny, kanci i vlci se na všech mapách chovají jako dřív', () => {
    const maps = Object.keys(MAPS) as MapType[]
    expect(Object.fromEntries(maps.map((m) => [m, print(hunt(m))]))).toEqual(BEFORE)
  }, 60_000)
})
