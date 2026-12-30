import { describe, expect, it } from 'vitest'
import { SIM_HZ } from '@shared/constants'
import { ALTAR, Gift } from '@shared/data/nature'
import { MatchSettings, defaultSettings } from '@shared/match'
import { blessing, diligence, godOf, wrathOf } from '@shared/sim/legends/altar'
import { Site, sitesFor } from '@shared/sim/legends/sites'
import { startNature } from '@shared/sim/nature'
import { roll } from '@shared/sim/rng'
import { startFog } from '@shared/sim/sight'
import { Entity, GameState, NewsKind, createState, spawn } from '@shared/sim/state'
import { Command, applyCommand } from '@shared/sim/step'
import { visitBlock } from '@shared/sim/visit'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { befriend, foggyGame, freeGame, putResource, run } from './helpers'

const settings = (over: Partial<MatchSettings> = {}): MatchSettings => defaultSettings({ legends: true, ...over })

function withAltar(s: GameState, over: Partial<MatchSettings> = {}): Site {
  startNature(s, settings(over), 1)
  const site: Site = { id: s.nextId++, kind: 'altar', x: 20, y: 20, radius: 1, readyAt: 0, tries: {} }
  s.nature!.sites = [site]
  for (const p of s.players) Object.assign(p, { food: 1000, wood: 1000, gold: 1000 })
  return site
}
const offer = (e: Entity | Entity[], site: { id: number }, gift?: Gift): Command => ({ type: 'visit', ids: [e].flat().map((o) => o.id), targetId: site.id, gift })
const beside = (s: GameState, owner = 0, kind: 'villager' | 'monk' = 'villager'): Entity => spawn(s, owner, kind, 22, 20)
const told = (s: GameState, kind: NewsKind) => s.news.filter((n) => n.kind === kind && n.legend === 'altar')
/** Ať bůh při příští oběti padne pod `chance`, nebo ne. */
function luck(s: GameState, angry: boolean, chance = 0.1): void {
  let rng = s.nature!.luck.rng
  while (roll({ rng }) < chance !== angry) rng++
  s.nature!.luck.rng = rng
}
/** Oběť hned u obětiště. */
function give(s: GameState, site: Site, gift: Gift, angry = false, owner = 0): Entity {
  luck(s, angry, wrathOf(s, owner) || 0.1)
  const e = beside(s, owner)
  run(s, 0.5) // rozhlédne se
  applyCommand(s, offer(e, site, gift))
  run(s, 0.05)
  return e
}
const waitOut = (s: GameState): void => run(s, ALTAR.every)

describe('bohové', () => {
  it('každá mapa má svého', () => {
    const at = { blackForest: 'perun', rivers: 'perun', goldRush: 'perun', arena: 'perun', coast: 'poseidon', islands: 'poseidon', arabia: 'zeus', yucatan: 'kukulkan' } as const
    for (const [map, god] of Object.entries(at)) expect(godOf(map as keyof typeof at), map).toBe(god)
  })
})

describe('požehnání', () => {
  it('200 jídla = práce × 1,15, 200 dřeva = budovy 1 % za 2 s, 100 zlata = 1 HP/s, vždy 90 s', () => {
    const paid = { food: 200, wood: 200, gold: 100 }
    for (const gift of ['food', 'wood', 'gold'] as const) {
      const s = freeGame(2)
      const site = withAltar(s)
      putResource(s.map, 30, 30, 'wood', 1e6)
      const [cutter, foe] = [spawn(s, 0, 'villager', 30, 31), spawn(s, 1, 'villager', 31, 30)]
      const [house, theirs] = [spawn(s, 0, 'house', 10, 30), spawn(s, 1, 'house', 14, 30)]
      const [knight, inside] = [spawn(s, 0, 'knight', 10, 20), spawn(s, 0, 'knight', 11, 20)]
      const [enemy, ram, ship] = [spawn(s, 1, 'knight', 25, 5), spawn(s, 0, 'batteringRam', 12, 10), spawn(s, 0, 'transportShip', 15, 10)]
      const hurt = [house, theirs, knight, inside, enemy, ram, ship]
      for (const e of hurt) e.hp = 5
      s.entities = s.entities.filter((e) => e !== inside)
      ram.garrison = [inside]
      give(s, site, gift)
      expect(s.players[0][gift]).toBe(1000 - paid[gift])
      expect(blessing(s, 0)).toBe(gift)
      expect(blessing(s, 1)).toBeNull()
      for (const e of [cutter, foe]) applyCommand(s, { type: 'gather', ids: [e.id], gx: 30, gy: 30 })
      run(s, 5)
      if (gift === 'food') expect(cutter.carry / foe.carry).toBeCloseTo(1.15, 5)
      else expect(cutter.carry).toBe(foe.carry)
      run(s, 84)
      expect(blessing(s, 0)).toBe(gift)
      run(s, 1)
      expect(blessing(s, 0)).toBeNull()
      run(s, 20)
      expect(house.hp).toBeCloseTo(gift === 'wood' ? 5 + 0.45 * house.maxHp : 5)
      for (const e of [knight, inside]) expect(e.hp, gift).toBe(gift === 'gold' ? 95 : 5)
      for (const e of [theirs, enemy, ram, ship]) expect(e.hp, e.kind).toBe(5)
    }
  })

  it('léčí jen do plného zdraví a hořící budova počká, až oheň zhasne', () => {
    const s = freeGame(2)
    const site = withAltar(s)
    const [house, burning] = [spawn(s, 0, 'house', 10, 30), spawn(s, 0, 'house', 14, 30)]
    house.hp = house.maxHp - 1
    burning.hp = 50
    burning.burnUntil = s.tick + 20 * SIM_HZ // jen hoří, nic nebere: v nature.burning není
    give(s, site, 'wood')
    run(s, 19)
    expect(house.hp).toBe(house.maxHp)
    expect(burning.hp).toBe(50)
    run(s, 10)
    expect(burning.hp).toBeGreaterThan(50)
  })

  it('staveniště se samo neopravuje', () => {
    const s = freeGame(2)
    const site = withAltar(s)
    const b = spawn(s, 0, 'barracks', 10, 30)
    Object.assign(b, { buildLeft: 20, hp: 30 })
    give(s, site, 'wood')
    run(s, 60)
    expect(b).toMatchObject({ buildLeft: 20, hp: 30 })
  })

  it('rychleji se i staví, chodí se stejně a rybářské lodi se to netýká', () => {
    const left = (gift: Gift): number => {
      const s = freeGame(2)
      const site = withAltar(s)
      const b = spawn(s, 0, 'barracks', 10, 30)
      Object.assign(b, { buildLeft: 40, hp: 1 })
      const man = spawn(s, 0, 'villager', 12, 30)
      give(s, site, gift)
      applyCommand(s, { type: 'assist', ids: [man.id], buildingId: b.id })
      run(s, 20)
      return 40 - b.buildLeft
    }
    expect(left('food') / left('gold')).toBeCloseTo(1.15, 2)
    const s = freeGame(2)
    give(s, withAltar(s), 'food')
    expect((['villager', 'fishingShip', 'monk'] as const).map((k) => diligence(s, spawn(s, 0, k, 5, 25)))).toEqual([1.15, 1, 1])
  })

  it('patří jen tomu, kdo platil, spojenec z něj nic nemá', () => {
    const s = freeGame(3)
    const site = withAltar(s)
    befriend(s, 0, 1)
    give(s, site, 'food')
    expect([0, 1, 2].map((p) => blessing(s, p))).toEqual(['food', null, null])
  })

  it('bez přírody nikdo požehnání ani hněv nemá', () => {
    const s = freeGame(2)
    expect([blessing(s, 0), wrathOf(s, 0)]).toEqual([null, 0])
  })
})

describe('placení', () => {
  it('platí se, až když nosič dojde, a bez surovin nic', () => {
    const s = freeGame(2)
    const site = withAltar(s)
    luck(s, false)
    const man = spawn(s, 0, 'villager', 30, 20)
    applyCommand(s, offer(man, site, 'gold'))
    run(s, 1)
    expect(man.task).toBe('visit')
    expect(s.players[0].gold).toBe(1000)
    s.players[0].gold = 99
    run(s, 8)
    expect(man.task).toBe('idle')
    expect(s.players[0].gold).toBe(99)
    expect([blessing(s, 0), site.readyAt, site.tries]).toEqual([null, 0, {}])
    expect(told(s, 'harmless')).toMatchObject([{ player: 0, goods: 'gold', to: [0] }])
    expect(visitBlock(s, 0, site.id, 'gold', man)).toBe('poor')
    s.players[0].gold = 100
    applyCommand(s, offer(man, site, 'gold'))
    run(s, 0.1)
    expect(s.players[0].gold).toBe(0)
  })

  it('jde jen vesničan nebo mnich a ne s prázdnou', () => {
    const s = freeGame(2)
    const site = withAltar(s)
    for (const [kind, block] of [['villager', null], ['monk', null], ['soldier', 'wrongUnit'], ['knight', 'wrongUnit'], ['batteringRam', 'wrongUnit'], ['sheep', 'wrongUnit'], ['fishingShip', 'wrongUnit']] as const)
      expect(visitBlock(s, 0, site.id, 'food', spawn(s, 0, kind, 25, 25)), kind).toBe(block)
    expect(visitBlock(s, 0, site.id)).toBe('empty')
  })

  it('ze skupiny oběť přinese jen jeden', () => {
    const s = freeGame(2)
    const site = withAltar(s)
    luck(s, false)
    const men = [beside(s), beside(s), beside(s)]
    applyCommand(s, offer(men, site, 'food'))
    run(s, 1)
    expect(s.players[0].food).toBe(800)
    expect(told(s, 'prize')).toHaveLength(1)
  })

  it('oběť ve frontě, na kterou nemá, nebo ji bůh teď nechce, se neztratí potichu', () => {
    const s = freeGame(2)
    const site = withAltar(s)
    const man = spawn(s, 0, 'villager', 30, 20)
    const queue = (gift: Gift): void => {
      applyCommand(s, { type: 'move', ids: [man.id], tx: Math.round(man.x) + 1, ty: 20 })
      applyCommand(s, { ...offer(man, site, gift), queue: true } as Command)
      expect(man.plan).toHaveLength(1)
    }
    queue('gold')
    s.players[0].gold = 0
    run(s, 2)
    expect(man).toMatchObject({ task: 'idle', plan: [] })
    expect(told(s, 'harmless')).toMatchObject([{ player: 0, goods: 'gold', to: [0] }])
    s.news.length = 0
    queue('food')
    site.readyAt = s.tick + 60 * SIM_HZ
    run(s, 2)
    const [news, ...more] = told(s, 'harmless')
    expect([news.to, more]).toEqual([[0], []])
    expect(news.amount).toBeGreaterThan(55)
    expect(s.players[0].food).toBe(1000)
  })

  it('další oběť od kohokoli za 2 minuty', () => {
    const s = freeGame(2)
    const site = withAltar(s)
    const late = spawn(s, 1, 'villager', 27, 20)
    applyCommand(s, offer(late, site, 'wood'))
    const man = give(s, site, 'food')
    run(s, 6)
    // kdo byl na cestě, dojde, nezaplatí a dozví se, za jak dlouho to půjde
    expect(late.task).toBe('idle')
    expect(s.players[1].wood).toBe(1000)
    const [news] = told(s, 'harmless').filter((n) => n.player === 1)
    expect(news.to).toEqual([1])
    expect(news.amount).toBeGreaterThan(ALTAR.every - 7)
    expect(news.amount).toBeLessThan(ALTAR.every)
    for (const [e, p] of [[man, 0], [late, 1]] as const) {
      expect(visitBlock(s, p, site.id, 'wood', e)).toBe('waiting')
      applyCommand(s, offer(e, site, 'wood'))
      expect(e.task).toBe('idle')
    }
    s.tick = site.readyAt - 1
    expect(visitBlock(s, 1, site.id, 'wood', late)).toBe('waiting')
    s.tick++
    expect(visitBlock(s, 1, site.id, 'wood', late)).toBeNull()
    luck(s, false)
    applyCommand(s, offer(late, site, 'wood'))
    run(s, 0.1)
    expect(blessing(s, 1)).toBe('wood')
    expect(blessing(s, 0)).toBeNull()
  })
})

describe('hněv', () => {
  it('šance hněvu 10, 30, 50 %, každému zvlášť, v good vždy 0', () => {
    const s = freeGame(2)
    const site = withAltar(s)
    for (const chance of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      expect(wrathOf(s, 0)).toBe(chance)
      expect(wrathOf(s, 1)).toBe(0.1)
      give(s, site, 'gold')
      waitOut(s)
    }
    expect(wrathOf(s, 0)).toBe(1) // šestá už ho urazí jistě
    expect(s.nature!.wrath).toBeNull()
    const kind = freeGame(2)
    const his = withAltar(kind, { mood: 'good' })
    for (let i = 0; i < 3; i++) {
      expect(wrathOf(kind, 0)).toBe(0)
      const { rng } = kind.nature!.luck
      const man = beside(kind)
      applyCommand(kind, offer(man, his, 'gold'))
      run(kind, 0.05)
      expect(kind.nature!.luck.rng).toBe(rng) // nelosuje se
      waitOut(kind)
    }
    expect(kind.nature!.wrath).toBeNull()
  })

  it('uražený bůh oběť přijme a požehná, obr přijde nejdřív v 8. minutě', () => {
    const s = freeGame(3)
    const site = withAltar(s)
    befriend(s, 0, 2)
    give(s, site, 'food', true)
    expect(blessing(s, 0)).toBe('food')
    expect(s.nature!.wrath).toEqual({ player: 0, at: 8 * 60 * SIM_HZ })
    expect(told(s, 'omen')).toMatchObject([{ player: 0, to: [0, 2] }]) // soupeř ví jen, že někdo obětoval
    const late = freeGame(2)
    const his = withAltar(late)
    late.tick = 9 * 60 * SIM_HZ
    give(late, his, 'food', true)
    expect(late.nature!.wrath).toEqual({ player: 0, at: late.tick })
  })

  it('po obrovi už hněv 0', () => {
    const s = freeGame(2)
    const site = withAltar(s)
    s.nature!.wrath = { player: null, at: 100 } // přišel sám, nikdo ho neurazil
    expect([wrathOf(s, 0), wrathOf(s, 1)]).toEqual([0, 0])
    const { rng } = s.nature!.luck
    applyCommand(s, offer(beside(s), site, 'food'))
    run(s, 0.05)
    expect(blessing(s, 0)).toBe('food') // obětiště žehná dál
    expect(s.nature!).toMatchObject({ wrath: { player: null, at: 100 }, luck: { rng } })
  })

  it('v harsh oběť nepřijme', () => {
    const s = freeGame(2)
    const site = withAltar(s, { mood: 'harsh' })
    const man = beside(s)
    for (const gift of ['food', 'wood', 'gold'] as const) expect(visitBlock(s, 0, site.id, gift, man)).toBe('closed')
    applyCommand(s, offer(man, site, 'food'))
    run(s, 1)
    expect(man.task).toBe('idle')
    expect([s.players[0].food, blessing(s, 0), wrathOf(s, 0)]).toEqual([1000, null, 0])
  })
})

describe('kdo se co dozví', () => {
  const view = (s: GameState, me: number): GameState => {
    const blank = createState({ size: s.map.size, biome: 'temperate', tiles: s.map.tiles.map((t) => ({ ...t })), starts: [] })
    new SnapshotDecoder(me).apply(blank, new SnapshotEncoder(me).encode(s))
    return blank
  }

  it('místo řekne, komu se žehná, jen tomu, komu se žehná', () => {
    const s = foggyGame('revealed')
    const site = withAltar(s)
    give(s, site, 'gold')
    const until = s.nature!.sites[0].blest!.until
    const common = { id: site.id, kind: 'altar', x: 20, y: 20, radius: 1, readyAt: site.readyAt, bless: until }
    expect(sitesFor(s, 0)).toEqual([{ ...common, wrath: 0.3, gift: 'gold' }])
    expect(sitesFor(s, 1)).toEqual([{ ...common, wrath: 0.1 }])
    expect(JSON.stringify(view(s, 1).seenSites)).not.toContain('gold')
    // klient spočítá totéž co server
    for (const me of [0, 1]) expect([blessing(view(s, me), me), wrathOf(view(s, me), me)]).toEqual([blessing(s, me), wrathOf(s, me)])
    run(s, ALTAR.lasts)
    expect(sitesFor(s, 0)[0]).not.toHaveProperty('gift')
    expect(sitesFor(s, 1)[0]).not.toHaveProperty('bless')
  })

  it('o svém požehnání ví, i když obětiště zmizí v mlze', () => {
    const s = foggyGame('hidden')
    const site = withAltar(s)
    const man = give(s, site, 'food')
    Object.assign(man, { x: 3, y: 30 })
    run(s, 2)
    expect(blessing(view(s, 0), 0)).toBe('food')
    expect(view(s, 1).seenSites).toEqual([])
  })

  it('cizí oběť ohlásí jen tomu, kdo na obětiště vidí, a beze jména', () => {
    const s = foggyGame('explored')
    const site = withAltar(s)
    give(s, site, 'food')
    expect(told(s, 'prize')).toMatchObject([{ player: 0, goods: 'food', to: [0] }])
    expect(told(s, 'harmless')).toEqual([])
    waitOut(s)
    spawn(s, 1, 'soldier', 23, 23)
    run(s, 0.5)
    s.news.length = 0
    give(s, site, 'food')
    expect(told(s, 'harmless')).toMatchObject([{ player: -1, to: [1] }])
    expect(told(s, 'harmless')[0]).not.toHaveProperty('goods')
  })

  it('v harsh klient ví, proč to nejde', () => {
    const s = freeGame(2)
    const site = withAltar(s, { mood: 'harsh' })
    startFog(s, 'revealed')
    expect(sitesFor(s, 0)[0]).toMatchObject({ closed: true, wrath: 0 })
    expect(visitBlock(view(s, 0), 0, site.id, 'food')).toBe('closed')
  })
})
