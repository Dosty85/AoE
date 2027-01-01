import { describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { MERCENARY, NatureKind } from '@shared/data/nature'
import { UNITS } from '@shared/data/units'
import { MapType, MatchSettings, Mood, defaultSettings } from '@shared/match'
import { candidates, eventsFor, startEvent, startNature } from '@shared/sim/nature'
import type { NatureEvent } from '@shared/sim/nature'
import { rerouteAround } from '@shared/sim/movement'
import { goalOf } from '@shared/sim/plan'
import { dist } from '@shared/sim/shots'
import { gainTech } from '@shared/sim/research'
import { createMatch } from '@shared/sim/setup'
import { startFog } from '@shared/sim/sight'
import { Entity, EntityKind, GameState, entityById, popCap, popUsed, spawn } from '@shared/sim/state'
import { Command, applyCommand, step } from '@shared/sim/step'
import { visitBlock } from '@shared/sim/visit'
import { SnapMsg, SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { authorize } from '../server/src/authorize'
import { parseCommand } from '../server/src/validate'
import { befriend, emptyGame, flood, freeGame, run } from './helpers'

const MINUTE = 60 * SIM_HZ
const [someone] = defaultSettings().players

/** Hráči s Town Center v rozích, 10. minuta. Příroda sama nic neplánuje, události spouští test. */
function game(over: Partial<MatchSettings> = {}, size = 60, players = 2): GameState {
  const s = freeGame(players, size)
  startNature(s, defaultSettings({ nature: 'medium', players: Array.from({ length: players }, () => someone), ...over }), 1)
  s.nature!.nextAt = Infinity
  s.tick = 10 * MINUTE
  for (const p of s.players) p.gold = 200
  return s
}
const people = (s: GameState, ev: NatureEvent): Entity[] => ev.ids!.flatMap((id) => entityById(s, id) ?? [])
const visit = (e: Entity | Entity[], on: { id: number }, more: Partial<Extract<Command, { type: 'visit' }>> = {}): Command =>
  ({ type: 'visit', ids: [e].flat().map((o) => o.id), targetId: on.id, ...more })
const golds = (s: GameState): number[] => s.players.map((p) => p.gold)
const news = (s: GameState, kind: string) => s.news.filter((n) => n.kind === kind)

/** Žoldák uprostřed mapy. */
function camp(s: GameState, x = 30, y = 30): { ev: NatureEvent; merc: Entity } {
  const ev = startEvent(s, 'mercenary', undefined, { at: { x, y }, radius: 2 })!
  return { ev, merc: people(s, ev)[0] }
}

describe('žoldák', () => {
  it('stojí 80 zlata a čeká, bez zlata se nic nestane', () => {
    const s = game()
    const { ev, merc } = camp(s)
    expect(merc).toMatchObject({ x: 30, y: 30, owner: -1, neutral: true })
    const man = spawn(s, 0, 'villager', 24, 30)
    s.players[0].gold = 79
    run(s, 5)
    expect(merc.owner).toBe(-1) // sám se nepřidá
    expect(visitBlock(s, 0, merc.id)).toBe('poor')
    expect(authorize(s, visit(man, merc), 0)).toBeNull()
    s.players[0].gold = 100
    expect(visitBlock(s, 0, merc.id)).toBeNull()
    applyCommand(s, visit(man, merc))
    expect(goalOf(man)).toEqual({ type: 'visit', targetId: merc.id })
    expect(golds(s)).toEqual([100, 200]) // platí se až na místě
    run(s, 4)
    expect(golds(s)).toEqual([20, 200])
    expect(merc).toMatchObject({ owner: 0, neutral: false })
    expect(man).toMatchObject({ task: 'idle', path: [] })
    expect(news(s, 'prize')).toMatchObject([{ player: 0, to: [0], nature: 'mercenary' }])
    expect(s.nature!.events).not.toContain(ev)
  })

  it('kdo cestou o zlato přijde, neplatí a zůstane stát', () => {
    const s = game()
    const { merc } = camp(s)
    const man = spawn(s, 0, 'soldier', 24, 30)
    applyCommand(s, visit(man, merc))
    run(s, 0.5)
    s.players[0].gold = 79
    run(s, 5)
    expect(merc.owner).toBe(-1)
    expect(s.players[0].gold).toBe(79)
    expect(man).toMatchObject({ task: 'idle', path: [], owner: 0 })
    expect(man.x).toBeGreaterThan(28)
  })

  it('dva hráči ve stejném kroku: dostane ho nižší id návštěvníka, druhý neplatí', () => {
    for (const first of [0, 1]) {
      const s = game()
      const { merc } = camp(s)
      const men = [first, 1 - first].map((owner, i) => spawn(s, owner, 'villager', 29 + 2 * i, 30))
      for (const e of [...men].reverse()) applyCommand(s, visit(e, merc))
      step(s, SIM_DT)
      expect(merc.owner).toBe(first)
      expect(s.players[first].gold).toBe(120)
      expect(s.players[1 - first].gold).toBe(200)
      expect(men[1].task).toBe('idle')
    }
  })

  it('celá skupina zaplatí jen jednou', () => {
    const s = game()
    const { merc } = camp(s)
    applyCommand(s, visit(Array.from({ length: 12 }, (_, i) => spawn(s, 0, 'soldier', 24 + (i % 3), 28 + Math.floor(i / 3))), merc))
    run(s, 8)
    expect(s.players[0].gold).toBe(120)
    expect(s.entities.filter((e) => e.task === 'visit')).toEqual([])
  })

  it('druh podle věku toho, kdo ho najme, a jeho zdraví, i nad strop populace', () => {
    for (const [age, kind] of Object.entries(MERCENARY.troop)) {
      const s = game()
      s.players[0].age = age as keyof typeof MERCENARY.troop
      while (popUsed(s, 0) < popCap(s, 0)) spawn(s, 0, 'villager', 10, 10)
      const { merc } = camp(s)
      applyCommand(s, visit(spawn(s, 0, 'villager', 29, 30), merc))
      run(s, 0.2)
      expect(merc).toMatchObject({ kind, hp: UNITS[kind].hp, maxHp: UNITS[kind].hp, owner: 0 })
      expect(popUsed(s, 0)).toBe(popCap(s, 0) + 2)
    }
  })

  it('pozdější vylepšení ho nikdy nezhorší', () => {
    for (const [age, kind] of Object.entries(MERCENARY.troop)) {
      const s = game({}, 60)
      s.players[0].age = age as keyof typeof MERCENARY.troop
      const { merc } = camp(s)
      applyCommand(s, visit(spawn(s, 0, 'villager', 29, 30), merc))
      run(s, 0.2)
      gainTech(s, s.players[0], 'up:manAtArms')
      expect(merc.maxHp, age).toBeGreaterThanOrEqual(UNITS[kind].hp)
    }
  })

  it('po třech minutách odejde a návštěvník zůstane stát', () => {
    const s = game()
    const { ev, merc } = camp(s)
    run(s, 179.9)
    expect(entityById(s, merc.id)).toBe(merc)
    const man = spawn(s, 0, 'villager', 20, 30)
    applyCommand(s, visit(man, merc))
    run(s, 6)
    expect(entityById(s, merc.id)).toBeUndefined()
    expect(s.nature!.events).not.toContain(ev)
    expect(man.task).toBe('idle')
    expect(golds(s)).toEqual([200, 200])
  })
})

describe('příkaz visit', () => {
  it('jde do fronty a po něm se pokračuje', () => {
    const s = game()
    const { merc } = camp(s)
    const man = spawn(s, 0, 'villager', 20, 30)
    applyCommand(s, { type: 'move', ids: [man.id], tx: 20, ty: 26 })
    applyCommand(s, visit(man, merc, { queue: true }))
    applyCommand(s, { type: 'move', ids: [man.id], tx: 30, ty: 20, queue: true })
    expect(man.plan[0]).toEqual({ type: 'visit', targetId: merc.id })
    run(s, 20)
    expect(merc.owner).toBe(0)
    expect([man.x, man.y]).toEqual([30, 20])
  })

  it('kdo ve frontě přijde pozdě, další rozkaz splní i tak', () => {
    const s = game()
    const { merc } = camp(s)
    const man = spawn(s, 0, 'villager', 20, 30)
    applyCommand(s, visit(man, merc))
    applyCommand(s, { type: 'move', ids: [man.id], tx: 20, ty: 20, queue: true })
    applyCommand(s, visit(spawn(s, 1, 'villager', 29, 30), merc))
    run(s, 10)
    expect(merc.owner).toBe(1)
    expect(s.players[0].gold).toBe(200)
    expect([man.x, man.y]).toEqual([20, 20])
  })

  it('server odmítne cizí jednotky, neznámé id i cíl v mlze, všechno stejně', () => {
    const s = game()
    const { merc } = camp(s)
    const [mine, foreign] = [spawn(s, 0, 'villager', 10, 10), spawn(s, 1, 'villager', 50, 10)]
    expect(authorize(s, visit([mine, foreign], merc), 0)).toEqual(visit(mine, merc))
    expect(authorize(s, visit(foreign, merc), 0)).toBeNull()
    startFog(s, 'explored')
    expect(authorize(s, visit(mine, merc), 0)).toBeNull()
    expect(authorize(s, visit(mine, { id: 987654 }), 0)).toBeNull()
    expect([visitBlock(s, 0, merc.id), visitBlock(s, 0, 987654)]).toEqual(['gone', 'gone'])
    s.players[0].gold = 0 // ani chudý se nedozví víc
    expect(visitBlock(s, 0, merc.id)).toBe('gone')
  })

  it('cíl bez obsluhy se odmítne: poutník, zvíře, budova, voják i legendární místo', () => {
    const s = game()
    const man = spawn(s, 0, 'villager', 10, 10)
    const site = { id: s.nextId++, kind: 'henge' as const, x: 20, y: 20, radius: 1, readyAt: 0, tries: {} }
    s.nature!.legends = true
    s.nature!.sites = [site]
    const others = [
      Object.assign(spawn(s, -1, 'villager', 12, 10), { neutral: true }),
      Object.assign(spawn(s, -1, 'trojanHorse', 14, 10), { neutral: true }),
      ...(['wolf', 'manAtArms'] as EntityKind[]).map((k) => spawn(s, -1, k, 40, 40)),
      spawn(s, 1, 'manAtArms', 44, 40), spawn(s, 0, 'house', 5, 20), site,
    ]
    for (const o of others) {
      expect(visitBlock(s, 0, o.id)).toBe('gone')
      expect(authorize(s, visit(man, o), 0)).toBeNull()
    }
  })

  it('loď ani ovce žoldáka nenajme', () => {
    const s = game()
    const { merc } = camp(s)
    for (const kind of ['transportShip', 'sheep'] as const) {
      const e = spawn(s, 0, kind, 30, 31)
      expect(visitBlock(s, 0, merc.id, undefined, e)).toBe('wrongUnit')
      applyCommand(s, visit(e, merc))
      expect(e.task).toBe('idle')
    }
  })

  it('pole od klienta se ověří', () => {
    const ok = { type: 'visit', ids: [1], targetId: 2 }
    expect(parseCommand(ok)).toEqual(ok)
    expect(parseCommand({ ...ok, gift: 'food', queue: true, extra: 1 })).toEqual({ ...ok, gift: 'food', queue: true })
    for (const bad of [{ gift: 'stone' }, { gift: null }, { gift: ['gold'] }, { targetId: '2' }, { targetId: 1.5 }, { targetId: undefined }, { ids: 1 }, { ids: ['1'] }, { queue: 1 }]) expect(parseCommand({ ...ok, ...bad })).toBeNull()
  })

  it('fronta i s darem projde snapshotem', () => {
    const s = emptyGame()
    const man = spawn(s, 0, 'villager', 5, 5)
    man.plan = [{ type: 'visit', targetId: 77 }, { type: 'visit', targetId: 78, gift: 'food' }, { type: 'visit', targetId: 79, gift: 'gold' }, { type: 'move', tx: 3, ty: 4 }]
    const view = emptyGame()
    new SnapshotDecoder(0).apply(view, JSON.parse(JSON.stringify(new SnapshotEncoder(0).encode(s))) as SnapMsg)
    expect(entityById(view, man.id)!.plan).toEqual(man.plan)
  })

  it('klient ze snapshotu pozná totéž co server', () => {
    const s = game()
    const { merc } = camp(s)
    spawn(s, 0, 'villager', 28, 30)
    startFog(s, 'explored')
    const view = emptyGame(60)
    const [enc, dec] = [new SnapshotEncoder(0), new SnapshotDecoder(0)]
    const sync = (): void => dec.apply(view, JSON.parse(JSON.stringify(enc.encode(s))) as SnapMsg)
    sync()
    expect(visitBlock(view, 0, merc.id)).toBeNull()
    s.players[0].gold = 10
    sync()
    expect(visitBlock(view, 0, merc.id)).toBe('poor')
  })
})

/** Dva poutníci uprostřed mapy. */
function pilgrims(s: GameState, x = 30, y = 30): { ev: NatureEvent; men: Entity[] } {
  const ev = startEvent(s, 'pilgrims', undefined, { at: { x, y }, radius: 2 })!
  return { ev, men: people(s, ev) }
}

describe('poutníci', () => {
  it('přidají se sami k první jednotce do 2 dlaždic, i nad strop populace', () => {
    const s = game()
    while (popUsed(s, 0) < popCap(s, 0)) spawn(s, 0, 'villager', 10, 10)
    const { ev, men } = pilgrims(s)
    expect(men).toMatchObject([{ kind: 'villager', neutral: true, owner: -1 }, { kind: 'villager', neutral: true, owner: -1 }])
    const used = popUsed(s, 0)
    const man = spawn(s, 0, 'soldier', 20, 30)
    run(s, 3)
    expect(men.map((e) => e.owner)).toEqual([-1, -1])
    applyCommand(s, { type: 'move', ids: [man.id], tx: 40, ty: 30 })
    let near = Infinity
    while (men[0].owner < 0 && s.tick < 11 * MINUTE) {
      near = Math.min(...men.map((e) => dist(e, man)))
      step(s, SIM_DT)
    }
    expect(near).toBeGreaterThan(1.8)
    expect(near).toBeLessThan(2.2)
    expect(men).toMatchObject([{ kind: 'villager', neutral: false, owner: 0 }, { kind: 'villager', neutral: false, owner: 0 }])
    expect(popUsed(s, 0)).toBe(used + 3)
    expect(news(s, 'prize')).toMatchObject([{ player: 0, to: [0], nature: 'pilgrims' }])
    expect(s.nature!.events).not.toContain(ev)
    applyCommand(s, { type: 'move', ids: men.map((e) => e.id), tx: 25, ty: 25 })
    run(s, 5)
    expect(men[0].x).toBeLessThan(28)
  })

  it('oba dostane ten, kdo je blíž, a zprávu i jeho spojenec', () => {
    const s = game({}, 60, 3)
    befriend(s, 1, 2)
    const { men } = pilgrims(s)
    spawn(s, 0, 'soldier', 28.2, 30)
    spawn(s, 1, 'soldier', 30, 28.6)
    run(s, 0.1)
    expect(men.map((e) => e.owner)).toEqual([1, 1])
    expect(news(s, 'prize')).toMatchObject([{ player: 1, to: [1, 2] }])
  })

  it('ovce, loď ani poražený hráč je nezískají a po třech minutách odejdou', () => {
    const s = game({}, 60, 3)
    s.players[2].out = true
    const { men } = pilgrims(s)
    spawn(s, 0, 'sheep', 30, 31)
    spawn(s, 0, 'transportShip', 31, 30)
    spawn(s, 2, 'soldier', 29, 30)
    run(s, 179.9)
    expect(men.map((e) => e.owner)).toEqual([-1, -1])
    run(s, 0.2)
    expect(men.map((e) => entityById(s, e.id))).toEqual([undefined, undefined])
  })

  it('na Ostrovech má každý žijící hráč vlastní na svém ostrově', () => {
    const s = game({ mapType: 'islands' }, 80, 4)
    flood(s.map, 30, 0, 49, 79)
    flood(s.map, 0, 30, 79, 49)
    s.players[3].out = true
    startEvent(s, 'pilgrims')
    const all = s.nature!.events
    expect(all.map((e) => e.kind)).toEqual(['pilgrims', 'pilgrims', 'pilgrims'])
    expect(all.every((e) => !e.path)).toBe(true)
    all.forEach((e, i) => {
      const hall = s.entities.find((o) => o.owner === i && o.kind === 'townCenter')!
      expect(people(s, e)).toHaveLength(2)
      expect(dist(hall, e.at)).toBeLessThanOrEqual(14)
      expect(dist(hall, e.at)).toBeGreaterThanOrEqual(8)
    })
    // kam se nevejdou všichni, tam nepřijde nikdo
    s.nature!.events = []
    s.entities = s.entities.filter((e) => !e.neutral)
    flood(s.map, 50, 0, 79, 29)
    expect(startEvent(s, 'pilgrims')).toBeNull()
  })
})

/** Kupec s danou cestou, výchozí je zleva doprava středem mapy. */
function trade(s: GameState, path = [{ x: 2, y: 30 }, { x: 30, y: 30 }, { x: 57, y: 30 }]): { ev: NatureEvent; man: Entity } {
  const ev = startEvent(s, 'merchant', undefined, { at: path[1], radius: 4, path })!
  return { ev, man: people(s, ev)[0] }
}
const attackOn = (e: Entity, on: Entity): Command => ({ type: 'attack', ids: [e.id], targetId: on.id })

describe('kupec', () => {
  it('jde 3 minuty od kraje ke kraji a pak zmizí', () => {
    const s = game()
    const { man } = trade(s)
    expect(man).toMatchObject({ kind: 'merchant', neutral: true, owner: -1, carry: 150, carryKind: 'gold' })
    expect(man.x).toBeLessThan(4)
    run(s, 90)
    expect(man.x).toBeGreaterThan(24)
    expect(man.x).toBeLessThan(36)
    run(s, 75)
    expect(entityById(s, man.id)).toBe(man)
    run(s, 15.1)
    expect(man.x).toBeGreaterThan(53)
    expect(entityById(s, man.id)).toBeUndefined()
    expect(s.nature!.events).toEqual([])
    expect(golds(s)).toEqual([200, 200])
  })

  it('voják do 6 dlaždic dává 1 zlato za sekundu jednomu hráči, nejbližšímu, a do skóre se nepočítá', () => {
    const s = game()
    const still = [{ x: 30, y: 30 }, { x: 30, y: 33 }, { x: 30, y: 36 }] // sotva se hne
    const { man } = trade(s, still)
    const [a, b] = [spawn(s, 0, 'soldier', 35, 30), spawn(s, 1, 'soldier', 30, 23.5)]
    b.stance = a.stance = 'passive'
    run(s, 10)
    expect(golds(s)).toEqual([210, 200])
    Object.assign(b, { x: 30, y: 27 })
    run(s, 10)
    expect(golds(s)).toEqual([210, 210])
    for (const e of [a, b]) Object.assign(e, { x: man.x + 6.5, y: man.y })
    run(s, 5)
    expect(golds(s)).toEqual([210, 210])
    expect(s.tallies.map((t) => t.gathered.gold + t.relicGold)).toEqual([0, 0])
  })

  it('spojenec vedle ochránce nic navíc nedostane a vesničan, loď ani schovaný voják nehlídají', () => {
    const s = game()
    befriend(s, 0, 1)
    trade(s, [{ x: 30, y: 30 }, { x: 30, y: 33 }, { x: 30, y: 36 }])
    spawn(s, 1, 'villager', 31, 30)
    spawn(s, 1, 'galley', 32, 30)
    spawn(s, 1, 'watchTower', 28, 30).garrison = [spawn(s, 1, 'archer', 28, 30)]
    s.entities = s.entities.filter((e) => e.kind !== 'archer')
    run(s, 5)
    expect(golds(s)).toEqual([200, 200])
    spawn(s, 0, 'soldier', 33, 30)
    spawn(s, 1, 'soldier', 34, 30)
    run(s, 5)
    expect(golds(s)).toEqual([205, 200])
  })

  it('okradení dá 150 hned, kupec uteče a zloděj je příští cíl nájezdníků', () => {
    for (const order of [visit, attackOn]) {
      const s = game()
      const { man, ev } = trade(s)
      expect(s.nature!.wanted).toBeNull()
      run(s, 60)
      const thief = spawn(s, 1, 'soldier', man.x + 7, man.y + 3)
      applyCommand(s, order(thief, man))
      expect(thief.task).toBe('visit')
      const seen: number[] = []
      for (let i = 0; i < 5 * SIM_HZ && man.carry; i++) {
        seen.push(s.players[1].gold)
        step(s, SIM_DT)
      }
      expect(seen.at(-1)!).toBeLessThan(205) // cestou nejvýš pár zlatých za doprovod
      expect(s.players[1].gold - seen.at(-1)!).toBeGreaterThanOrEqual(150)
      expect(s.nature!.wanted).toBe(1)
      expect(news(s, 'prize')).toMatchObject([{ player: 1, to: [1], nature: 'merchant' }])
      expect(man).toMatchObject({ hp: man.maxHp, neutral: true, carry: 0 })
      const { gold } = s.players[1]
      const from = { x: man.x, y: man.y }
      run(s, 2)
      expect(dist(man, from)).toBeGreaterThan(3) // utíká naplno
      expect(visitBlock(s, 1, man.id)).toBe('gone') // podruhé už nic nemá
      expect(authorize(s, visit(thief, man), 1)).toBeNull()
      expect(authorize(s, attackOn(thief, man), 1)).toBeNull()
      run(s, 25)
      expect(entityById(s, man.id)).toBeUndefined()
      expect(s.nature!.events).not.toContain(ev)
      expect(s.players[1].gold).toBe(gold) // okradený už za ochranu neplatí
      expect(thief).toMatchObject({ task: 'idle', target: null })
    }
  })

  it('dva zloději ve stejném kroku: zlato bere nižší id', () => {
    const s = game()
    const { man } = trade(s)
    run(s, 10)
    const men = [1, 0].map((owner, i) => spawn(s, owner, 'soldier', man.x + 1, man.y + i - 0.5))
    for (const e of men) applyCommand(s, visit(e, man))
    step(s, SIM_DT)
    expect(s.players[1].gold).toBeGreaterThanOrEqual(350)
    expect(s.players[0].gold).toBe(200)
    expect(s.nature!.wanted).toBe(1)
  })

  it('okrást ho umí jen voják, ani útok za pochodu, věž nebo vesničan mu neublíží', () => {
    const s = game()
    const { man } = trade(s)
    run(s, 40)
    const [worker, monk, knight] = [spawn(s, 0, 'villager', man.x + 3, 31), spawn(s, 0, 'monk', man.x + 3, 32), spawn(s, 0, 'knight', man.x + 4, 28)]
    spawn(s, 0, 'watchTower', Math.round(man.x) + 4, 25)
    for (const e of [worker, monk]) {
      expect(visitBlock(s, 0, man.id, undefined, e)).toBe('wrongUnit')
      applyCommand(s, visit(e, man))
      applyCommand(s, attackOn(e, man))
      expect(e.task).toBe('idle')
    }
    applyCommand(s, { type: 'attackMove', ids: [knight.id], tx: Math.round(man.x), ty: 34 })
    run(s, 8)
    expect(man).toMatchObject({ carry: 150, hp: man.maxHp })
    expect(s.nature!.wanted).toBeNull()
  })

  it('doprovod jde s ním, bere zlato a po něm má volno', () => {
    const s = game()
    const { man } = trade(s)
    run(s, 5)
    const knight = spawn(s, 0, 'knight', 10, 26)
    const order: Command = { type: 'guard', ids: [knight.id], targetId: man.id }
    expect(authorize(s, order, 0)).toEqual(order)
    applyCommand(s, order)
    run(s, 100)
    expect(knight.task).toBe('guard')
    expect(dist(knight, man)).toBeLessThan(4)
    expect(s.players[0].gold).toBeGreaterThanOrEqual(298)
    run(s, 80)
    expect(entityById(s, man.id)).toBeUndefined()
    expect(knight.task).toBe('idle')
    // pocestného, který nejde, ani nepřítele doprovázet nejde
    const { merc } = camp(s)
    expect(authorize(s, { ...order, targetId: merc.id }, 0)).toBeNull()
    expect(authorize(s, { ...order, targetId: spawn(s, 1, 'soldier', 20, 20).id }, 0)).toBeNull()
  })

  it('okradeného nikdo dál nedoprovází, ochránce zůstane stát', () => {
    const s = game()
    const { man } = trade(s)
    run(s, 70)
    const guard = spawn(s, 0, 'soldier', man.x + 1, man.y + 1)
    const order: Command = { type: 'guard', ids: [guard.id], targetId: man.id }
    applyCommand(s, order)
    run(s, 5)
    expect(guard.task).toBe('guard')
    const at = { x: guard.x, y: guard.y }
    applyCommand(s, visit(spawn(s, 1, 'soldier', man.x + 1, man.y - 1), man))
    guard.stance = 'passive'
    run(s, 4)
    expect(man.carry).toBe(0)
    expect(guard).toMatchObject({ task: 'idle', path: [] })
    expect(dist(guard, at)).toBeLessThan(1.5)
    expect(authorize(s, order, 0)).toBeNull()
  })

  it('kdo ho ztratí v mlze, jde tam, kde byl naposledy, a víc se nedozví', () => {
    const s = game()
    const { man } = trade(s)
    run(s, 60)
    const thief = spawn(s, 0, 'soldier', man.x + 1, 24)
    startFog(s, 'explored')
    applyCommand(s, visit(thief, man))
    applyCommand(s, { type: 'guard', ids: [spawn(s, 0, 'knight', 8, 8).id], targetId: man.id })
    const last = { x: man.x, y: man.y }
    // kupec se propadne na druhý konec mapy
    Object.assign(man, { x: 50, y: 40, path: [], route: [{ x: 50, y: 55 }] })
    run(s, 0.5)
    expect(visitBlock(s, 0, man.id)).toBe('gone')
    expect(thief).toMatchObject({ task: 'visit', dest: last })
    run(s, 6)
    expect(thief.task).toBe('idle')
    expect(dist(thief, last)).toBeLessThan(2)
    run(s, 5)
    expect(s.entities.find((e) => e.kind === 'knight')).toMatchObject({ task: 'idle' })
    expect(s.players[0].gold).toBe(200)
  })

  it('zastavěnou cestu obejde a když se k cíli nedá, zmizí i tak', () => {
    const s = game()
    const { man } = trade(s)
    run(s, 20)
    for (let y = 0; y < 60; y++) if (y !== 45) spawn(s, 1, 'stoneWall', 20, y)
    rerouteAround(s, s.entities.filter((e) => e.kind === 'stoneWall'))
    run(s, 110)
    expect(man.x).toBeGreaterThan(20)
    for (let y = 0; y < 60; y++) spawn(s, 1, 'stoneWall', 52, y)
    rerouteAround(s, s.entities.filter((e) => e.kind === 'stoneWall' && e.x === 52))
    run(s, 55)
    expect(entityById(s, man.id)).toBeUndefined()
  })
})

/** Skutečný začátek zápasu, na kterém se hledají místa. */
const real = (mapType: MapType, seed: number, players: number): GameState =>
  createMatch(defaultSettings({ seed, size: 120, mapType, nature: 'medium', players: Array.from({ length: players }, () => someone) }), 1)
const halls = (s: GameState): Entity[] => s.entities.filter((e) => e.kind === 'townCenter')
const LANDS: MapType[] = ['arabia', 'blackForest', 'arena', 'coast', 'rivers']

describe('kde se pocestní objeví', () => {
  it('poutníci a žoldák čekají zhruba stejně daleko od všech a nikomu pod nohama', () => {
    let found = 0
    for (const mapType of LANDS)
      for (const players of [2, 4])
        for (const seed of [1, 2, 3])
          for (const kind of ['pilgrims', 'mercenary'] as const) {
            const s = real(mapType, seed, players)
            const ev = startEvent(s, kind)
            if (!ev) continue
            found++
            const what = `${kind} ${mapType} ${seed} ${players}`
            const far = halls(s).map((h) => dist(h, ev.at))
            expect(Math.min(...far), what).toBeGreaterThanOrEqual(14)
            expect(Math.max(...far) / Math.min(...far), what).toBeLessThanOrEqual(2.2)
            for (const e of s.entities) if (e.owner >= 0) expect(dist(e, ev.at), what).toBeGreaterThanOrEqual(8)
            expect(ev).toMatchObject({ show: false, targets: [] })
          }
    expect(found).toBeGreaterThanOrEqual(54) // z 60
  }, 30_000)

  it('kupec jde od kraje ke kraji a základnám se vyhne', () => {
    let found = 0
    for (const mapType of LANDS)
      for (const seed of [1, 2, 3]) {
        const s = real(mapType, seed, 4)
        const ev = startEvent(s, 'merchant')
        if (!ev) continue
        found++
        const edge = (at: { x: number; y: number }): number => Math.min(at.x, at.y, 95 - at.x, 95 - at.y)
        expect(ev.path!.map(edge).map((d) => d < 5), `${mapType} ${seed}`).toEqual([true, false, true])
        expect(dist(ev.path![0], ev.path![2])).toBeGreaterThan(84)
        for (const at of ev.path!) for (const h of halls(s)) expect(dist(h, at)).toBeGreaterThanOrEqual(14)
      }
    expect(found).toBeGreaterThanOrEqual(13) // z 15
  }, 30_000)

  it('na skutečných Ostrovech čekají poutníci u každého, kupec ani žoldák tam nejsou', () => {
    for (const seed of [1, 2, 3]) {
      const s = real('islands', seed, 4)
      expect(startEvent(s, 'pilgrims'), `mapa ${seed}`).not.toBeNull()
      expect(s.nature!.events).toHaveLength(4)
      expect(new Set(s.nature!.events.map((e) => halls(s).reduce((a, b) => (dist(a, e.at) < dist(b, e.at) ? a : b)).owner)).size).toBe(4)
      expect(startEvent(s, 'merchant')).toBeNull()
    }
  })

  it('chodí v dobré a smíšené přírodě, v drsné a jen na pohled ne', () => {
    const kinds: NatureKind[] = ['merchant', 'mercenary', 'pilgrims']
    const has = (mood: Mood, map: MapType): NatureKind[] => kinds.filter((k) => candidates('high', mood, map).includes(k))
    expect((['both', 'good', 'harsh', 'show'] as const).map((m) => has(m, 'arabia'))).toEqual([kinds, kinds, [], []])
    expect((['both', 'good', 'harsh', 'show'] as const).map((m) => has(m, 'islands'))).toEqual([['pilgrims'], ['pilgrims'], [], []])
  })
})

describe('kdo přišel pozdě ke kupci', () => {
  /** Osm vojáků hráče 0 kousek od kupce uprostřed cesty. */
  function band(): { s: GameState; man: Entity; men: Entity[] } {
    const s = game()
    const { man } = trade(s)
    run(s, 85)
    return { s, man, men: Array.from({ length: 8 }, (_, i) => spawn(s, 0, i < 4 ? 'soldier' : 'knight', man.x + 4 + (i % 4), man.y + 2 + (i >> 2))) }
  }
  const robbed = (s: GameState, man: Entity): void => {
    for (let i = 0; i < 20 * SIM_HZ && man.carry; i++) step(s, SIM_DT)
    expect(man.carry).toBe(0)
  }

  it('zbytek skupiny ho po okradení nehoní a fronta pokračuje', () => {
    for (const order of [visit, (men: Entity[], on: Entity): Command => ({ type: 'attack', ids: men.map((e) => e.id), targetId: on.id })]) {
      const { s, man, men } = band()
      applyCommand(s, order(men, man))
      applyCommand(s, { type: 'move', ids: [men[3].id], tx: 30, ty: 45, queue: true })
      robbed(s, man)
      step(s, SIM_DT)
      expect(men.filter((e) => e.task === 'visit')).toEqual([])
      const from = men.map(({ x, y }) => ({ x, y }))
      run(s, 15)
      men.forEach((e, i) => i !== 3 && expect(dist(e, from[i]), `voják ${i}`).toBeLessThan(2))
      expect(men[3].y).toBeGreaterThan(43)
    }
  })

  it('ani soupeř, kterého o něj připravili', () => {
    const { s, man, men } = band()
    const rival = spawn(s, 1, 'soldier', man.x + 12, man.y)
    for (const e of [...men, rival]) e.stance = 'passive' // ať se cestou nepoperou
    applyCommand(s, visit(men, man))
    applyCommand(s, visit(rival, man))
    robbed(s, man)
    step(s, SIM_DT)
    expect(rival).toMatchObject({ task: 'idle', path: [] })
  })

  it('kdo je cestou chudý, jde dál, zlato může přijít', () => {
    const s = game()
    const { merc } = camp(s)
    const man = spawn(s, 0, 'villager', 20, 30)
    applyCommand(s, visit(man, merc))
    s.players[0].gold = 0
    run(s, 1)
    expect(man.task).toBe('visit')
    s.players[0].gold = 80
    run(s, 8)
    expect(merc.owner).toBe(0)
  })
})

it('zbořený návštěvník ani hráč, který se vzdal, už nikoho nenajme', () => {
  for (const cmd of [(e: Entity): Command => ({ type: 'demolish', id: e.id }), (): Command => ({ type: 'resign', player: 0 })]) {
    const s = game({}, 60, 3)
    const { merc } = camp(s)
    const man = spawn(s, 0, 'villager', 29, 30)
    applyCommand(s, visit(man, merc))
    applyCommand(s, cmd(man))
    step(s, SIM_DT)
    expect(merc.owner).toBe(-1)
    expect(s.players[0].gold).toBe(200)
  }
})

it('zazděný kupec se po otevření zdi zase rozejde, i okradený', () => {
  for (const rob of [false, true]) {
    const s = game()
    const { man } = trade(s)
    run(s, 20)
    const [cx, cy] = [Math.round(man.x), Math.round(man.y)]
    const walls: Entity[] = []
    for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 2; x <= cx + 2; x++) if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) === 2) walls.push(spawn(s, 1, 'stoneWall', x, y))
    rerouteAround(s, walls)
    if (rob) applyCommand(s, visit(spawn(s, 0, 'soldier', cx, cy + 1), man))
    run(s, 40)
    expect(man.carry).toBe(rob ? 0 : 150)
    expect(dist(man, { x: cx, y: cy })).toBeLessThan(2)
    for (const w of walls) applyCommand(s, { type: 'demolish', id: w.id })
    run(s, 12)
    expect(entityById(s, man.id) ? dist(man, { x: cx, y: cy }) : 99, rob ? 'okradený' : 'na cestě').toBeGreaterThan(3)
  }
})

describe('událost, která někomu patří', () => {
  it('na Ostrovech zná místo poutníků jen jejich hráč, spojenec a kdo tam vidí', () => {
    const s = real('islands', 1, 4)
    s.diplomacy = 'free'
    befriend(s, 2, 3)
    startFog(s, 'hidden')
    const before = s.news.length
    startEvent(s, 'pilgrims')
    const all = s.nature!.events
    const hits = JSON.stringify(s.nature!.hits)
    const seen = (me: number): (number | undefined)[] => eventsFor(s, me).map((e) => all.find((o) => o.id === e.id)!.owner)
    expect(all.map((e) => e.owner)).toEqual([0, 1, 2, 3])
    expect([0, 1, 2, 3].map(seen)).toEqual([[0], [1], [2, 3], [2, 3]])
    expect(eventsFor(s, 0)[0]).toMatchObject({ at: all[0].at, radius: 2 })
    expect(eventsFor(s, 0)[0]).not.toHaveProperty('owner')
    // každému jedna zpráva, ta jeho
    const told = s.news.slice(before).filter((n) => n.kind === 'omen')
    expect(told.map((n) => [n.player, n.to, n.x, n.y])).toEqual(all.map((e) => [-1, [e.owner], e.at.x, e.at.y]))
    // žádná škoda a nic do střídání
    expect(all.every((e) => !e.targets.length)).toBe(true)
    expect(JSON.parse(hits)).toEqual(all.map(() => ({ count: 0, calmUntil: 0 })))
    // co dojde klientovi
    const view = emptyGame(120, 4)
    new SnapshotDecoder(0).apply(view, JSON.parse(JSON.stringify(new SnapshotEncoder(0).encode(s))) as SnapMsg)
    expect(view.seenEvents.map((e) => e.id)).toEqual([all[0].id])
    // kdo tam dohlédne, ten o ní ví taky
    spawn(s, 0, 'soldier', all[1].at.x + 4, all[1].at.y)
    run(s, 1)
    expect(seen(0)).toEqual([0, 1])
  })

  it('platí pro každý veřejný druh, bez majitele zná místo dál každý', () => {
    const s = game({}, 60, 3)
    startFog(s, 'hidden')
    for (const kind of ['herd', 'mercenary'] as const) {
      s.nature!.events = []
      startEvent(s, kind, undefined, { at: { x: 30, y: 30 }, radius: 1, owner: 1, path: [{ x: 30, y: 30 }] })
      expect([0, 1, 2].map((me) => eventsFor(s, me).length), kind).toEqual([0, 1, 0])
      s.nature!.events = []
      startEvent(s, kind, undefined, { at: { x: 30, y: 30 }, radius: 1, path: [{ x: 30, y: 30 }] })
      expect([0, 1, 2].map((me) => eventsFor(s, me)[0].at), kind).toEqual([0, 1, 2].map(() => ({ x: 30, y: 30 })))
    }
  })
})
