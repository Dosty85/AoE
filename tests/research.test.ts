import { describe, expect, it } from 'vitest'
import { TECHS, TechId } from '@shared/data/techs'
import { offeredTechs, offeredUnits, researchBlock, trainBlock } from '@shared/sim/availability'
import { Entity, GameState, addPlayer, createState, spawn } from '@shared/sim/state'
import { buildingDef, economyOf, techDef, unitDef } from '@shared/sim/stats'
import { applyCommand } from '@shared/sim/step'
import { parseCommand } from '../server/src/validate'
import { authorize } from '../server/src/authorize'
import { emptyGame, run } from './helpers'

const RICH = { wood: 9999, food: 9999, gold: 9999, stone: 9999 }

/** Hra, kde má hráč 0 daný národ, dost surovin a Town Center. */
function game(civ = '', size = 30): { s: GameState; tc: Entity } {
  const s = createState(emptyGame(size).map)
  addPlayer(s, civ)
  addPlayer(s)
  Object.assign(s.players[0], RICH)
  return { s, tc: spawn(s, 0, 'townCenter', 5, 5) }
}
const research = (s: GameState, b: Entity, tech: TechId): void => applyCommand(s, { type: 'research', buildingId: b.id, tech })
const grant = (s: GameState, age: 'feudal' | 'castle' | 'imperial', ...techs: TechId[]): void => {
  s.players[0].age = age
  s.players[0].techs.push(...techs)
}

describe('I-02: věky', () => {
  it('chce dvě různé budovy, zaplatí se a trvá, Town Center mezitím necvičí', () => {
    const { s, tc } = game()
    const p = s.players[0]
    expect(researchBlock(s, tc, 'feudalAge')).toEqual({ why: 'buildings', left: 2 })
    spawn(s, 0, 'mill', 12, 5)
    spawn(s, 0, 'mill', 14, 5)
    expect(researchBlock(s, tc, 'feudalAge')).toEqual({ why: 'buildings', left: 1 })
    spawn(s, 0, 'barracks', 12, 12)
    research(s, tc, 'feudalAge')
    applyCommand(s, { type: 'train', buildingId: tc.id, unit: 'villager' })
    expect(p.food).toBe(9999 - 500 - 50)
    run(s, TECHS.feudalAge.time - 1)
    expect([p.age, tc.queue.length]).toEqual(['dark', 2])
    run(s, 2)
    expect([p.age, p.techs, tc.queue.length]).toEqual(['feudal', ['feudalAge'], 1])
  })

  it('do imperiálního věku stačí hrad, Byzantinci platí méně', () => {
    const { s, tc } = game('byzantines')
    grant(s, 'castle', 'feudalAge', 'castleAge')
    expect(researchBlock(s, tc, 'imperialAge')).toEqual({ why: 'buildings', left: 2 })
    spawn(s, 0, 'castle', 15, 15)
    expect(researchBlock(s, tc, 'imperialAge')).toBe(null)
    expect(techDef(s.players[0], 'imperialAge').cost).toEqual({ food: 670, gold: 536 })
  })

  it('jednotka vyššího věku se nedá cvičit dřív', () => {
    const { s } = game()
    const b = spawn(s, 0, 'barracks', 12, 12)
    expect(trainBlock(s, b, 'spearman')).toEqual({ why: 'age', age: 'feudal' })
    grant(s, 'feudal')
    expect(trainBlock(s, b, 'spearman')).toBe(null)
  })
})

describe('I-03: vylepšení linií', () => {
  it('změní stojící jednotky, frontu i budoucí výcvik a poměr zdraví zůstane', () => {
    const { s } = game()
    const b = spawn(s, 0, 'barracks', 12, 12)
    grant(s, 'feudal')
    const man = spawn(s, 0, 'soldier', 20, 20)
    const foe = spawn(s, 1, 'soldier', 2, 28)
    man.hp = man.maxHp / 2
    research(s, b, 'up:manAtArms')
    applyCommand(s, { type: 'train', buildingId: b.id, unit: 'soldier' })
    run(s, TECHS['up:manAtArms'].time + 1)
    expect([man.kind, man.maxHp, man.hp]).toEqual(['manAtArms', 45, 22.5])
    expect(foe.kind).toBe('soldier')
    expect(b.queue[0].kind).toBe('manAtArms')
    run(s, 6)
    expect(s.entities.filter((e) => e.kind === 'manAtArms')).toHaveLength(2)
    applyCommand(s, { type: 'train', buildingId: b.id, unit: 'soldier' })
    expect(b.queue[0].kind).toBe('manAtArms')
  })

  it('stupně jdou po sobě a každý jen jednou', () => {
    const { s } = game()
    const [a, b] = [spawn(s, 0, 'barracks', 12, 12), spawn(s, 0, 'barracks', 17, 12)]
    grant(s, 'castle')
    expect(researchBlock(s, a, 'up:longSwordsman')).toEqual({ why: 'tech', tech: 'up:manAtArms' })
    research(s, a, 'up:manAtArms')
    expect(researchBlock(s, b, 'up:manAtArms')).toEqual({ why: 'queued' })
    run(s, 13)
    expect(researchBlock(s, b, 'up:manAtArms')).toEqual({ why: 'done' })
    expect(researchBlock(s, b, 'up:longSwordsman')).toBe(null)
  })

  it('zrušení vrátí, co se zaplatilo', () => {
    const { s, tc } = game()
    research(s, tc, 'loom')
    expect(s.players[0].gold).toBe(9949)
    applyCommand(s, { type: 'cancelTrain', buildingId: tc.id, index: 0 })
    expect([s.players[0].gold, tc.queue]).toEqual([9999, []])
  })

  it('výzkum nezabírá populaci', () => {
    const { s, tc } = game()
    for (let i = 0; i < 4; i++) spawn(s, 0, 'villager', 10 + i, 10)
    research(s, tc, 'loom')
    expect(trainBlock(s, tc, 'villager')).toBe(null)
  })

  it('věž se vylepší na místě', () => {
    const { s } = game()
    grant(s, 'castle')
    const tower = spawn(s, 0, 'watchTower', 15, 15)
    tower.hp /= 2
    const uni = spawn(s, 0, 'university', 20, 5)
    research(s, uni, 'guardTowerTech')
    run(s, 10)
    expect([tower.kind, tower.maxHp, tower.hp]).toEqual(['guardTower', 1500, 750])
  })
})

describe('I-04: účinky se skládají', () => {
  const player = (civ: string, age: 'dark' | 'feudal' | 'castle' | 'imperial', ...techs: TechId[]) =>
    Object.assign(addPlayer(emptyGame(), civ), { age, techs })

  it('kovárna', () => {
    const p = player('', 'imperial', 'forging', 'ironCasting', 'blastFurnace', 'scaleMailArmor', 'chainMailArmor', 'plateMailArmor')
    expect(unitDef(p, 'champion')).toMatchObject({ attack: { damage: 18 }, armour: { melee: 4, pierce: 5 } })
    expect(unitDef(p, 'archer')).toMatchObject({ attack: { damage: 4 }, armour: { melee: 0, pierce: 0 } })
    const a = player('', 'imperial', 'fletching', 'bodkinArrow', 'bracer', 'chemistry', 'ballistics')
    expect(unitDef(a, 'arbalester').attack).toMatchObject({ damage: 10, range: 8, lead: true })
    expect(buildingDef(a, 'castle').attack).toMatchObject({ damage: 15, range: 11 })
    expect(buildingDef(a, 'townCenter').attack).toMatchObject({ damage: 8, range: 6 })
  })

  it('jízda, stroje a budovy', () => {
    const p = player('', 'imperial', 'bloodlines', 'husbandry', 'siegeEngineers', 'masonry', 'architecture', 'hoardings', 'conscription')
    expect(unitDef(p, 'knight')).toMatchObject({ hp: 120, speed: 3.718 })
    expect(unitDef(p, 'mangonel').attack).toMatchObject({ range: 8, versus: { building: 1.2 } })
    expect(unitDef(p, 'batteringRam').attack!.range).toBe(1.3)
    expect(buildingDef(p, 'castle')).toMatchObject({ hp: 7018, armour: { melee: 10, pierce: 13 }, classArmor: { building: 14 }, trainSpeed: 1.33 })
  })

  it('hospodářství', () => {
    const p = player('', 'imperial', 'wheelbarrow', 'handCart', 'doubleBitAxe', 'bowSaw', 'twoManSaw', 'horseCollar', 'heavyPlow', 'cropRotation')
    expect(economyOf(p)).toMatchObject({ carry: 18, farmCarry: 19, farmFood: 550 })
    expect(economyOf(p).gather.wood).toBeCloseTo(1.3 * 1.2 * 1.2 * 1.1)
    expect(unitDef(p, 'villager').speed).toBeCloseTo(2.6 * 1.21)
  })

  it('unikátní technologie', () => {
    expect(unitDef(player('britons', 'castle', 'yeomen'), 'longbowman').attack!.range).toBe(7)
    expect(buildingDef(player('franks', 'imperial', 'chivalry'), 'stable').trainSpeed).toBe(1.4)
    expect(unitDef(player('vikings', 'imperial', 'bogsveigar'), 'crossbowman').attack!.damage).toBe(6)
    expect(unitDef(player('saracens', 'imperial', 'counterweights'), 'trebuchet').attack!.damage).toBe(230)
    expect(unitDef(player('mongols', 'imperial', 'drill'), 'cappedRam').speed).toBe(2.25)
    expect(unitDef(player('mayans', 'imperial', 'holcans'), 'eagleWarrior').hp).toBe(95)
    expect(unitDef(player('bohemians', 'castle', 'wagenburgTactics'), 'hussiteWagon').speed).toBe(2.2)
  })
})

describe('I-05: národy', () => {
  it('co národ nemá, se nenabízí', () => {
    const { s } = game('mayans')
    const b = spawn(s, 0, 'barracks', 12, 12)
    grant(s, 'imperial')
    expect(offeredUnits(s, b)).toEqual(['soldier', 'spearman', 'eagleScout'])
    const { s: f } = game('franks')
    const fb = spawn(f, 0, 'barracks', 12, 12)
    expect(offeredUnits(f, fb)).toEqual(['soldier', 'spearman'])
    expect(trainBlock(f, fb, 'eagleScout')).toEqual({ why: 'civ' })
    const range = spawn(f, 0, 'archeryRange', 20, 12)
    grant(f, 'imperial', 'up:crossbowman')
    expect(offeredTechs(f, range)).toEqual(['up:eliteSkirmisher'])
    expect(researchBlock(f, range, 'up:arbalester')).toEqual({ why: 'civ' })
  })

  it('bonusy podle věku', () => {
    const { s } = game('britons')
    const p = s.players[0]
    const range = () => unitDef(p, 'archer').attack!.range
    expect(range()).toBe(4)
    p.age = 'castle'
    expect([range(), buildingDef(p, 'townCenter').cost.wood]).toEqual([5, 138])
    p.age = 'imperial'
    expect(range()).toBe(6)
  })

  it('nový věk zvedne život stojících budov', () => {
    const { s, tc } = game('byzantines')
    expect(tc.maxHp).toBe(2640)
    tc.hp = 1320
    spawn(s, 0, 'mill', 12, 5)
    spawn(s, 0, 'barracks', 12, 12)
    research(s, tc, 'feudalAge')
    run(s, 40)
    expect([tc.maxHp, tc.hp]).toEqual([2880, 1440])
  })

  it('Čechové mají chemii o věk dřív a doly s vylepšením zdarma', () => {
    const { s } = game('bohemians')
    const p = s.players[0]
    expect([techDef(p, 'chemistry').age, unitDef(p, 'handCannoneer').age]).toEqual(['castle', 'castle'])
    expect([techDef(p, 'goldMining').cost, buildingDef(p, 'blacksmith').cost]).toEqual([{}, { wood: 50 }])
    expect(unitDef(p, 'spearman').attack!.bonus!.cavalry).toBe(18.75)
  })
})

describe('příkaz k výzkumu na serveru', () => {
  it('projde jen známá technologie ve vlastní budově', () => {
    expect(parseCommand({ type: 'research', buildingId: 1, tech: 'loom', x: 1 })).toEqual({ type: 'research', buildingId: 1, tech: 'loom' })
    expect(parseCommand({ type: 'research', buildingId: 1, tech: 'constructor' })).toBe(null)
    const { s, tc } = game()
    expect(authorize(s, { type: 'research', buildingId: tc.id, tech: 'loom' }, 1)).toBe(null)
    expect(authorize(s, { type: 'research', buildingId: tc.id, tech: 'loom' }, 0)).not.toBe(null)
  })
})
