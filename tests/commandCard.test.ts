import { describe, expect, it } from 'vitest'
import { ALTAR } from '@shared/data/nature'
import { TechId } from '@shared/data/techs'
import type { SeenSite } from '@shared/sim/legends/sites'
import { gainTech } from '@shared/sim/research'
import { Entity, GameState, addPlayer, createEntity, spawn } from '@shared/sim/state'
import { CardItem, altarCard, commandCard, pickTrainer, trainPlan } from '../client/src/input/commandCard'
import { emptyGame } from './helpers'

const ids = (card: (CardItem | null)[]) => card.map((c) => c?.id ?? null)

/** Bohatý hráč národa ve věku, kam ho dovedly dané technologie. */
function rich(civ: string, ...techs: TechId[]): GameState {
  const s = emptyGame()
  s.players = []
  addPlayer(s, civ)
  Object.assign(s.players[0], { wood: 9999, food: 9999, gold: 9999, stone: 9999 })
  for (const t of techs) gainTech(s, s.players[0], t)
  return s
}
const card = (s: GameState, e: Entity, page = 0) => commandCard(s, 0, [e], page)
const item = (c: (CardItem | null)[], id: string) => c.find((i) => i?.id === id)

describe('panel obětiště', () => {
  const seen = (over: Partial<SeenSite> = {}): SeenSite => ({ id: 77, kind: 'altar', x: 10, y: 10, radius: 1, readyAt: 0, wrath: 0.1, ...over })
  const show = (over: Partial<SeenSite> = {}, mood: 'both' | 'good' | 'harsh' = 'both', more: (s: GameState) => void = () => undefined): (CardItem | null)[] => {
    const s = rich('franks')
    spawn(s, 0, 'villager', 5, 5)
    s.seenSites = [seen(over)]
    more(s)
    return altarCard(s, 0, s.seenSites[0], undefined, mood)
  }

  it('vybrané obětiště má tři tlačítka s cenou, účinkem a šancí hněvu', () => {
    const c = show({ wrath: 0.3 })
    expect(c).toHaveLength(15)
    expect(ids(c).slice(0, 4)).toEqual(['offer:food', 'offer:wood', 'offer:gold', null])
    expect(c.slice(0, 3).map((i) => i!.cost)).toEqual([{ food: 200 }, { wood: 200 }, { gold: 100 }])
    expect(c[0]!.hint).toContain('o 15\u00a0% rychleji')
    expect(c[1]!.hint).toContain('1\u00a0% zdraví za 2 s')
    expect(c[2]!.hint).toContain('1 HP za sekundu')
    for (const i of c.slice(0, 3)) {
      expect(i!.hint).toContain(`${ALTAR.lasts} s`)
      expect(i).toMatchObject({ badge: 'hněv 30 %', blocked: null })
      expect(i!.facts.join()).toContain('30\u00a0%')
      expect(i!.action).toMatchObject({ type: 'offer', site: 77 })
    }
  })

  it('že šance ještě poroste, řekne, jen když je kam', () => {
    expect(show({ wrath: 0.9 })[0]!.facts.join()).toContain('S každou tvou obětí')
    expect(show({ wrath: 1 })[0]!.facts).toEqual(['Šance, že se bůh rozhněvá a pošle obra: 100\u00a0%.'])
  })

  it('bez hněvu řekne proč: bůh je laskavý, nebo se už jednou rozzlobil', () => {
    expect(show({ wrath: 0 }, 'good')[0]).toMatchObject({ badge: '', facts: ['Bůh je tu laskavý, nikdy se nerozhněvá.'] })
    expect(show({ wrath: 0 })[0]).toMatchObject({ badge: '', facts: ['Bůh se už nerozhněvá.'] })
  })

  it('když to nejde, je u tlačítka důvod', () => {
    const why = (c: (CardItem | null)[]) => c.slice(0, 3).map((i) => i!.blocked)
    expect(why(show({ wrath: 0, closed: true }, 'harsh'))).toEqual(Array(3).fill('Když jsou události jen škodlivé, bůh žádné oběti nepřijímá'))
    expect(show({ wrath: 0, closed: true }, 'harsh')[0]!.facts).toEqual([])
    expect(why(show({ readyAt: 1000 }))).toEqual(Array(3).fill('Další oběť bůh přijme za 0:50'))
    expect(why(show({}, 'both', (s) => Object.assign(s.players[0], { food: 150 })))).toEqual(['Chybí 50 jídla', null, null])
    expect(why(show({}, 'both', (s) => (s.entities = [])))).toEqual(Array(3).fill('Nemáš vesničana ani mnicha, který by oběť donesl'))
  })
})

describe('panel příkazů', () => {
  it('bez výběru je prázdný, pořád má 15 polí', () => {
    const card = commandCard(emptyGame(), 0, [], 0)
    expect(card).toHaveLength(15)
    expect(card.every((c) => c === null)).toBe(true)
  })

  it('vesničan staví, zastaví se a jde rozpustit', () => {
    const s = emptyGame()
    const card = commandCard(s, 0, [spawn(s, 0, 'villager', 2, 2)], 0)
    expect(ids(card).slice(0, 2)).toEqual(['build:house', 'build:lumberCamp'])
    expect(card[0]).toMatchObject({ icon: 'house', cost: { wood: 30 }, blocked: null, action: { type: 'build', kind: 'house' } })
    expect(ids(card)).toContain('stop')
    expect(ids(card)).not.toContain('attackMove')
    expect(card[14]?.id).toBe('demolish')
  })

  it('voják umí útok za pochodu a nestaví', () => {
    const s = emptyGame()
    const card = commandCard(s, 0, [spawn(s, 0, 'soldier', 2, 2)], 0)
    expect(ids(card)).toContain('attackMove')
    expect(card[13]).toMatchObject({ id: 'patrol', action: { type: 'patrol' } })
    expect(ids(card).some((i) => i?.startsWith('build'))).toBe(false)
  })

  it('budova nabízí jen to, co cvičí, a říká, proč to nejde', () => {
    const s = emptyGame()
    s.players[0].food = 10
    const tc = spawn(s, 0, 'townCenter', 8, 8)
    const [first, second] = commandCard(s, 0, [tc], 0)
    expect(first).toMatchObject({ id: 'train:villager', blocked: 'Chybí 40 jídla', lack: ['food'], action: { type: 'train', unit: 'villager' } })
    expect(second).toBe(null)
  })

  it('příkazy mají svá místa, ať je vybraný kdokoli', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 2, 2)
    const m = spawn(s, 0, 'soldier', 3, 2)
    expect(ids(commandCard(s, 0, [v], 0)).indexOf('stop')).toBe(ids(commandCard(s, 0, [m], 0)).indexOf('stop'))
  })

  it('výcvik dostane hotová vybraná budova s nejkratší frontou', () => {
    const s = emptyGame()
    const a = spawn(s, 0, 'barracks', 3, 3)
    const b = spawn(s, 0, 'barracks', 8, 3)
    const c = spawn(s, 0, 'barracks', 13, 3, 10)
    a.queue.push({ kind: 'soldier', left: 1, total: 8 })
    expect(pickTrainer([a, b, c], 'soldier')).toBe(b)
    expect(pickTrainer([c], 'soldier')).toBe(c)
    expect(pickTrainer([a], 'villager')).toBe(null)
  })

  it('pět kusů najednou se rozdělí, aby fronty byly vyrovnané', () => {
    const s = emptyGame()
    const a = spawn(s, 0, 'barracks', 3, 3)
    const b = spawn(s, 0, 'barracks', 8, 3)
    a.queue.push({ kind: 'soldier', left: 1, total: 8 })
    const plan = trainPlan([a, b], 'soldier', 5)
    expect(plan.filter((id) => id === a.id)).toHaveLength(2)
    expect(plan.filter((id) => id === b.id)).toHaveLength(3)
    expect(trainPlan([a], 'villager', 5)).toEqual([])
  })
})

describe('zámek brány', () => {
  it('hotová brána nabídne jedno tlačítko podle toho, jestli je zamčená, rozestavěná žádné', () => {
    const s = emptyGame()
    for (const kind of ['gate', 'palisadeGate'] as const) {
      const gate = spawn(s, 0, kind, 5, 5)
      expect(card(s, gate)[10]).toMatchObject({ id: 'lock', label: 'Zamknout bránu', blocked: null })
      gate.locked = true
      expect(card(s, gate)[10]).toMatchObject({ id: 'unlock', label: 'Odemknout bránu', blocked: null })
      expect(ids(card(s, gate)).filter(Boolean)).toEqual(['unlock', 'demolish'])
    }
    expect(ids(card(s, spawn(s, 0, 'gate', 5, 9, 20))).filter(Boolean)).toEqual(['demolish'])
    expect(ids(card(s, spawn(s, 0, 'stoneWall', 5, 12))).filter(Boolean)).toEqual(['demolish'])
  })

  it('víc bran najednou se odemkne, jen když jsou zamčené všechny', () => {
    const s = emptyGame()
    const gates = [spawn(s, 0, 'gate', 5, 5), spawn(s, 0, 'palisadeGate', 5, 9), spawn(s, 0, 'gate', 5, 13)]
    const offered = (): string | null => ids(commandCard(s, 0, gates, 0))[10]
    gates[0].locked = true
    expect(offered()).toBe('lock')
    for (const g of gates) g.locked = true
    expect(offered()).toBe('unlock')
  })
})

describe('nabídka podle národa a věku', () => {
  it('stavby jsou ve třech nabídkách a tlačítko říká, která přijde', () => {
    const s = rich('franks')
    const v = spawn(s, 0, 'villager', 2, 2)
    expect(card(s, v)[13]).toMatchObject({ id: 'page', label: 'Vojenské stavby', action: { page: 1 } })
    expect(ids(card(s, v, 1)).slice(0, 3)).toEqual(['build:barracks', 'build:archeryRange', 'build:stable'])
    expect(ids(card(s, v, 2)).slice(0, 4)).toEqual(['build:palisadeWall', 'build:palisadeGate', 'build:stoneWall', 'build:gate'])
    expect(card(s, v, 2)[13]).toMatchObject({ label: 'Hospodářské stavby', action: { page: 0 } })
  })

  it('co národ nemá, chybí a ostatní zůstane na svém místě', () => {
    const maya = rich('mayans')
    const c = card(maya, spawn(maya, 0, 'villager', 2, 2), 1)
    expect(ids(c).slice(0, 4)).toEqual(['build:barracks', 'build:archeryRange', null, 'build:blacksmith'])
    expect(ids(card(rich('franks'), spawn(rich('franks'), 0, 'villager', 2, 2), 0))).not.toContain('build:orloj')
  })

  it('co teď jen nejde, je vidět i s důvodem', () => {
    const s = rich('franks')
    const c = card(s, spawn(s, 0, 'villager', 2, 2), 1)
    expect(item(c, 'build:castle')).toMatchObject({ blocked: 'Potřebuješ hradní věk', lack: [] })
    expect(item(c, 'build:barracks')?.blocked).toBe(null)
  })

  it('div nabízí jen zápas, ve kterém se jím dá vyhrát', () => {
    const s = rich('franks')
    const v = spawn(s, 0, 'villager', 2, 2)
    expect(ids(card(s, v, 1))).not.toContain('build:wonder')
    s.wonders = true
    expect(ids(card(s, v, 1))).toContain('build:wonder')
  })

  it('Town Center nabídne postup do věku a řekne, co k němu chybí', () => {
    const s = rich('franks')
    const tc = spawn(s, 0, 'townCenter', 8, 8)
    const age = item(card(s, tc), 'research:feudalAge')!
    expect(age).toMatchObject({ label: 'Postup do feudálního věku', cost: { food: 500 }, blocked: 'Do dalšího věku chybí budovy: 2' })
    expect(age.facts[0]).toContain('Mlýn')
    spawn(s, 0, 'mill', 3, 3)
    spawn(s, 0, 'barracks', 3, 8)
    expect(item(card(s, tc), 'research:feudalAge')?.blocked).toBe(null)
  })

  it('po výzkumu je na stejném poli další stupeň a cvičí se lepší jednotka', () => {
    const s = rich('franks', 'feudalAge')
    const b = spawn(s, 0, 'barracks', 8, 8)
    expect(card(s, b)[5]).toMatchObject({ id: 'research:up:manAtArms', label: 'Vylepšit: Zbrojnoš', action: { type: 'research', buildingId: b.id, tech: 'up:manAtArms' } })
    gainTech(s, s.players[0], 'up:manAtArms')
    expect(card(s, b)[0]).toMatchObject({ id: 'train:manAtArms' })
    expect(card(s, b)[5]).toMatchObject({ id: 'research:up:longSwordsman', blocked: 'Potřebuješ hradní věk' })
    expect(pickTrainer([b], 'manAtArms')).toBe(b)
  })

  it('co se zkoumá, je šedé', () => {
    const s = rich('franks', 'feudalAge')
    const b = spawn(s, 0, 'blacksmith', 8, 8)
    b.queue.push({ kind: 'forging', left: 5, total: 10 })
    expect(item(card(s, b), 'research:forging')?.blocked).toBe('Už se zkoumá')
  })

  it('cena, čas a čísla jsou skutečné hodnoty hráče', () => {
    const s = rich('mayans', 'feudalAge', 'fletching')
    const a = item(card(s, spawn(s, 0, 'archeryRange', 8, 8)), 'train:archer')!
    expect(a.cost).toEqual({ wood: 23, gold: 41 })
    expect(a.time).toBeGreaterThan(5)
    expect(a.facts[0]).toContain('útok 5')
    expect(a.facts[1]).toContain('kopiníkům +3')
  })

  it('výzkum dostane hotová budova s kratší frontou', () => {
    const s = rich('franks', 'feudalAge')
    const a = spawn(s, 0, 'barracks', 4, 4)
    const b = spawn(s, 0, 'barracks', 10, 4)
    a.queue.push({ kind: 'soldier', left: 1, total: 5 })
    expect(item(commandCard(s, 0, [a, b], 0), 'research:up:manAtArms')?.action).toMatchObject({ buildingId: b.id })
  })

  it('smíšený výběr budov ukáže nabídku první z nich', () => {
    const s = rich('franks')
    const c = commandCard(s, 0, [spawn(s, 0, 'barracks', 4, 4), spawn(s, 0, 'townCenter', 12, 12)], 0)
    expect(ids(c)).toContain('train:soldier')
    expect(ids(c)).not.toContain('train:villager')
  })
})

describe('tržiště, posádka a zvláštní jednotky', () => {
  it('tržiště nakupuje a prodává za dnešní ceny', () => {
    const s = rich('franks', 'feudalAge')
    s.players[0].food = 40
    const c = card(s, spawn(s, 0, 'market', 8, 8))
    expect(c[0]).toMatchObject({ id: 'buy:wood', label: 'Koupit 100 dřeva', cost: { gold: 130 }, badge: 'koupit 130', blocked: null })
    expect(c[7]).toMatchObject({ id: 'sell:stone', badge: 'prodat 91', cost: { stone: 100 } })
    expect(c[6]).toMatchObject({ id: 'sell:food', blocked: 'Chybí 60 jídla' })
  })

  it('schovat se umí lidé, stroj ne, a kdo má někoho uvnitř, může ho vypustit', () => {
    const s = rich('brnane')
    expect(card(s, spawn(s, 0, 'soldier', 2, 2))[12]?.id).toBe('garrison')
    const ram = spawn(s, 0, 'batteringRam', 4, 4)
    expect(card(s, ram)[12]).toBe(null)
    ram.garrison.push(createEntity(99, 0, 'soldier', 4, 4))
    expect(card(s, ram)[12]?.id).toBe('ungarrison')
    const tc = spawn(s, 0, 'townCenter', 10, 10)
    expect(card(s, tc)[12]).toBe(null)
    tc.garrison.push(createEntity(98, 0, 'villager', 4, 4))
    expect(card(s, tc)[12]?.id).toBe('ungarrison')
  })

  it('mnich nemá útok za pochodu', () => {
    const s = rich('franks')
    expect(ids(card(s, spawn(s, 0, 'monk', 2, 2)))).not.toContain('attackMove')
  })
})

describe('postoje v panelu', () => {
  const held = (c: (CardItem | null)[]) => c.slice(0, 4).map((i) => i?.held ?? null)

  it('voják má v horní řadě čtyři postoje a doprovod, platný je vyznačený', () => {
    const s = emptyGame()
    const m = spawn(s, 0, 'soldier', 2, 2)
    m.stance = 'stand'
    const c = card(s, m)
    expect(ids(c).slice(0, 5)).toEqual(['stance:aggressive', 'stance:defensive', 'stance:stand', 'stance:passive', 'guard'])
    expect(held(c)).toEqual([null, null, 'all', null])
    expect(c[2]?.action).toEqual({ type: 'stance', stance: 'stand' })
  })

  it('různé postoje ve výběru se vyznačí jen zčásti a mnich se nepočítá', () => {
    const s = emptyGame()
    const all = [spawn(s, 0, 'soldier', 2, 2), spawn(s, 0, 'archer', 3, 2), spawn(s, 0, 'archer', 4, 2), spawn(s, 0, 'monk', 5, 2)]
    all[1].stance = 'defensive'
    const c = commandCard(s, 0, all, 0)
    expect(held(c)).toEqual(['some', 'some', null, null])
    expect(c[0]?.facts).toEqual(['Teď ho má 2 z 3 vybraných.'])
  })

  it('v prostřední řadě jsou formace a u stroje útok na zem, platná formace se dalším klikem zruší', () => {
    const s = emptyGame()
    const [m, g, ship] = [spawn(s, 0, 'soldier', 2, 2), spawn(s, 0, 'mangonel', 4, 2), spawn(s, 0, 'galley', 6, 2)]
    expect(ids(card(s, m)).slice(5, 10)).toEqual(['formation:line', 'formation:box', 'formation:staggered', 'formation:flank', null])
    expect(ids(card(s, g))[9]).toBe('attackGround')
    expect(ids(card(s, ship)).slice(5, 10)).toEqual([null, null, null, null, null])
    expect(card(s, m)[6]?.action).toEqual({ type: 'formation', formation: 'box' })
    m.formation = 'box'
    expect(card(s, m)[6]).toMatchObject({ held: 'all', action: { type: 'formation', formation: 'none' } })
    g.formation = 'box'
    g.loose = true
    expect(commandCard(s, 0, [m, g], 0)[6]).toMatchObject({ held: 'all', action: { type: 'formation', formation: 'box' } })
    expect(card(s, g)[6]?.action).toEqual({ type: 'formation', formation: 'none' })
    g.formation = 'none'
    expect(commandCard(s, 0, [m, g], 0)[6]).toMatchObject({ held: 'some', action: { type: 'formation', formation: 'box' } })
  })

  it('mnich, vesničan a transport postoje nemají, loď a stroj ano', () => {
    const s = emptyGame()
    const has = (['monk', 'villager', 'transportShip', 'galley', 'mangonel'] as const).map((k, i) => ids(card(s, spawn(s, 0, k, 2 + i, 5))).includes('stance:stand'))
    expect(has).toEqual([false, false, false, true, true])
    expect(ids(commandCard(s, 0, [spawn(s, 0, 'villager', 9, 9), spawn(s, 0, 'soldier', 10, 9)], 0))[0]).toBe('build:house')
  })
})
