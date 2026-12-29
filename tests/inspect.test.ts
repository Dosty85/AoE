import { describe, expect, it } from 'vitest'
import { defaultSettings } from '@shared/match'
import { gainTech } from '@shared/sim/research'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { GameState, createState, entityById, spawn } from '@shared/sim/state'
import { Command } from '@shared/sim/step'
import { Commander } from '../client/src/game/commander'
import { stillThere, viewPick } from '../client/src/input/inspect'
import { PickTarget, maskFromAlpha } from '../client/src/input/picking'
import { resourceInfo, resourceNotes, unitInfo } from '../client/src/ui/selectionInfo'
import { emptyGame, foggyGame, putResource, run } from './helpers'

const box = (id: number, unit: boolean, order: number, x = 0, size = 80): PickTarget => ({
  id, x, y: 0, order, unit, radius: 0, mask: maskFromAlpha(() => 255, size, size, 0.5, 1, 1),
})
const none: PickTarget[] = []

describe('co vybere levý klik', () => {
  it('vlastní jednotka vyhraje nad cizí, i když stojí za ní', () => {
    expect(viewPick([box(1, true, 1)], [box(2, true, 9)], none, 0, -20, 10)).toEqual({ id: 1 })
  })

  it('cizí jednotka před vlastní budovou jde prohlédnout, budova před ní vyhraje', () => {
    const home = box(1, false, 5, 0, 240)
    expect(viewPick([home], [box(2, true, 9)], none, 0, -20, 10)).toEqual({ id: 2 })
    expect(viewPick([home], [box(2, true, 1)], none, 0, -20, 10)).toEqual({ id: 1 })
  })

  it('těsně vedle vlastní jednotky ji vezme, přesná trefa cizí má ale přednost', () => {
    const mine = box(1, true, 1)
    expect(viewPick([mine], none, [box(7, false, 9, 0, 240)], 46, -20, 10)).toEqual({ id: 1 })
    expect(viewPick([mine], [box(2, true, 1, 84)], none, 46, -20, 10)).toEqual({ id: 2 })
  })

  it('zdroj se vybere, když bod netrefí jednotku ani budovu před ním', () => {
    const tree = [box(33, false, 9, 0, 240)]
    expect(viewPick(none, none, tree, 0, -20, 10)).toEqual({ tile: 33 })
    expect(viewPick(none, [box(2, true, 1)], tree, 0, -20, 10)).toEqual({ id: 2 })
    expect(viewPick([box(1, false, 12, 0, 240)], none, tree, 0, -20, 10)).toEqual({ id: 1 })
    expect(viewPick([box(1, false, 2, 0, 240)], none, tree, 0, -20, 10)).toEqual({ tile: 33 })
    expect(viewPick(none, none, tree, 500, -20, 10)).toBe(null)
  })
})

/** Hra tak, jak ji zná klient hráče 0. */
function client(world: GameState): { state: GameState; sync(): void } {
  const state = createState(structuredClone(world.map))
  const [enc, dec] = [new SnapshotEncoder(0), new SnapshotDecoder(0)]
  const sync = (): void => dec.apply(state, enc.encode(world))
  sync()
  return { state, sync }
}

describe('prohlížení končí s tím, co je vidět', () => {
  it('jednotka zmizí v mlze, zapamatovaná budova zůstane, jak byla', () => {
    const world = foggyGame()
    const scout = spawn(world, 0, 'villager', 20, 20)
    const foe = spawn(world, 1, 'villager', 22, 20)
    const house = spawn(world, 1, 'house', 20, 22)
    run(world, 0.3)
    const { state, sync } = client(world)
    expect(stillThere(state, 0, { id: foe.id })).toBe(true)
    Object.assign(scout, { x: 4, y: 30 })
    run(world, 0.3)
    house.hp = 1
    sync()
    expect(stillThere(state, 0, { id: foe.id })).toBe(false)
    expect(stillThere(state, 0, { id: house.id })).toBe(true)
    const info = unitInfo(state, entityById(state, house.id)!, 0)
    expect(info.hp).toBe(house.maxHp)
    expect(info.notes[0]).toBe('Tak vypadala, když jsi ji viděl naposledy')
  })

  it('zdroj jde prohlížet, dokud o něm hráč ví, v mlze s upozorněním', () => {
    const s = foggyGame()
    putResource(s.map, 5, 34, 'gold', 400)
    putResource(s.map, 20, 20, 'gold', 400)
    const scout = spawn(s, 0, 'villager', 20, 22)
    const [near, far] = [34 * 40 + 5, 20 * 40 + 20]
    expect(stillThere(s, 0, { tile: far })).toBe(false)
    run(s, 0.3)
    expect(resourceNotes(s, 0, far)).toEqual([])
    Object.assign(scout, { x: 4, y: 30 })
    run(s, 0.3)
    expect(stillThere(s, 0, { tile: far })).toBe(true)
    expect(resourceNotes(s, 0, far)).toEqual(['Teď sem nevidíš, může tu zbývat míň'])
    s.map.tiles[near].resource = null
    expect(stillThere(s, 0, { tile: near })).toBe(false)
  })
})

describe('panel cizí věci', () => {
  const UNKNOWN = 'Čísla bez vylepšení, ta u cizích neznáš'

  it('soupeřova vylepšení klient nezná, ukáže čísla bez nich a řekne to', () => {
    const world = emptyGame()
    const foe = spawn(world, 1, 'archer', 5, 5)
    gainTech(world, world.players[1], 'fletching')
    Object.assign(foe, { carry: 5, carryKind: 'wood' })
    const { state } = client(world)
    const info = unitInfo(state, entityById(state, foe.id)!, 0)
    expect(info.stats).toEqual([{ label: 'Útok', value: '4' }, { label: 'Brnění', value: '0 / 0' }, { label: 'Dosah', value: '4' }])
    expect(info.load).toBe(null)
    expect(info.notes).toEqual(['Stojí', UNKNOWN])
  })

  it('co cizí vesničan přesně dělá, klient neví, tak si nevymýšlí', () => {
    const s = emptyGame()
    const v = spawn(s, 1, 'villager', 5, 5)
    const doing = (act: typeof v.act): string => unitInfo(s, Object.assign(v, { act }), 0).notes[0]
    expect([doing('idle'), doing('chop'), doing('mine'), doing('walk'), doing('fight')]).toEqual(['Stojí', 'Pracuje', 'Pracuje', 'Jde', 'Bojuje'])
  })

  it('u cizí budovy netvrdí nic o posádce ani o jídle na poli', () => {
    const s = emptyGame()
    for (const kind of ['farm', 'townCenter', 'house'] as const) expect(unitInfo(s, spawn(s, 1, kind, 8, 8), 0).notes).toEqual([UNKNOWN])
    expect(unitInfo(s, spawn(s, 1, 'house', 14, 14, 6), 0).notes[0]).toBe('Staví se: 25 %')
  })

  it('zvíře ukáže jídlo a varování, vlastní ovce taky', () => {
    const s = emptyGame()
    const boar = unitInfo(s, spawn(s, -1, 'boar', 5, 5), 0)
    expect(boar).toMatchObject({ name: 'Kanec', hp: 75 })
    expect(boar.stats[0]).toEqual({ label: 'Jídlo', value: '340' })
    expect(boar.notes).toEqual(['Hodně jídla, ale brání se. Osamělého vesničana zabije.'])
    expect(unitInfo(s, spawn(s, -1, 'wolf', 7, 5), 0).stats[0].label).toBe('Útok')
    expect(unitInfo(s, spawn(s, 0, 'sheep', 9, 5)).stats[0]).toEqual({ label: 'Jídlo', value: '100' })
  })

  it('zdroj ukáže jméno a kolik v něm zbývá', () => {
    const s = emptyGame()
    putResource(s.map, 3, 3, 'gold', 390)
    putResource(s.map, 4, 3, 'food', 125)
    putResource(s.map, 5, 3, 'food', 200)
    s.map.tiles[65].terrain = 'water'
    expect(resourceInfo(s.map, 63)).toEqual({ name: 'Ložisko zlata', kind: 'gold', left: 390 })
    expect(resourceInfo(s.map, 64)?.name).toBe('Keř s bobulemi')
    expect(resourceInfo(s.map, 65)?.name).toBe('Hejno ryb')
    expect(resourceInfo(s.map, 66)).toBe(null)
  })
})

describe('prohlížení nedává rozkazy', () => {
  function setup() {
    const state = emptyGame()
    const sent: Command[] = []
    const commander = new Commander(
      { settings: defaultSettings(), state, me: 0, command: (c) => void sent.push(c), tick: () => undefined, paused: null, pause: () => undefined },
      { refuse: () => undefined, confirm: () => undefined, centerOn: () => undefined },
    )
    return { state, sent, commander, mine: spawn(state, 0, 'knight', 2, 2), foe: spawn(state, 1, 'knight', 6, 6) }
  }

  it('zruší výběr, panel příkazů je prázdný a pravý klik ani klávesy nic nepošlou', () => {
    const { commander, sent, mine, foe } = setup()
    commander.select([mine.id])
    commander.inspect({ id: foe.id })
    expect(commander.viewed).toEqual({ id: foe.id })
    expect(commander.selection()).toEqual([])
    expect(commander.card().every((c) => c === null)).toBe(true)
    commander.issue({ own: null, enemy: null, resource: null, ground: { gx: 9, gy: 9 } })
    commander.runKey({ type: 'demolish' })
    commander.runKey({ type: 'group', op: 'set', n: 1 })
    commander.runKey({ type: 'group', op: 'recall', n: 1 })
    expect(sent).toEqual([])
    expect(commander.viewed).toEqual({ id: foe.id })
    commander.select([mine.id])
    expect(commander.viewed).toBe(null)
  })

  it('Esc ho zavře, konec cíle taky', () => {
    const { state, commander, foe } = setup()
    commander.inspect({ id: foe.id })
    commander.runKey({ type: 'cancel' })
    expect(commander.viewed).toBe(null)
    commander.inspect({ id: foe.id })
    state.entities = state.entities.filter((e) => e !== foe)
    commander.prune()
    expect(commander.viewed).toBe(null)
  })

  it('kdo přejde k nám, je normálně vybraný, koho nám přemluví, z výběru zmizí', () => {
    const { commander, mine, foe } = setup()
    commander.inspect({ id: foe.id })
    foe.owner = 0
    commander.prune()
    expect([...commander.selected]).toEqual([foe.id])
    expect(commander.viewed).toBe(null)
    commander.select([mine.id, foe.id])
    mine.owner = 1
    commander.prune()
    expect([...commander.selected]).toEqual([foe.id])
  })
})
