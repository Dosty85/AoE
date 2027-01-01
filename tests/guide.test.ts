import { describe, expect, it } from 'vitest'
import { CIVS } from '@shared/civs'
import { AGE_NEEDS } from '@shared/data/ages'
import { BUILDINGS, BuildingKind } from '@shared/data/buildings'
import { Cost } from '@shared/data/defs'
import { matchSettings, startBlock } from '@shared/lobby'
import { GameState, addPlayer, createEntity, createState, spawn } from '@shared/sim/state'
import { buildingDef, currentKind, hasBuilding, hasTech, hasUnit, techDef, unitDef } from '@shared/sim/stats'
import { ResourceKind } from '@shared/types'
import { firstMatch } from '../client/src/guide/firstMatch'
import { GOALS, GOAL, GoalId, Look } from '../client/src/guide/goals'
import { Guide, PRAISE } from '../client/src/guide/guide'
import { commandCard } from '../client/src/input/commandCard'
import { keyLabel, slotKey } from '../client/src/input/hotkeys'
import { KIND_TEXT, RESOURCE_OF } from '../client/src/ui/names'
import { emptyGame, putResource } from './helpers'

const key = (i: number): string => keyLabel(slotKey(i, false)!, null)
const look = (state: GameState, ids: number[] = [], page = 0, active: string | null = null): Look => {
  const selection = state.entities.filter((e) => ids.includes(e.id))
  return { state, me: 0, selection, card: commandCard(state, 0, selection, page), active }
}
const text = (id: GoalId, state: GameState, keys = key): string => GOAL[id].text({ state, me: 0, key: keys })
const priceOf = (cost: Cost): string[] => (Object.entries(cost) as [ResourceKind, number][]).map(([k, n]) => `${n} ${RESOURCE_OF[k]}`)

describe('texty cílů odpovídají pravidlům', () => {
  const games = Object.keys(CIVS).map((civ) => {
    const s = createState(emptyGame().map)
    addPlayer(s, civ)
    addPlayer(s)
    return [civ, s] as const
  })

  it.each(games)('ceny, budovy a klávesy: %s', (_, s) => {
    const p = s.players[0]
    const says = (id: GoalId, cost: Cost): void => priceOf(cost).forEach((part) => expect(text(id, s), id).toContain(part))
    const built: [GoalId, BuildingKind][] = [['house', 'house'], ['lumber', 'lumberCamp'], ['mill', 'mill'], ['farm', 'farm'], ['gold', 'miningCamp'], ['range', 'archeryRange']]
    for (const [goal, kind] of built) {
      expect(hasBuilding(p, kind)).toBe(true)
      says(goal, buildingDef(p, kind).cost)
      expect(text(goal, s)).toContain(KIND_TEXT[kind].name)
    }
    says('train', unitDef(p, 'villager').cost)
    says('feudal', techDef(p, 'feudalAge').cost)
    for (const [goal, u] of [['soldiers', 'soldier'], ['range', 'archer']] as const) {
      expect(hasUnit(p, u)).toBe(true)
      says(goal, unitDef(p, currentKind(p, u)).cost)
    }
    expect(hasTech(p, 'up:manAtArms')).toBe(true)
    says('upgrade', techDef(p, 'up:manAtArms').cost)
    for (const kind of AGE_NEEDS.feudal.of) expect(text('feudal', s)).toContain(KIND_TEXT[kind].name)
    expect(AGE_NEEDS.feudal.count).toBe(2) // v textu je „dvě z těchto budov“
    for (const kind of AGE_NEEDS.feudal.of) expect(BUILDINGS[kind].age).toBe('dark')
    expect(text('house', s)).toContain(`pro ${buildingDef(p, 'house').pop} lidí`)
  })

  it('co se staví až po feudálním věku, je v pořadí za ním, a naopak nic nechybí', () => {
    const at = (id: GoalId): number => GOALS.findIndex((g) => g.id === id)
    for (const [goal, kind] of [['lumber', 'lumberCamp'], ['mill', 'mill'], ['house', 'house']] as const) {
      expect(BUILDINGS[kind].age).toBe('dark')
      expect(at(goal)).toBeLessThan(at('feudal'))
    }
    expect(BUILDINGS.archeryRange.age).toBe('feudal')
    expect(at('range')).toBeGreaterThan(at('feudal'))
  })

  it('klávesy sedí s panelem, a kdo má na W kameru, tomu ji text nenabízí', () => {
    const [, s] = games[0]
    expect(text('train', s)).toContain('klávesa Q')
    expect(text('lumber', s)).toContain('klávesa W')
    expect(text('lumber', s, (i) => (slotKey(i, true) ? key(i) : ''))).not.toContain('klávesa W')
  })

  it('jsou krátké a bez dlouhých pomlček', () => {
    const [, s] = games[0]
    for (const g of GOALS) {
      const all = `${g.title}. ${text(g.id, s)}`
      expect(all).not.toMatch(/[—–]|undefined|NaN| {2}/)
      expect(text(g.id, s).length, g.id).toBeLessThan(215)
      expect(g.title.length).toBeLessThan(28)
    }
  })
})

describe('kam se dívat', () => {
  function village(): GameState {
    const s = emptyGame(30)
    spawn(s, 0, 'townCenter', 8, 8)
    spawn(s, 0, 'villager', 11, 8)
    spawn(s, 0, 'sheep', 8, 12)
    spawn(s, 0, 'sheep', 8, 20)
    putResource(s.map, 14, 8, 'wood')
    putResource(s.map, 25, 8, 'wood')
    return s
  }

  it('napřed ukáže vesničana, a když je vybraný, nejbližší ovci', () => {
    const s = village()
    expect(GOAL.sheep.look(look(s))).toEqual({ mark: { id: 2 }, button: null })
    expect(GOAL.sheep.look(look(s, [2]))).toEqual({ mark: { id: 3 }, button: null })
  })

  it('u výcviku ukáže Town Center a pak tlačítko, dokud je z čeho cvičit', () => {
    const s = village()
    expect(GOAL.train.look(look(s))).toEqual({ mark: { id: 1 }, button: null })
    expect(GOAL.train.look(look(s, [1]))).toEqual({ mark: null, button: 'train:villager' })
    s.players[0].food = 0
    expect(GOAL.train.look(look(s, [1]))).toEqual({ mark: null, button: null })
  })

  it('u stavby vede přes vesničana a tlačítko na místo, z jiné stránky panelu zpátky', () => {
    const s = village()
    expect(GOAL.lumber.look(look(s))).toEqual({ mark: { id: 2 }, button: null })
    expect(GOAL.lumber.look(look(s, [2]))).toEqual({ mark: null, button: 'build:lumberCamp' })
    expect(GOAL.lumber.look(look(s, [2], 1))).toEqual({ mark: null, button: 'page' })
    expect(GOAL.lumber.look(look(s, [2], 0, 'build:lumberCamp'))).toEqual({ mark: { x: 14, y: 8 }, button: null })
  })

  it('opuštěné staveniště ukáže, na rozestavěné se jen čeká', () => {
    const s = village()
    const site = spawn(s, 0, 'lumberCamp', 13, 10, 5)
    expect(GOAL.lumber.look(look(s, [2]))).toEqual({ mark: { id: site.id }, button: null })
    s.entities[1].goal = { type: 'assist', buildingId: site.id }
    expect(GOAL.lumber.look(look(s, [2]))).toEqual({ mark: null, button: null })
  })

  it('neprozrazuje, co je v mlze', () => {
    const s = firstClient()
    expect(GOAL.scout.look(look(s, [])).mark).toBe(null)
    const { mark } = GOAL.wood.look(look(s, [s.entities.find((e) => e.kind === 'villager')!.id]))
    expect(mark).toMatchObject({ x: expect.any(Number) })
  })
})

const firstClient = (): GameState => {
  const s = emptyGame(30)
  spawn(s, 0, 'townCenter', 8, 8)
  spawn(s, 0, 'villager', 11, 8)
  putResource(s.map, 14, 8, 'wood')
  return s
}

describe('průvodce', () => {
  const see = (g: Guide, s: GameState, now: number) => g.update(look(s), key, now)

  it('začne prvním cílem, splněný odškrtne a po chvíli ukáže další', () => {
    const s = emptyGame(30)
    spawn(s, 0, 'townCenter', 8, 8)
    const v = spawn(s, 0, 'villager', 11, 8)
    const sheep = spawn(s, 0, 'sheep', 8, 12)
    const g = new Guide()
    expect(see(g, s, 0)).toMatchObject({ id: 'sheep', step: 1, total: GOALS.length, done: false })
    v.goal = { type: 'attack', targetId: sheep.id }
    expect(see(g, s, 1)).toMatchObject({ id: 'sheep', done: true })
    expect(see(g, s, 1 + PRAISE + 0.1)).toMatchObject({ id: 'train', step: 2, done: false, progress: '1 z 6' })
  })

  it('kdo je napřed, hotové přeskočí, a splněné už se nevrátí', () => {
    const s = emptyGame(40)
    spawn(s, 0, 'townCenter', 8, 8)
    spawn(s, 0, 'mill', 14, 8)
    spawn(s, 0, 'house', 3, 3)
    const second = spawn(s, 0, 'house', 5, 3)
    for (let i = 0; i < 7; i++) spawn(s, 0, 'villager', i, 20)
    const g = new Guide()
    expect(see(g, s, 0)).toMatchObject({ id: 'lumber', done: false })
    s.entities = s.entities.filter((e) => e !== second)
    expect(see(g, s, 1)).toMatchObject({ id: 'lumber' })
  })

  it('když vojsko padne, vrátí se k němu', () => {
    const s = emptyGame(40)
    spawn(s, 0, 'townCenter', 8, 8)
    s.players[0].age = 'feudal'
    s.players[0].techs = ['feudalAge', 'up:manAtArms']
    for (const [i, k] of (['house', 'house', 'lumberCamp', 'mill', 'miningCamp', 'archeryRange'] as const).entries()) spawn(s, 0, k, 3 + 4 * i, 3)
    for (let i = 0; i < 8; i++) spawn(s, 0, 'farm', 2 + 3 * i, 30)
    for (let i = 0; i < 20; i++) Object.assign(spawn(s, 0, 'villager', i, 20), { task: 'gather', goal: { type: 'gather', gx: 0, gy: 0 }, carryKind: i % 2 ? 'wood' : 'gold' })
    for (let i = 0; i < 25; i++) spawn(s, 0, 'manAtArms', i, 25)
    const foe = spawn(s, 1, 'townCenter', 36, 36)
    const g = new Guide()
    expect(see(g, s, 0)).toMatchObject({ id: 'attack', mark: { id: expect.any(Number) } })
    for (const e of s.entities) if (e.kind === 'manAtArms') e.x = e.y = foe.x - 4
    see(g, s, 1)
    expect(see(g, s, 5)).toMatchObject({ id: 'win' })
    let left = 25
    s.entities = s.entities.filter((e) => e.kind !== 'manAtArms' || left-- > 20)
    expect(see(g, s, 6)).toMatchObject({ id: 'army', done: false, progress: '5 z 25' })
  })

  it('řekne, co ještě chybí', () => {
    const s = emptyGame(30)
    spawn(s, 0, 'townCenter', 8, 8)
    s.players[0].food = 30
    spawn(s, 0, 'villager', 11, 8)
    const g = new Guide()
    s.entities[1] = { ...createEntity(2, 0, 'villager', 11, 8), task: 'gather', goal: { type: 'gather', gx: 1, gy: 1 }, carryKind: 'food' }
    see(g, s, 0)
    expect(see(g, s, PRAISE + 1)).toMatchObject({ id: 'train', lack: 'Ještě chybí 20 jídla.' })
  })
})

it('první zápas: Arábie, malá, jeden počítač pro začátečníky, a jde hned začít', () => {
  const room = firstMatch({ name: 'Eva', civ: 'franks', color: 3 }, 7)
  expect(startBlock(room)).toBeFalsy()
  expect(matchSettings(room)).toMatchObject({
    seed: 7,
    mapType: 'arabia',
    size: 60,
    players: [{ name: 'Eva', civ: 'franks', bot: null }, { bot: 'beginner' }],
  })
})
