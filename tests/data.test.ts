import { describe, expect, it } from 'vitest'
import { BUILDINGS, BUILDING_KINDS } from '@shared/data/buildings'
import { CIV_DEFS } from '@shared/data/civs'
import { Effect, GROUPS, baseOf, lineFrom, targetsOf } from '@shared/data/effects'
import { TECHS, TECH_IDS, raisesOf } from '@shared/data/techs'
import { UNITS, UNIT_KINDS } from '@shared/data/units'
import { AGES, AGE_NEEDS } from '@shared/data/ages'
import { CIVS } from '@shared/civs'
import { TRAINS } from '@shared/constants'
import { addPlayer } from '@shared/sim/state'
import { hasBuilding, hasTech, hasUnit } from '@shared/sim/stats'
import { emptyGame } from './helpers'

const unknown = (list: readonly string[] | undefined, known: readonly string[]): string[] => (list ?? []).filter((x) => !known.includes(x))
const effects: [string, Effect][] = [
  ...TECH_IDS.flatMap((t) => (TECHS[t].effects ?? []).map((e): [string, Effect] => [t, e])),
  ...Object.entries(CIV_DEFS).flatMap(([c, d]) => d.effects.map((e): [string, Effect] => [c, e])),
]

describe('I-01: tabulky', () => {
  it('jednotky a budovy odkazují jen na to, co existuje', () => {
    const civs = Object.keys(CIV_DEFS)
    for (const k of UNIT_KINDS) {
      const u = UNITS[k]
      expect(BUILDING_KINDS, k).toContain(u.trainedAt)
      expect(unknown([u.upgradeFrom ?? 'villager'], UNIT_KINDS), k).toEqual([])
      expect(unknown(u.requiresTech ? [u.requiresTech] : [], TECH_IDS), k).toEqual([])
      expect(unknown(u.civ ? [u.civ] : [], civs), k).toEqual([])
    }
    for (const k of BUILDING_KINDS) {
      const b = BUILDINGS[k]
      expect(unknown([b.upgradeFrom ?? 'house'], BUILDING_KINDS), k).toEqual([])
      expect(unknown(b.requiresTech ? [b.requiresTech] : [], TECH_IDS), k).toEqual([])
      expect(unknown(b.civ ? [b.civ] : [], civs), k).toEqual([])
    }
  })

  it('technologie, národy a skupiny odkazují jen na to, co existuje', () => {
    const kinds = [...UNIT_KINDS, ...BUILDING_KINDS]
    for (const id of TECH_IDS) {
      const t = TECHS[id]
      expect(BUILDING_KINDS, id).toContain(t.building)
      expect(unknown(t.requires ? [t.requires] : [], TECH_IDS), id).toEqual([])
      expect(unknown(raisesOf(t).flat(), kinds), id).toEqual([])
      expect(unknown(t.slows?.around, BUILDING_KINDS), id).toEqual([])
    }
    for (const [from, e] of effects) {
      expect(unknown(e.units, UNIT_KINDS), from).toEqual([])
      expect(unknown(e.groups, Object.keys(GROUPS)), from).toEqual([])
      expect(unknown(e.buildings, ['*', ...BUILDING_KINDS]), from).toEqual([])
      expect(unknown(e.techs, TECH_IDS), from).toEqual([])
      expect(e.value !== undefined || e.byAge !== undefined, from).toBe(true)
    }
    for (const g of Object.values(GROUPS)) {
      expect(unknown(g, kinds)).toEqual([])
      expect(g.filter((k) => baseOf(k) !== k)).toEqual([])
    }
    for (const [c, d] of Object.entries(CIV_DEFS)) {
      expect(unknown(d.disabledUnits, UNIT_KINDS), c).toEqual([])
      expect(unknown(d.disabledTechs, TECH_IDS), c).toEqual([])
      expect(unknown(d.disabledBuildings, BUILDING_KINDS), c).toEqual([])
      expect(unknown(d.income?.from, BUILDING_KINDS), c).toEqual([])
      expect(unknown(d.rival ? [d.rival.civ] : [], Object.keys(CIV_DEFS)), c).toEqual([])
    }
    for (const n of Object.values(AGE_NEEDS)) expect(unknown([...n.of, n.instead ?? 'house'], BUILDING_KINDS)).toEqual([])
  })

  it('každá technologie něco dělá', () => {
    const used = [...UNIT_KINDS.map((k) => UNITS[k].requiresTech), ...BUILDING_KINDS.map((k) => BUILDINGS[k].requiresTech)]
    const idle = TECH_IDS.filter((id) => {
      const { effects: e, replaces, raises, advances, slows } = TECHS[id]
      return !e?.length && !replaces && !raises && !advances && !slows && !used.includes(id)
    })
    expect(idle).toEqual([])
  })

  it('každou jednotku, budovu i technologii má aspoň jeden národ', () => {
    const s = emptyGame()
    const players = Object.keys(CIV_DEFS).map((c) => addPlayer(s, c))
    expect(UNIT_KINDS.filter((k) => !players.some((p) => hasUnit(p, k)))).toEqual([])
    expect(BUILDING_KINDS.filter((k) => !players.some((p) => hasBuilding(p, k)))).toEqual([])
    expect(TECH_IDS.filter((k) => !players.some((p) => hasTech(p, k)))).toEqual([])
  })

  it('místnost nabízí přesně národy z tabulky', () => {
    expect(Object.keys(CIVS).sort()).toEqual(Object.keys(CIV_DEFS).sort())
  })

  it('linie jdou od nejnižšího stupně a s věkem neklesají', () => {
    expect(lineFrom('soldier')).toEqual(['soldier', 'manAtArms', 'longSwordsman', 'twoHandedSwordsman', 'champion'])
    expect(baseOf('champion')).toBe('soldier')
    for (const k of UNIT_KINDS) {
      const from = UNITS[k].upgradeFrom as keyof typeof UNITS | undefined
      if (from) expect(AGES.indexOf(UNITS[k].age), k).toBeGreaterThanOrEqual(AGES.indexOf(UNITS[from].age))
    }
    expect(TRAINS.barracks).toEqual(['soldier', 'spearman', 'eagleScout'])
    expect([...targetsOf({ stat: 'hp', op: 'add', value: 1, buildings: ['watchTower'] })]).toEqual(['watchTower', 'guardTower', 'keep'])
  })
})
