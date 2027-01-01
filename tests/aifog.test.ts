import { describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { FogMode, MapType, MatchSettings, defaultSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { mainTarget } from '@shared/sim/ai/army'
import { memoryOf } from '@shared/sim/ai/memory'
import { terrain } from '@shared/sim/ai/ground'
import { isFighter } from '@shared/sim/ai/roles'
import { look } from '@shared/sim/ai/view'
import { startFog } from '@shared/sim/sight'
import { createMatch } from '@shared/sim/setup'
import { EntityKind, GameState, isUnit, spawn } from '@shared/sim/state'
import { applyCommand, step } from '@shared/sim/step'
import { emptyGame } from './helpers'

function setup(fog: FogMode, mapType: MapType = 'arabia', seed = 1000): MatchSettings {
  const players = [0, 1].map((i) => ({ name: `Hráč ${i + 1}`, civ: 'britons', color: i, bot: i ? null : ('hard' as const) }))
  return defaultSettings({ seed, mapType, fog, players })
}

/** Odehraje zápas a vrátí všechno, co počítač poručil. */
function orders(settings: MatchSettings, minutes: number, change: (s: GameState) => void): string[] {
  const s = createMatch(settings)
  change(s)
  const out: string[] = []
  while (s.tick < minutes * 60 * SIM_HZ) {
    runBots(s, settings, (cmd) => {
      out.push(`${s.tick} ${JSON.stringify(cmd)}`)
      applyCommand(s, cmd)
    })
    step(s, SIM_DT)
  }
  return out
}

/** Přistaví soupeři u základny něco navíc. Počet je vždy stejný a nikdo nestřílí, ať sedí čísla entit. */
const extend = (kinds: EntityKind[], techs: string[]) => (s: GameState): void => {
  const { x, y } = s.map.starts[1]
  const [dx, dy] = [Math.sign(s.map.size / 2 - x), Math.sign(s.map.size / 2 - y)]
  kinds.forEach((k, i) => spawn(s, 1, k, x - dx * 2, y - dy * (3 + i)))
  s.players[1].techs.push(...(techs as never[]))
  s.players[1].gold = techs.length * 5000
}

describe('počítač v mlze', () => {
  const plain = extend(['house', 'house', 'villager', 'villager'], [])
  const armed = extend(['stoneWall', 'blacksmith', 'knight', 'soldier'], ['masonry', 'forging'])

  it('o změně v základně, na kterou nevidí, se nedozví', () => {
    const a = orders(setup('hidden'), 1.6, plain)
    expect(a.length).toBeGreaterThan(30)
    expect(orders(setup('hidden'), 1.6, armed)).toEqual(a)
    // na odkryté mapě totéž poznat je
    expect(orders(setup('revealed'), 1.6, armed)).not.toEqual(orders(setup('revealed'), 1.6, plain))
  })

  it('na odkryté mapě ji vidí stejně jako člověk', () => {
    const known = (fog: FogMode): number => {
      const s = createMatch(setup(fog))
      return look(s, 0, 'hard', () => {}).foes.length
    }
    expect(known('revealed')).toBeGreaterThan(3)
    expect([known('hidden'), known('explored')]).toEqual([0, 0])
  })

  it('na prozkoumané mapě zná terén, na neznámé si ho představuje volný', () => {
    const blocked = (fog: FogMode): number => terrain(look(createMatch(setup(fog)), 0, 'hard', () => {})).tiles.filter((t) => t.blocked).length
    expect(blocked('explored')).toBeGreaterThan(blocked('hidden') * 2)
  })

  it.each(['easy', 'medium', 'hard'] as const)('%s pošle zvěda a soupeře najde', (bot) => {
    const settings = setup('hidden')
    settings.players[0].bot = bot
    const s = createMatch(settings)
    let sent = false
    while (s.tick < 7 * 60 * SIM_HZ && !mainTarget(look(s, 0, bot, () => {}), 1)) {
      for (let i = 0; i < 100; i++) {
        runBots(s, settings)
        step(s, SIM_DT)
      }
      sent ||= !!memoryOf(s, 0).scout
    }
    expect(sent).toBe(true)
    expect(look(s, 0, bot, () => {}).foes.some((f) => f.owner === 1 && !isUnit(f.kind))).toBe(true)
  })

  it('návrat zvěda nevytáhne vojsko do útoku dřív, než je čas', () => {
    const settings = setup('hidden', 'coast', 1000 + 4 * 7919)
    settings.size = 60
    settings.players = settings.players.map((p, i) => ({ ...p, civ: i ? 'bohemians' : 'saracens', bot: i ? null : 'easy' }))
    const s = createMatch(settings)
    const far = s.map.starts[1]
    while (s.tick < 7.5 * 60 * SIM_HZ) {
      runBots(s, settings)
      step(s, SIM_DT)
      const near = s.entities.filter((e) => e.owner === 0 && isFighter(e.kind) && Math.hypot(e.x - far.x, e.y - far.y) < 12)
      if (near.length > 1) expect.fail(`${near.length} vojáků u soupeře v ${s.tick / SIM_HZ} s`)
    }
  })

  it('jednotku, která zmizela z očí, si chvíli pamatuje', () => {
    const s = emptyGame(40)
    spawn(s, 0, 'townCenter', 5, 5)
    spawn(s, 1, 'townCenter', 35, 35)
    const knight = spawn(s, 1, 'knight', 10, 5)
    startFog(s, 'hidden')
    expect(look(s, 0, 'hard', () => {}).foes).toEqual([knight])
    Object.assign(knight, { x: 30, y: 30 })
    s.tick = 5
    startFog(s, 'hidden')
    // vidí na místo, kde stál, takže ví, že je pryč
    expect(look(s, 0, 'hard', () => {})).toMatchObject({ foes: [], recalled: [] })
    memoryOf(s, 0).met.set(knight.id, { unit: { ...knight, x: 20, y: 20 }, at: 5 })
    expect(look(s, 0, 'hard', () => {}).recalled.map((u) => [u.id, u.x])).toEqual([[knight.id, 20]])
    s.tick = 5 + 200 * SIM_HZ
    expect(look(s, 0, 'hard', () => {}).recalled).toEqual([])
  })
})
