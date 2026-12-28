import { describe, expect, it } from 'vitest'
import { afterMatch, applyAction, cleanText, LobbyState, matchSettings, newLobby, seat, startBlock, unseat } from '@shared/lobby'

const room = (...names: string[]): LobbyState => {
  const l = newLobby('ABCDE', 7)
  names.forEach((name) => seat(l, { name }))
  return l
}

describe('obsazení místnosti', () => {
  it('každý dostane jiné místo a jinou barvu, i když chtějí stejnou', () => {
    const l = newLobby('ABCDE', 7)
    expect([seat(l, { name: 'Eva', color: 3 }), seat(l, { name: 'Petr', color: 3 })]).toEqual([0, 1])
    expect(l.slots[0].color).toBe(3)
    expect(l.slots[1].color).not.toBe(3)
  })

  it('do plné místnosti se nikdo další nevejde', () => {
    expect(seat(room('a', 'b', 'c', 'd'), { name: 'e' })).toBe(null)
  })

  it('zavřené místo a počítač se nedají obsadit', () => {
    const l = room('Eva')
    applyAction(l, 0, { t: 'slot', index: 1, type: 'closed' })
    applyAction(l, 0, { t: 'slot', index: 2, type: 'bot', level: 'hard' })
    expect(seat(l, { name: 'Petr' })).toBe(3)
  })

  it('když odejde zakladatel, převezme to další člověk', () => {
    const l = room('Eva')
    applyAction(l, 0, { t: 'slot', index: 1, type: 'bot' })
    seat(l, { name: 'Petr' })
    unseat(l, 0)
    expect(l.host).toBe(2)
    expect(l.slots[0].type).toBe('open')
  })
})

describe('práva', () => {
  it('mapu a počítače mění jen zakladatel', () => {
    const l = room('Eva', 'Petr')
    expect(applyAction(l, 1, { t: 'map', mapType: 'yucatan' })).toBe(false)
    expect(applyAction(l, 1, { t: 'slot', index: 2, type: 'bot' })).toBe(false)
    expect(applyAction(l, 0, { t: 'map', mapType: 'yucatan', size: 96, seed: 5 })).toBe(true)
    expect(l).toMatchObject({ mapType: 'yucatan', size: 96, seed: 5 })
  })

  it('zakladatel nevyhodí připojeného hráče ani sebe, vypadlého ano', () => {
    const l = room('Eva', 'Petr')
    expect(applyAction(l, 0, { t: 'slot', index: 1, type: 'bot' })).toBe(false)
    expect(applyAction(l, 0, { t: 'slot', index: 0, type: 'closed' })).toBe(false)
    l.slots[1].online = false
    expect(applyAction(l, 0, { t: 'slot', index: 1, type: 'bot' })).toBe(true)
  })

  it('obsazenou barvu ani prázdné jméno si nikdo nevezme', () => {
    const l = room('Eva', 'Petr')
    expect(applyAction(l, 1, { t: 'me', color: l.slots[0].color })).toBe(false)
    expect(applyAction(l, 1, { t: 'me', name: '  ' })).toBe(false)
    expect(applyAction(l, 1, { t: 'me', color: 6, civ: 'mayans', name: ' Pavel ' })).toBe(true)
    expect(l.slots[1]).toMatchObject({ color: 6, civ: 'mayans', name: 'Pavel' })
  })

  it('během zápasu se nic nemění', () => {
    const l = room('Eva', 'Petr')
    l.phase = 'match'
    expect(applyAction(l, 0, { t: 'map', size: 96 })).toBe(false)
  })
})

describe('začátek zápasu', () => {
  it('čeká, až jsou všichni připravení', () => {
    const l = room('Eva', 'Petr')
    expect(startBlock(l)).toContain('Petr')
    applyAction(l, 1, { t: 'me', ready: true })
    expect(startBlock(l)).toBe(null)
    l.slots[1].online = false
    expect(startBlock(l)).toContain('Petr')
  })

  it('změna mapy zruší připravenost, zveřejnění ne', () => {
    const l = room('Eva', 'Petr')
    applyAction(l, 1, { t: 'me', ready: true })
    applyAction(l, 0, { t: 'map', listed: false })
    expect(startBlock(l)).toBe(null)
    applyAction(l, 0, { t: 'map', size: 96 })
    expect(startBlock(l)).not.toBe(null)
  })

  it('Temný les potřebuje pro čtyři větší mapu a na ostrovy zatím nejsou lodě', () => {
    const l = room('Eva')
    for (const index of [1, 2, 3]) applyAction(l, 0, { t: 'slot', index, type: 'bot' })
    applyAction(l, 0, { t: 'map', mapType: 'blackForest', size: 48 })
    expect(startBlock(l)).toContain('větší mapa')
    applyAction(l, 0, { t: 'map', size: 72 })
    expect(startBlock(l)).toBe(null)
    applyAction(l, 0, { t: 'map', mapType: 'islands' })
    expect(startBlock(l)).toContain('lodě')
  })

  it('sám hrát nejde, proti počítači ano', () => {
    const l = room('Eva')
    expect(startBlock(l)).not.toBe(null)
    applyAction(l, 0, { t: 'slot', index: 3, type: 'bot', level: 'easy' })
    expect(startBlock(l)).toBe(null)
    expect(matchSettings(l).players).toMatchObject([
      { name: 'Eva', bot: null },
      { name: 'Počítač 4', bot: 'easy' },
    ])
  })

  it('po zápase je místnost připravená na odvetu na jiné mapě', () => {
    const l = room('Eva', 'Petr')
    applyAction(l, 1, { t: 'me', ready: true })
    l.phase = 'match'
    afterMatch(l, 99)
    expect(l).toMatchObject({ phase: 'lobby', seed: 99 })
    expect(l.slots[1].ready).toBe(false)
  })
})

describe('text od hráče', () => {
  it('ořízne, zkrátí a zahodí neviditelné znaky', () => {
    expect(cleanText('  a\n\tb\u202e  c\u0000 ', 20)).toBe('a b c')
    expect(cleanText('😀'.repeat(30), 20)).toBe('😀'.repeat(20))
    expect(cleanText('\u200b \u200b', 20)).toBe('')
  })
})
