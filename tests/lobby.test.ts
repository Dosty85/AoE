import { describe, expect, it } from 'vitest'
import { CIVS } from '@shared/civs'
import { afterMatch, applyAction, cleanText, drawCivs, LobbyState, matchSettings, newLobby, seat, sidesNote, startBlock, unseat } from '@shared/lobby'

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
    expect(seat(room(...'abcdefgh'), { name: 'i' })).toBe(null)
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
    expect(applyAction(l, 0, { t: 'map', mapType: 'yucatan', size: 120, seed: 5 })).toBe(true)
    expect(l).toMatchObject({ mapType: 'yucatan', size: 120, seed: 5 })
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
    expect(applyAction(l, 0, { t: 'map', size: 120 })).toBe(false)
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
    applyAction(l, 0, { t: 'map', size: 120 })
    expect(startBlock(l)).not.toBe(null)
  })

  it('Temný les potřebuje pro čtyři větší mapu, ostrovy se hrají na každé', () => {
    const l = room('Eva')
    for (const index of [1, 2, 3]) applyAction(l, 0, { t: 'slot', index, type: 'bot' })
    applyAction(l, 0, { t: 'map', mapType: 'blackForest', size: 60 })
    expect(startBlock(l)).toContain('větší mapa')
    applyAction(l, 0, { t: 'map', size: 90 })
    expect(startBlock(l)).toBe(null)
    applyAction(l, 0, { t: 'map', mapType: 'islands', size: 60 })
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

describe('příroda a legendy', () => {
  it('příroda a legendy jsou vypnuté a do nastavení se nepíšou', () => {
    const s = matchSettings(newLobby('', 1))
    expect([s.nature, s.legends, s.mood]).toEqual([undefined, undefined, undefined])
  })

  it('Ráz se posílá, jen když má co ovlivnit', () => {
    const l = { ...newLobby('', 1), mood: 'harsh' as const }
    expect(matchSettings(l).mood).toBeUndefined()
    expect(matchSettings({ ...l, legends: true })).toMatchObject({ legends: true, mood: 'harsh' })
    expect(matchSettings({ ...l, nature: 'low' })).toMatchObject({ nature: 'low', mood: 'harsh' })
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

  it('dva týmy se předvyplní napůl a vybírá se jen Tým 1 a Tým 2', () => {
    const l = four()
    applyAction(l, 0, { t: 'map', mode: 'two' })
    expect(matchSettings(l).teams).toEqual([1, 1, 2, 2])
    expect(l.slots.some((s) => s.ready)).toBe(false)
    for (const team of [null, 3, 4]) expect(applyAction(l, 1, { t: 'me', team })).toBe(false)
    applyAction(l, 0, { t: 'slot', index: 4, type: 'bot' })
    expect(applyAction(l, 0, { t: 'slot', index: 4, type: 'bot', team: 3 })).toBe(false)
    expect(applyAction(l, 0, { t: 'slot', index: 4, type: 'bot', team: 2 })).toBe(true)
  })

  it('dva týmy nemusí být stejně velké, jen na to místnost upozorní', () => {
    const l = four()
    applyAction(l, 0, { t: 'map', mode: 'two' })
    applyAction(l, 1, { t: 'me', team: 2 })
    l.slots.forEach((s) => (s.ready = true))
    expect([startBlock(l), sidesNote(l)]).toEqual([null, 'Strany nejsou vyrovnané: 3 proti 1.'])
    applyAction(l, 0, { t: 'me', team: 2 })
    l.slots.forEach((s) => (s.ready = true))
    expect(startBlock(l)).toBe('Všichni jsou ve stejném týmu. Někdo musí být soupeř.')
  })

  it('dva hráči stojí ve dvou týmech proti sobě', () => {
    const l = room('Eva', 'Petr')
    applyAction(l, 0, { t: 'map', mode: 'two' })
    expect(matchSettings(l).teams).toEqual([1, 2])
  })

  it('kdo přijde do rozdělené místnosti, doplní menší tým, až do osmi hráčů', () => {
    const l = room('Eva')
    applyAction(l, 0, { t: 'map', mode: 'two' })
    seat(l, { name: 'Petr' })
    seat(l, { name: 'Jana' })
    for (let index = 3; index < 8; index++) applyAction(l, 0, { t: 'slot', index, type: 'bot' })
    expect(matchSettings(l).teams).toEqual([1, 2, 1, 2, 1, 2, 1, 2])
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

  it('bez zámku se týmy mění za hry a nastavení nese pravidlo vítězství', () => {
    const l = room('Eva', 'Petr', 'Jana')
    applyAction(l, 0, { t: 'map', lock: false, victory: 'single' })
    expect(matchSettings(l)).toMatchObject({ diplomacy: 'free', victory: 'single' })
    applyAction(l, 0, { t: 'map', mode: 'teams' })
    expect(matchSettings(l)).toMatchObject({ diplomacy: 'free', teams: [1, 1, 2] })
    applyAction(l, 0, { t: 'map', lock: true })
    expect(matchSettings(l)).not.toHaveProperty('diplomacy')
  })

  it('osm hráčů se rozdělí až do čtyř týmů a chce velkou mapu', () => {
    const l = room('Eva')
    for (let index = 1; index < 8; index++) applyAction(l, 0, { t: 'slot', index, type: 'bot' })
    expect(new Set(l.slots.map((s) => s.color)).size).toBe(8)
    applyAction(l, 0, { t: 'map', mode: 'teams' })
    expect(matchSettings(l).teams).toEqual([1, 1, 1, 1, 2, 2, 2, 2])
    for (let index = 1; index < 8; index++) applyAction(l, 0, { t: 'slot', index, type: 'bot', team: (index % 4) + 1 })
    expect(matchSettings(l).teams).toEqual([1, 2, 3, 4, 1, 2, 3, 4])
    expect(startBlock(l)).toContain('velká')
    applyAction(l, 0, { t: 'map', size: 120 })
    expect(startBlock(l)).toBe(null)
  })

  it('náhodný národ se losuje až z hotového nastavení', () => {
    const l = room('Eva', 'Petr')
    applyAction(l, 1, { t: 'me', civ: 'random' })
    const s = matchSettings(l)
    expect(drawCivs(s, () => 0).players.map((p) => p.civ)).toEqual([l.slots[0].civ, Object.keys(CIVS)[0]])
    expect(drawCivs(s, () => 0.9999).players[1].civ).toBe(Object.keys(CIVS).at(-1))
    expect(s.players[1].civ).toBe('random')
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
