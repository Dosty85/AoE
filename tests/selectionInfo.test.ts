import { describe, expect, it } from 'vitest'
import { defaultSettings } from '@shared/match'
import { gainTech } from '@shared/sim/research'
import { Entity, GameState, createEntity, spawn } from '@shared/sim/state'
import { groupKinds } from '../client/src/input/selection'
import { playerColor, playerName } from '../client/src/ui/players'
import { unitInfo } from '../client/src/ui/selectionInfo'
import { emptyGame } from './helpers'

describe('panel výběru', () => {
  const stats = (s: GameState, e: Entity) => Object.fromEntries(unitInfo(s, e).stats.map((x) => [x.label, x.value]))

  it('u jednotky ukáže zdraví, boj, náklad a co dělá', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 2, 2)
    v.hp = 12.4
    expect(unitInfo(s, v).load).toBe(null)
    v.carry = 6.7
    v.carryKind = 'wood'
    expect(unitInfo(s, v)).toMatchObject({ name: 'Vesničan', hp: 13, maxHp: 25, load: { kind: 'wood', amount: 6, max: 10 }, notes: ['Nemá co dělat'] })
    expect(stats(s, v)).toEqual({ Útok: '3', Brnění: '0 / 0' })
    Object.assign(v, { task: 'gather', act: 'chop' })
    expect(unitInfo(s, v).notes).toEqual(['Kácí strom'])
  })

  it('vylepšení připočte k základu, takže je vidět, co přidalo', () => {
    const s = emptyGame()
    const a = spawn(s, 0, 'archer', 2, 2)
    const p = s.players[0]
    gainTech(s, p, 'fletching')
    gainTech(s, p, 'paddedArcherArmor')
    expect(stats(s, a)).toEqual({ Útok: '4+1', Brnění: '0+1 / 0+1', Dosah: '4+1' })
  })

  it('u pocestného řekne, kdo to je a co s ním; zdraví a boj ne, neublíží mu nikdo', () => {
    const s = emptyGame()
    const merc = Object.assign(spawn(s, -1, 'manAtArms', 2, 2), { neutral: true })
    expect(unitInfo(s, merc, 0)).toMatchObject({ name: 'Žoldák', maxHp: 0, stats: [] })
    expect(unitInfo(s, merc, 0).notes.join()).toContain('80 zlata')
    const merchant = Object.assign(spawn(s, -1, 'merchant', 4, 2), { neutral: true, carry: 150 })
    expect(unitInfo(s, merchant, 0)).toMatchObject({ name: 'Kupec', maxHp: 0, stats: [], load: null })
    const horse = Object.assign(spawn(s, -1, 'trojanHorse', 6, 2), { neutral: true })
    expect(unitInfo(s, horse, 0).maxHp).toBeGreaterThan(0)
  })

  it('vlastní jednotka jde jednat', () => {
    const s = emptyGame()
    expect(unitInfo(s, Object.assign(spawn(s, 0, 'soldier', 2, 2), { task: 'visit', act: 'walk' })).notes[0]).toBe('Jde vyjednávat')
    const man = Object.assign(spawn(s, 0, 'soldier', 3, 3), { task: 'visit', act: 'walk', goal: { type: 'visit', targetId: 77 } })
    for (const [kind, text] of [['altar', 'Nese oběť bohům'], ['sword', 'Jde k meči v kameni']] as const) {
      s.seenSites = [{ id: 77, kind, x: 5, y: 5, radius: 1, readyAt: 0 }]
      expect(unitInfo(s, man).notes[0]).toBe(text)
    }
    expect(unitInfo(s, Object.assign(man, { act: 'pull' })).notes[0]).toBe('Tahá meč z kamene')
  })

  it('zdraví živé jednotky nikdy neukáže nulu', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 2, 2)
    v.hp = 0.2
    expect(unitInfo(s, v).hp).toBe(1)
  })

  it('u budovy řekne, co je na ní zvláštní', () => {
    const s = emptyGame()
    expect(unitInfo(s, spawn(s, 0, 'house', 2, 2, 6)).notes).toEqual(['Staví se: 25 %'])
    expect(unitInfo(s, spawn(s, 0, 'house', 6, 2)).notes).toEqual(['Populace +5'])
    const farm = spawn(s, 0, 'farm', 10, 10)
    farm.food = 90
    expect(unitInfo(s, farm).notes).toEqual(['Zbývá jídla: 90 z 175'])
    const tc = spawn(s, 0, 'townCenter', 15, 15)
    tc.garrison.push(createEntity(99, 0, 'villager', 0, 0), createEntity(98, 0, 'villager', 0, 0))
    expect(unitInfo(s, tc).notes).toEqual(['Šípů najednou: 3'])
  })

  it('trebuchet řekne, jestli je složený, a mnich, jestli léčí nebo přemlouvá', () => {
    const s = emptyGame()
    const t = spawn(s, 0, 'trebuchet', 2, 2)
    expect(unitInfo(s, t).notes).toEqual(['Složený, může jet'])
    t.mode = 'unpacked'
    expect(unitInfo(s, t).notes).toEqual(['Rozložený, může střílet'])
    const m = spawn(s, 0, 'monk', 4, 4)
    Object.assign(m, { act: 'fight', target: t.id })
    expect(unitInfo(s, m).notes).toEqual(['Léčí'])
    m.target = spawn(s, 1, 'soldier', 5, 5).id
    expect(unitInfo(s, m).notes).toEqual(['Přemlouvá'])
  })

  it('víc jednotek rozdělí podle druhu', () => {
    const s = emptyGame()
    const a = spawn(s, 0, 'archer', 2, 2)
    const k = spawn(s, 0, 'knight', 3, 2)
    const b = spawn(s, 0, 'archer', 4, 2)
    b.hp = 15
    expect(groupKinds([a, k, b])).toEqual([
      { kind: 'archer', ids: [a.id, b.id], health: 0.75 },
      { kind: 'knight', ids: [k.id], health: 1 },
    ])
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
})
