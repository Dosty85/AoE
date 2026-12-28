import { describe, expect, it } from 'vitest'
import { afterMatch, applyAction, cleanText, LobbyState, matchSettings, newLobby, seat, sidesNote, startBlock, unseat } from '@shared/lobby'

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

  it('Temný les potřebuje pro čtyři větší mapu, ostrovy se hrají na každé', () => {
    const l = room('Eva')
    for (const index of [1, 2, 3]) applyAction(l, 0, { t: 'slot', index, type: 'bot' })
    applyAction(l, 0, { t: 'map', mapType: 'blackForest', size: 48 })
    expect(startBlock(l)).toContain('větší mapa')
    applyAction(l, 0, { t: 'map', size: 72 })
    expect(startBlock(l)).toBe(null)
    applyAction(l, 0, { t: 'map', mapType: 'islands', size: 48 })
    expect(startBlock(l)).toBe(null)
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

describe('mlha války', () => {
  it('výchozí je neznámá mapa a do nastavení se píše jen jiná volba', () => {
    const l = room('Eva', 'Petr')
    expect([l.fog, matchSettings(l)]).toEqual(['hidden', expect.not.objectContaining({ fog: expect.anything() })])
    l.slots[1].ready = true
    applyAction(l, 0, { t: 'map', fog: 'revealed' })
    expect([matchSettings(l).fog, l.slots[1].ready]).toEqual(['revealed', false])
  })

  it('host ji nezmění', () => {
    const l = room('Eva', 'Petr')
    applyAction(l, 1, { t: 'map', fog: 'revealed' })
    expect(l.fog).toBe('hidden')
  })
})

describe('kdo s kým', () => {
  const four = (): LobbyState => {
    const l = room('Eva', 'Petr', 'Jana', 'Ota')
    l.slots.forEach((s) => (s.ready = true))
    return l
  }

  it('každý sám se do nastavení zápasu nepíše, ať je stejné jako dřív', () => {
    expect(Object.keys(matchSettings(four()))).toEqual(['seed', 'mapType', 'size', 'players', 'wonders'])
  })

  it('2 na 2 předvyplní dvojice a vyžaduje přesně dva a dva', () => {
    const l = four()
    applyAction(l, 0, { t: 'map', mode: 'duos' })
    expect(matchSettings(l).teams).toEqual([1, 1, 2, 2])
    expect(l.slots.map((s) => s.ready)).toEqual([false, false, false, false])
    l.slots.forEach((s) => (s.ready = true))
    expect(startBlock(l)).toBe(null)
    applyAction(l, 1, { t: 'me', team: 2 })
    l.slots.forEach((s) => (s.ready = true))
    expect(startBlock(l)).toBe('Pro 2 na 2 jsou potřeba dvě dvojice.')
    expect(applyAction(l, 1, { t: 'me', team: null })).toBe(false)
  })

  it('kdo přijde do rozdělené místnosti, doplní dvojice', () => {
    const l = room('Eva')
    applyAction(l, 0, { t: 'map', mode: 'duos' })
    seat(l, { name: 'Petr' })
    seat(l, { name: 'Jana' })
    applyAction(l, 0, { t: 'slot', index: 3, type: 'bot' })
    expect(matchSettings(l).teams).toEqual([1, 1, 2, 2])
  })

  it('lidé proti počítačům se rozdělí sami', () => {
    const l = room('Eva', 'Petr')
    applyAction(l, 0, { t: 'map', mode: 'bots' })
    l.slots[1].ready = true
    expect(startBlock(l)).toBe('Chybí počítač, proti kterému budete hrát.')
    applyAction(l, 0, { t: 'slot', index: 2, type: 'bot' })
    l.slots[1].ready = true
    expect([startBlock(l), matchSettings(l).teams]).toEqual([null, [1, 1, 2]])
    expect(sidesNote(l)).toBe('Strany nejsou vyrovnané: 2 proti 1.')
  })

  it('všichni v jednom týmu hrát nemůžou', () => {
    const l = room('Eva', 'Petr')
    applyAction(l, 0, { t: 'map', mode: 'teams' })
    l.slots[1].ready = true
    expect(startBlock(l)).toBe('Všichni jsou ve stejném týmu. Někdo musí být soupeř.')
    applyAction(l, 1, { t: 'me', team: null })
    l.slots[1].ready = true
    expect([startBlock(l), matchSettings(l).teams]).toEqual([null, [1, null]])
  })

  it('div světa jde ke hře zakázat, jinak se s ním hraje', () => {
    const l = newLobby('ABCDE', 1)
    seat(l, { name: 'Eva' })
    expect(matchSettings(l).wonders).toBe(true)
    applyAction(l, 0, { t: 'map', wonders: false })
    expect(matchSettings(l).wonders).toBe(false)
  })

  it('volná diplomacie chce tři hráče a nese pravidlo vítězství', () => {
    const l = room('Eva', 'Petr')
    applyAction(l, 0, { t: 'map', mode: 'free', victory: 'single' })
    l.slots[1].ready = true
    expect(startBlock(l)).toBe('Volná diplomacie potřebuje aspoň tři hráče.')
    seat(l, { name: 'Jana' })
    l.slots.forEach((s) => (s.ready = true))
    expect(startBlock(l)).toBe(null)
    expect(matchSettings(l)).toMatchObject({ diplomacy: 'free', victory: 'single', teams: [null, null, null] })
  })

  it('tým si mění každý sám, zakladatel ještě počítačům, režim jen zakladatel', () => {
    const l = room('Eva', 'Petr')
    expect(applyAction(l, 1, { t: 'map', mode: 'teams' })).toBe(false)
    expect(applyAction(l, 1, { t: 'me', team: 2 })).toBe(false) // každý sám nemá týmy
    applyAction(l, 0, { t: 'map', mode: 'teams' })
    applyAction(l, 0, { t: 'slot', index: 2, type: 'bot', team: 2 })
    expect(l.slots[2].team).toBe(2)
    expect(applyAction(l, 1, { t: 'slot', index: 2, type: 'bot', team: 1 })).toBe(false)
  })
})
