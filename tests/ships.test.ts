import { describe, expect, it } from 'vitest'
import { Entity, GameState, UnitKind, addPlayer, createState, isUnit, popUsed, spawn } from '@shared/sim/state'
import { offeredTechs, offeredUnits, trainBlock } from '@shared/sim/availability'
import { applyCommand } from '@shared/sim/step'
import { currentKind, hasTech, hasUnit, unitDef } from '@shared/sim/stats'
import { gainTech } from '@shared/sim/research'
import { afloat } from '@shared/sim/water'
import { tileAt } from '@shared/types'
import { emptyGame, flood, run } from './helpers'

/** Dva břehy: souš do sloupce 9 a od sloupce 25, mezi nimi moře. */
function strait(one = '', two = ''): GameState {
  const s = createState(emptyGame(36).map)
  flood(s.map, 10, 0, 24, 35)
  for (const civ of [one, two]) Object.assign(addPlayer(s, civ), { wood: 9999, food: 9999, gold: 9999, stone: 9999, age: 'imperial' })
  spawn(s, 0, 'townCenter', 2, 2)
  spawn(s, 1, 'townCenter', 33, 33)
  return s
}
const put = (s: GameState, owner: number, kind: UnitKind, x: number, y: number): Entity => spawn(s, owner, kind, x, y)
const dry = (s: GameState): void => {
  for (const e of s.entities) if (isUnit(e.kind)) expect([e.kind, tileAt(s.map, Math.round(e.x), Math.round(e.y))!.terrain === 'water']).toEqual([e.kind, afloat(e.kind)])
}

describe('transportní loď', () => {
  it('nabere pěší, jízdu i stroje ze břehu a vyloží je na druhém', () => {
    const s = strait()
    const ship = put(s, 0, 'transportShip', 12, 15)
    const army = (['soldier', 'knight', 'mangonel', 'villager', 'monk'] as UnitKind[]).map((k, i) => put(s, 0, k, 5, 12 + i))
    applyCommand(s, { type: 'garrison', ids: army.map((e) => e.id), targetId: ship.id })
    run(s, 10)
    expect(ship.garrison).toHaveLength(5)
    expect(popUsed(s, 0)).toBe(6)
    applyCommand(s, { type: 'unload', ids: [ship.id], tx: 29, ty: 18 })
    run(s, 12)
    dry(s)
    expect(ship.garrison).toHaveLength(0)
    for (const e of army) expect(s.entities.find((o) => o.id === e.id)!.x).toBeGreaterThan(24.5)
    run(s, 8)
    for (const e of army) expect(Math.hypot(e.x - 29, e.y - 18), e.kind).toBeLessThan(3)
  })

  it('stojí-li daleko, přijede si pro jednotky ke břehu', () => {
    const s = strait()
    const ship = put(s, 0, 'transportShip', 20, 5)
    const men = [0, 1, 2].map((i) => put(s, 0, 'soldier', 6, 25 + i))
    applyCommand(s, { type: 'garrison', ids: men.map((e) => e.id), targetId: ship.id })
    run(s, 15)
    expect(ship.garrison).toHaveLength(3)
    dry(s)
  })

  it('uveze dvacet, na moři nikoho nevypustí a u břehu ano', () => {
    const s = strait()
    const ship = put(s, 0, 'transportShip', 11, 15)
    const men = Array.from({ length: 23 }, (_, i) => put(s, 0, 'soldier', 4 + (i % 5), 10 + Math.floor(i / 5)))
    applyCommand(s, { type: 'garrison', ids: men.map((e) => e.id), targetId: ship.id })
    run(s, 12)
    expect(ship.garrison).toHaveLength(20)
    applyCommand(s, { type: 'move', ids: [ship.id], tx: 17, ty: 15 })
    run(s, 5)
    applyCommand(s, { type: 'ungarrison', id: ship.id })
    expect(ship.garrison).toHaveLength(20)
    applyCommand(s, { type: 'move', ids: [ship.id], tx: 10, ty: 15 })
    run(s, 5)
    applyCommand(s, { type: 'ungarrison', id: ship.id })
    expect(ship.garrison).toHaveLength(0)
    dry(s)
  })

  it('potopená loď vezme náklad s sebou', () => {
    const s = strait()
    const ship = put(s, 0, 'transportShip', 11, 15)
    const men = [0, 1].map((i) => put(s, 0, 'soldier', 9, 14 + i))
    applyCommand(s, { type: 'garrison', ids: men.map((e) => e.id), targetId: ship.id })
    run(s, 2)
    expect(ship.garrison).toHaveLength(2)
    ship.hp = 0
    run(s, 0.2)
    expect(s.entities.filter((e) => e.kind === 'soldier')).toEqual([])
    expect(popUsed(s, 0)).toBe(0)
  })

  it('jiná loď se do ní neschová a naložený vůz musí napřed vyložit', () => {
    const s = strait('brnane')
    const ship = put(s, 0, 'transportShip', 11, 15)
    const [galley, tram, man] = [put(s, 0, 'galley', 12, 17), put(s, 0, 'salina', 8, 15), put(s, 0, 'soldier', 8, 14)]
    applyCommand(s, { type: 'garrison', ids: [man.id], targetId: tram.id })
    run(s, 2)
    applyCommand(s, { type: 'garrison', ids: [galley.id, tram.id], targetId: ship.id })
    run(s, 4)
    expect(ship.garrison).toEqual([])
    applyCommand(s, { type: 'ungarrison', id: tram.id })
    applyCommand(s, { type: 'garrison', ids: [tram.id], targetId: ship.id })
    run(s, 4)
    expect(ship.garrison).toHaveLength(1)
  })
})

describe('schovávání po cestě', () => {
  it('naložená loď do přístavu nesmí, posádka by zmizela z populace', () => {
    const s = strait()
    spawn(s, 0, 'dock', 10, 15)
    const ship = put(s, 0, 'transportShip', 13, 15)
    ship.garrison = [put(s, 0, 'soldier', 5, 5), put(s, 0, 'soldier', 5, 6)]
    s.entities = s.entities.filter((e) => !ship.garrison.includes(e))
    const people = popUsed(s, 0)
    const dock = s.entities.find((e) => e.kind === 'dock')!
    applyCommand(s, { type: 'garrison', ids: [ship.id], targetId: dock.id })
    run(s, 4)
    expect([popUsed(s, 0), dock.garrison]).toEqual([people, []])
  })

  it('do vozu, který mezitím nabral lidi, loď nepustí ani toho, kdo už k ní jde', () => {
    const s = strait('brnane')
    const ship = put(s, 0, 'transportShip', 11, 15)
    const [tram, man] = [put(s, 0, 'salina', 5, 15), put(s, 0, 'soldier', 5, 14)]
    applyCommand(s, { type: 'garrison', ids: [tram.id], targetId: ship.id })
    applyCommand(s, { type: 'garrison', ids: [man.id], targetId: tram.id })
    run(s, 6)
    expect(ship.garrison).toEqual([])
    expect(popUsed(s, 0)).toBe(3)
  })

  it('do lodi, kterou mezitím přetáhl soupeř, nikdo nenastoupí', () => {
    const s = strait()
    const ship = put(s, 0, 'transportShip', 10, 15)
    const man = put(s, 0, 'villager', 6, 15)
    applyCommand(s, { type: 'garrison', ids: [man.id], targetId: ship.id })
    ship.owner = 1
    run(s, 4)
    expect(ship.garrison).toEqual([])
    expect(man.task).toBe('idle')
  })
})

describe('válečné lodě', () => {
  /** Kdo z dvojice přežije. */
  const duel = (a: UnitKind, b: UnitKind, gap: number): string => {
    const s = strait()
    const [x, y] = [put(s, 0, a, 14, 15), put(s, 1, b, 14 + gap, 15)]
    applyCommand(s, { type: 'attack', ids: [x.id], targetId: y.id })
    applyCommand(s, { type: 'attack', ids: [y.id], targetId: x.id })
    run(s, 60)
    return [x, y].filter((e) => e.hp > 0).map((e) => e.kind).join()
  }

  it('ohnivá loď zblízka porazí galéru', () => {
    expect(duel('fireGalley', 'galley', 3)).toBe('fireGalley')
    expect(duel('fastFireShip', 'galleon', 3)).toBe('fastFireShip')
  })

  it('galéra ostřeluje vojáky na břehu, na nedostupné do vnitrozemí nejezdí', () => {
    const s = strait()
    const ship = put(s, 0, 'galley', 11, 15)
    const man = put(s, 1, 'soldier', 8, 15)
    run(s, 30)
    expect(s.entities).not.toContain(man)
    const far = put(s, 1, 'soldier', 2, 15)
    applyCommand(s, { type: 'attack', ids: [ship.id], targetId: far.id })
    run(s, 5)
    dry(s)
    expect(far.hp).toBe(far.maxHp)
  })

  it('pěšák se nežene za lodí, na kterou nedosáhne, a věnuje se jinému', () => {
    const s = strait()
    const man = put(s, 0, 'soldier', 7, 15)
    put(s, 1, 'fishingShip', 11, 15)
    const foe = put(s, 1, 'villager', 3, 15)
    run(s, 15)
    expect(s.entities).not.toContain(foe)
    expect(s.entities).toContain(man)
  })

  it('zápalná loď se vybuchne jednou, zraní okolí i vlastní', () => {
    const s = strait()
    const raft = put(s, 0, 'demolitionRaft', 14, 15)
    const own = put(s, 0, 'fishingShip', 17, 16)
    const foes = [put(s, 1, 'fishingShip', 17, 15), put(s, 1, 'fishingShip', 17, 14)]
    for (const e of [own, ...foes]) e.hp = 30
    applyCommand(s, { type: 'attack', ids: [raft.id], targetId: foes[0].id })
    run(s, 4)
    for (const e of [raft, own, ...foes]) expect(s.entities, `${e.id}`).not.toContain(e)
  })

  it('potopená zápalná loď nevybuchne', () => {
    const s = strait()
    const raft = put(s, 0, 'demolitionRaft', 14, 15)
    const foe = put(s, 1, 'galley', 15, 15)
    applyCommand(s, { type: 'attack', ids: [raft.id], targetId: foe.id })
    raft.hp = 0
    run(s, 1)
    expect(foe.hp).toBe(foe.maxHp)
  })

  it('sama od sebe nevybuchne, když by zasáhla víc svých než cizích', () => {
    const s = strait()
    const raft = put(s, 0, 'demolitionRaft', 14, 15)
    for (let i = 0; i < 3; i++) put(s, 0, 'fishingShip', 14, 13 + i * 2 - +(i === 1))
    put(s, 1, 'fishingShip', 15, 15)
    run(s, 4)
    expect(raft.hp).toBeGreaterThan(0)
  })

  it('dělová galeona boří budovy z dálky a potřebuje chemii', () => {
    const s = strait()
    const dock = spawn(s, 0, 'dock', 10, 20)
    expect(trainBlock(s, dock, 'cannonGalleon')).toEqual({ why: 'tech', tech: 'chemistry' })
    gainTech(s, s.players[0], 'chemistry')
    expect(trainBlock(s, dock, 'cannonGalleon')).toBe(null)
    const ship = put(s, 0, 'cannonGalleon', 20, 15)
    const house = spawn(s, 1, 'house', 30, 15)
    applyCommand(s, { type: 'attack', ids: [ship.id], targetId: house.id })
    run(s, 25)
    expect(s.entities).not.toContain(house)
  })

  it('poškozenou loď opraví vesničan ze břehu', () => {
    const s = strait()
    const ship = put(s, 0, 'galley', 10, 15)
    ship.hp = 60
    const v = put(s, 0, 'villager', 8, 15)
    const { wood, gold } = s.players[0]
    applyCommand(s, { type: 'assist', ids: [v.id], buildingId: ship.id })
    run(s, 40)
    expect(ship.hp).toBe(ship.maxHp)
    expect([s.players[0].wood < wood, s.players[0].gold < gold]).toEqual([true, true])
  })
})

describe('výzkum v přístavu a národy', () => {
  it('jeden výzkum povýší galéry i ohnivé lodě, stojící i ve frontě', () => {
    const s = strait()
    const [a, b] = [put(s, 0, 'galley', 14, 15), put(s, 0, 'fireGalley', 16, 15)]
    const dock = spawn(s, 0, 'dock', 10, 20)
    expect(offeredTechs(s, dock)).toEqual(expect.arrayContaining(['mediumWarships', 'up:demolitionShip']))
    expect(offeredTechs(s, dock)).not.toContain('heavyWarships')
    gainTech(s, s.players[0], 'mediumWarships')
    expect([a.kind, b.kind, Math.round(a.hp)]).toEqual(['warGalley', 'fireShip', 125])
    gainTech(s, s.players[0], 'heavyWarships')
    expect([a.kind, b.kind]).toEqual(['galleon', 'fastFireShip'])
    expect(offeredUnits(s, dock)).toEqual(expect.arrayContaining(['galleon', 'fastFireShip', 'demolitionRaft', 'transportShip', 'fishingShip', 'cannonGalleon']))
  })

  it('Brňané nemají galeonu a lodě mají o pětinu dražší', () => {
    const s = strait('brnane')
    const [p] = s.players
    const [a, b] = [put(s, 0, 'galley', 14, 15), put(s, 0, 'fireGalley', 16, 15)]
    gainTech(s, p, 'mediumWarships')
    gainTech(s, p, 'heavyWarships')
    expect([a.kind, b.kind, currentKind(p, 'galley')]).toEqual(['warGalley', 'fastFireShip', 'warGalley'])
    expect(unitDef(p, 'warGalley').cost).toEqual({ wood: 108, gold: 36 })
    expect(unitDef(p, 'fishingShip').cost).toEqual({ wood: 75 })
  })

  it('Vikingové mají válečné lodě levnější podle věku a neumějí ohnivé rychlé ani zápalné', () => {
    const s = strait('vikings')
    const [p] = s.players
    expect(unitDef(p, 'galley').cost).toEqual({ wood: 72, gold: 24 })
    expect((['fastFireShip', 'demolitionRaft', 'cannonGalleon', 'galleon'] as const).map((k) => hasUnit(p, k))).toEqual([false, false, false, true])
    expect(hasTech(p, 'heavyWarships')).toBe(true)
  })

  it('Byzantinci plivou oheň rychleji a s řeckým ohněm i dál', () => {
    const s = strait('byzantines')
    const [p, other] = s.players
    const before = unitDef(p, 'fireShip').attack!
    expect(before.reload).toBeLessThan(unitDef(other, 'fireShip').attack!.reload)
    gainTech(s, p, 'greekFire')
    expect(unitDef(p, 'fireShip').attack!.range).toBe(before.range + 1)
    expect(hasTech(other, 'greekFire')).toBe(false)
  })

  it('Saracéni mají dvakrát pevnější transport pro čtyřicet a rychlejší galéry', () => {
    const s = strait('saracens')
    const [p, other] = s.players
    expect(unitDef(p, 'transportShip')).toMatchObject({ hp: 140, garrison: 40 })
    expect(unitDef(p, 'galley').attack!.reload).toBeCloseTo(unitDef(other, 'galley').attack!.reload / 1.25, 2)
  })

  it('šípy a chemie z kovárny pomáhají i galérám', () => {
    const s = strait()
    const [p] = s.players
    const { range, damage } = unitDef(p, 'galley').attack!
    gainTech(s, p, 'fletching')
    gainTech(s, p, 'chemistry')
    expect(unitDef(p, 'galley').attack).toMatchObject({ range: range + 1, damage: damage + 2 })
  })
})
