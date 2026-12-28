import { describe, expect, it } from 'vitest'
import { BUILDING_KINDS } from '@shared/data/buildings'
import { baseOf } from '@shared/data/effects'
import { CIVS } from '@shared/civs'
import { GameState, addPlayer, spawn } from '@shared/sim/state'
import { gainTech } from '@shared/sim/research'
import { offeredBuildings, offeredTechs, offeredUnits } from '@shared/sim/availability'
import { TECH_IDS } from '@shared/data/techs'
import { OFFER, buildSlot, buildingSlots } from '../client/src/input/cardSlots'
import { emptyGame } from './helpers'

/** Hra jednoho národa. Čím víc technologií, tím vyšší stupně se nabízejí. */
function gameOf(civ: string, techs: number): GameState {
  const s = emptyGame()
  s.players = []
  addPlayer(s, civ)
  s.wonders = true
  for (const t of TECH_IDS.slice(0, techs)) gainTech(s, s.players[0], t)
  return s
}

describe('pevná místa v panelu', () => {
  it('každá stavba každého národa má svoje pole', () => {
    for (const civ of Object.keys(CIVS)) {
      const seen = new Set<string>()
      for (const k of offeredBuildings(gameOf(civ, 0), 0)) {
        const { page, at } = buildSlot(baseOf(k))
        expect(page, `${civ} ${k}`).toBeGreaterThanOrEqual(0)
        expect(at).toBeLessThan(OFFER)
        expect(seen.has(`${page}/${at}`), `${civ} ${k}`).toBe(false)
        seen.add(`${page}/${at}`)
      }
    }
  })

  it('co budova cvičí a zkoumá, se vejde a nepřekrývá se v žádné chvíli zápasu', () => {
    for (const civ of Object.keys(CIVS)) {
      for (const techs of [0, 10, 30, 60, TECH_IDS.length]) {
        const s = gameOf(civ, techs)
        for (const kind of BUILDING_KINDS) {
          const b = spawn(s, 0, kind, 5, 5)
          const { units, techs: slots } = buildingSlots(kind, civ)
          const at = [...offeredUnits(s, b).map((u) => units.get(baseOf(u))), ...offeredTechs(s, b).map((t) => slots.get(t))]
          expect(at.every((i) => i !== undefined && i < OFFER), `${civ} ${kind} ${at}`).toBe(true)
          expect(new Set(at).size, `${civ} ${kind} ${at}`).toBe(at.length)
        }
      }
    }
  })

  it('vylepšení je pod svou jednotkou a další stupeň na stejném místě', () => {
    const { units, techs } = buildingSlots('barracks', 'franks')
    expect(techs.get('up:manAtArms')).toBe(5 + units.get('soldier')!)
    expect(techs.get('up:champion')).toBe(techs.get('up:manAtArms'))
    expect(techs.get('up:halberdier')).toBe(5 + units.get('spearman')!)
    const smith = buildingSlots('blacksmith', 'franks').techs
    expect(smith.get('blastFurnace')).toBe(smith.get('forging'))
  })

  it('přechod do dalšího věku je v Town Center první výzkum', () => {
    const { techs } = buildingSlots('townCenter', '')
    expect([techs.get('feudalAge'), techs.get('imperialAge')]).toEqual([5, 5])
    expect(techs.get('loom')).toBe(6)
  })
})
