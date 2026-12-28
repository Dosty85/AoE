import { describe, expect, it } from 'vitest'
import { defaultSettings } from '@shared/match'
import { spawn } from '@shared/sim/state'
import { playerColor, playerName, playerSkin } from '../client/src/ui/players'
import { unitInfo } from '../client/src/ui/selectionInfo'
import { emptyGame } from './helpers'

describe('panel výběru', () => {
  it('u jednotky ukáže zdraví, boj a náklad', () => {
    const v = spawn(emptyGame(), 0, 'villager', 2, 2)
    v.hp = 12.4
    expect(unitInfo(v).load).toBe(null)
    v.carry = 6.7
    v.carryKind = 'wood'
    const info = unitInfo(v)
    expect(info).toMatchObject({ name: 'Vesničan', hp: 13, maxHp: 40, load: { kind: 'wood', amount: 6 } })
    expect(info.stats.map((s) => s.label)).toEqual(['Útok', 'Dosah'])
  })

  it('zdraví živé jednotky nikdy neukáže nulu', () => {
    const v = spawn(emptyGame(), 0, 'villager', 2, 2)
    v.hp = 0.2
    expect(unitInfo(v).hp).toBe(1)
  })

  it('u rozestavěné budovy řekne, že se staví', () => {
    const s = emptyGame()
    expect(unitInfo(spawn(s, 0, 'house', 2, 2, 5)).note).toBe('Ve výstavbě')
    expect(unitInfo(spawn(s, 0, 'house', 6, 2)).note).toBe('Populace +5')
  })
})

describe('hráči', () => {
  it('barvu a jméno bere z nastavení zápasu, jinak podle pořadí', () => {
    const settings = defaultSettings()
    settings.players[1] = { ...settings.players[1], color: 5, name: 'Jana' }
    expect(playerColor(settings, 1)).toBe('#8e3bb8')
    expect(playerName(settings, 1)).toBe('Jana')
    expect(playerColor(null, 1)).toBe('#c4261d')
    expect(playerColor(null, 3)).toBe('#e8c11c')
    expect(playerName(null, 2)).toBe('Hráč 3')
  })

  it('barva bez grafiky dostane náhradní sadu', () => {
    const settings = defaultSettings()
    settings.players[0] = { ...settings.players[0], color: 5 }
    expect(playerSkin(settings, 0, (c) => c < 2)).toBe(0)
    expect(playerSkin(settings, 0, () => true)).toBe(5)
    expect(playerSkin(null, 3, (c) => c < 2)).toBe(1)
  })
})
