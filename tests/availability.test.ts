import { describe, expect, it } from 'vitest'
import { popCap, spawn } from '@shared/sim/state'
import { buildBlock, trainBlock } from '@shared/sim/availability'
import { describeBlock } from '../client/src/ui/blockText'
import { emptyGame } from './helpers'

describe('proč nejde cvičit', () => {
  it('dostupný výcvik nemá důvod', () => {
    const s = emptyGame()
    expect(trainBlock(s, spawn(s, 0, 'townCenter', 5, 5), 'villager')).toBe(null)
  })

  it('řekne, kolik čeho chybí', () => {
    const s = emptyGame()
    Object.assign(s.players[0], { food: 45.9, gold: 0 })
    expect(trainBlock(s, spawn(s, 0, 'barracks', 5, 5), 'soldier')).toEqual({
      why: 'resources',
      missing: { food: 15, gold: 20 },
    })
  })

  it('pozná plnou populaci', () => {
    const s = emptyGame()
    const tc = spawn(s, 0, 'townCenter', 5, 5)
    for (let i = 0; i < popCap(s, 0); i++) spawn(s, 0, 'villager', i, 0)
    expect(trainBlock(s, tc, 'villager')).toEqual({ why: 'population' })
  })

  it('pozná rozestavěnou budovu', () => {
    const s = emptyGame()
    expect(trainBlock(s, spawn(s, 0, 'barracks', 5, 5, 10), 'soldier')).toEqual({ why: 'unfinished' })
  })
})

describe('proč nejde stavět', () => {
  it('řekne chybějící dřevo', () => {
    const s = emptyGame()
    s.players[0].wood = 100
    expect(buildBlock(s, 0, 'barracks')).toEqual({ why: 'resources', missing: { wood: 50 } })
    expect(buildBlock(s, 0, 'house')).toBe(null)
  })
})

describe('text pro hráče', () => {
  it('je česky a konkrétní', () => {
    expect(describeBlock({ why: 'resources', missing: { food: 15, gold: 20 } })).toBe('Chybí 15 jídla, 20 zlata')
    expect(describeBlock({ why: 'population' })).toBe('Plná populace, postav dům')
    expect(describeBlock({ why: 'unfinished' })).toBe('Budova ještě není hotová')
  })
})
