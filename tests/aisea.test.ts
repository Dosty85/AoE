import { describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { Difficulty, MapType, MatchSettings, defaultSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { bases, landingSite, waterNear } from '@shared/sim/ai/sea'
import { look } from '@shared/sim/ai/view'
import { createMatch } from '@shared/sim/setup'
import { Entity, GameState, spawn } from '@shared/sim/state'
import { step } from '@shared/sim/step'
import { afloat } from '@shared/sim/water'
import { emptyGame } from './helpers'

type Who = Difficulty | null

function setup(bots: Who[], seed: number, mapType: MapType = 'islands'): MatchSettings {
  const players = bots.map((bot, i) => ({ name: `Hráč ${i + 1}`, civ: 'britons', color: i, bot }))
  return defaultSettings({ seed, mapType, players })
}

function play(s: GameState, settings: MatchSettings, minutes: number): void {
  const end = s.tick + minutes * 60 * SIM_HZ
  while (!s.over && s.tick < end) {
    runBots(s, settings)
    step(s, SIM_DT)
  }
}

describe('počítač na moři', () => {
  it.each<Difficulty>(['easy', 'medium', 'hard'])('%s se na ostrovech vylodí a porazí nečinného hráče', (bot) => {
    const settings = setup([null, bot], 1000)
    const s = createMatch(settings)
    play(s, settings, 25)
    expect(s.winners).toEqual([1])
  })

  it('těžký proti střednímu na ostrovech dohraje', () => {
    const settings = setup(['hard', 'medium'], 8919)
    const s = createMatch(settings)
    play(s, settings, 45)
    expect(s.over).toBe(true)
    expect(s.winners).toHaveLength(1)
  })

  it('vylodí se u cizího ostrova, ne pod Town Center', () => {
    const settings = setup([null, 'hard'], 1000)
    const s = createMatch(settings)
    const home = s.entities.find((e) => e.owner === 0 && e.kind === 'townCenter')!
    const men = (): Entity[] => s.entities.filter((e) => e.owner === 1 && e.kind !== 'villager' && !afloat(e.kind) && Math.hypot(e.x - home.x, e.y - home.y) < s.map.size * 0.3)
    while (!men().length && s.tick < 15 * 60 * SIM_HZ) play(s, settings, 1 / 60 / SIM_HZ)
    const landed = men()
    expect(landed.length).toBeGreaterThan(0)
    for (const m of landed) expect(Math.hypot(m.x - home.x, m.y - home.y)).toBeGreaterThan(6) // dostřel Town Center
  })

  it('o cizím ostrově ví jen to, co viděl', () => {
    const settings = setup([null, 'hard'], 1000)
    const s = createMatch(settings)
    const v = look(s, 1, 'hard', () => {}, 'balanced', 'islands')
    const home = s.entities.find((e) => e.owner === 0 && e.kind === 'townCenter')!
    expect(landingSite(v, home)).toBe(null) // neprozkoumaný břeh nezná
    expect(v.foes).toEqual([])
  })

  it('po zboření hlavní budovy pluje k tomu, co z cizí základny zná', () => {
    const s = emptyGame(40)
    spawn(s, 0, 'townCenter', 5, 5)
    const house = spawn(s, 1, 'house', 34, 34)
    const v = look(s, 0, 'hard', () => {}, 'balanced', 'islands')
    expect(bases(v)).toEqual([{ at: { x: house.x, y: house.y }, foe: 1 }])
  })

  it('na poslední výsadek vypluje i s poškozenou lodí', () => {
    const settings = setup([null, 'hard'], 1000)
    const s = createMatch(settings)
    const foe = s.entities.find((e) => e.owner === 0 && e.kind === 'townCenter')!
    for (const t of s.map.tiles) if (t.resource) Object.assign(t, { resource: null, amount: 0, blocked: t.terrain === 'water' })
    s.fog = null
    s.tick = 20 * 60 * SIM_HZ
    const v = look(s, 1, 'hard', () => {}, 'balanced', 'islands')
    const at = waterNear(v, v.home)!
    spawn(s, 1, 'transportShip', at.x, at.y).hp = 5
    Object.assign(s.players[1], { food: 0, wood: 0, gold: 0, stone: 0 })
    s.entities = s.entities.filter((e) => e.kind !== 'sheep')
    let near = false
    const end = s.tick + 8 * 60 * SIM_HZ
    while (!s.over && s.tick < end) {
      runBots(s, settings)
      step(s, SIM_DT)
      near ||= s.entities.some((e) => e.owner === 1 && e.kind === 'villager' && Math.hypot(e.x - foe.x, e.y - foe.y) < s.map.size * 0.3)
    }
    expect(near).toBe(true)
  })

  /** Výsadek počítače na odkrytých Ostrovech: vojsko s mnichem u přístavu, soupeř nic nedělá. */
  function landing(): { s: GameState; settings: MatchSettings; monk: Entity; foe: Entity } {
    const settings = setup([null, 'hard'], 1000)
    const s = createMatch(settings)
    s.fog = null
    s.tick = 10 * 60 * SIM_HZ
    const v = look(s, 1, 'hard', () => {}, 'balanced', 'islands')
    const at = waterNear(v, v.home)!
    spawn(s, 1, 'transportShip', at.x, at.y)
    for (let i = 0; i < 16; i++) spawn(s, 1, 'champion', v.home.x + 3, v.home.y + 3)
    return { s, settings, monk: spawn(s, 1, 'monk', v.home.x + 3, v.home.y + 2), foe: s.entities.find((e) => e.owner === 0 && e.kind === 'townCenter')! }
  }

  it('mnich pluje s výsadkem a na cizím ostrově se drží vojska', () => {
    const { s, settings, monk, foe } = landing()
    foe.maxHp = foe.hp = 60000 // ať zápas neskončí hned po vylodění
    let crossed = false
    for (let i = 0; i < 5 * 60 && !crossed; i++) {
      play(s, settings, 1 / 60)
      crossed = s.entities.includes(monk) && Math.hypot(monk.x - foe.x, monk.y - foe.y) < s.map.size * 0.3
    }
    expect(crossed).toBe(true)
    play(s, settings, 0.5)
    const men = s.entities.filter((e) => e.owner === 1 && e.kind === 'champion' && Math.hypot(e.x - foe.x, e.y - foe.y) < s.map.size * 0.35)
    expect(men.length).toBeGreaterThan(5)
    if (monk.hp > 0) expect(Math.min(...men.map((e) => Math.hypot(e.x - monk.x, e.y - monk.y)))).toBeLessThan(9)
  })

  it.each([true, false])('na pobřeží staví přístav jen kvůli rybám (ryby: %s)', (fish) => {
    const settings: MatchSettings = { ...setup([null, 'hard'], 35676, 'coast'), size: 120 }
    const s = createMatch(settings)
    if (!fish) for (const t of s.map.tiles) if (t.terrain === 'water') Object.assign(t, { resource: null, amount: 0 })
    play(s, settings, 8)
    const has = (kind: string): boolean => s.entities.some((e) => e.owner === 1 && e.kind === kind)
    expect([has('dock'), has('fishingShip')]).toEqual([fish, fish])
    expect(has('transportShip')).toBe(false) // vojsko dojde po souši
  })

  it('na souši nestaví přístav ani lodě', () => {
    const settings = setup(['hard', 'medium'], 1000, 'yucatan')
    const s = createMatch(settings)
    play(s, settings, 8)
    expect(s.entities.filter((e) => e.kind === 'dock' || afloat(e.kind))).toEqual([])
  })
})
