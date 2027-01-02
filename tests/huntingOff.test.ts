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
  arabia: 'bd0aed4ff6259b61',
  arena: '87f65ea6ad9ea959',
  blackForest: '7903f9aececa73b6',
  coast: '5a84a74e0313a88c',
  goldRush: '6b1153cf9e5fbe8c',
  islands: '89ff18c88986088e',
  rivers: 'be6d7d7e2877e04c',
  yucatan: 'f49bd916220c08b7',
}

describe('lov bez přírody', () => {
  it('srny, kanci i vlci se na všech mapách chovají jako dřív', () => {
    const maps = Object.keys(MAPS) as MapType[]
    expect(Object.fromEntries(maps.map((m) => [m, print(hunt(m))]))).toEqual(BEFORE)
  }, 60_000)
})
