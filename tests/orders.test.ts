import { describe, expect, it } from 'vitest'
import { MatchSettings, defaultSettings } from '@shared/match'
import { startFog } from '@shared/sim/sight'
import { addPlayer, createEntity, spawn } from '@shared/sim/state'
import { Commander } from '../client/src/game/commander'
import { Hover, gatherSource, hoverOnTile, markOf, resolveAttackMove, resolveGuard, resolveOrder, resolvePatrol, strangerOr } from '../client/src/input/orders'
import { OrderMarks } from '../client/src/render/orderMarks'
import { emptyGame, putResource } from './helpers'

function setup() {
  const s = emptyGame()
  const vil = spawn(s, 0, 'villager', 2, 2)
  const sol = spawn(s, 0, 'soldier', 3, 2)
  const foe = spawn(s, 1, 'villager', 9, 9)
  putResource(s.map, 6, 6, 'wood')
  const hover = (h: Partial<Hover>): Hover => ({ enemy: null, own: null, resource: null, ground: { gx: 5, gy: 5 }, ...h })
  return { s, vil, sol, foe, hover }
}

describe('pravý klik', () => {
  it('na nepřítele = útok všech jednotek', () => {
    const { s, vil, sol, foe, hover } = setup()
    expect(resolveOrder(s, [vil, sol], hover({ enemy: foe }))).toEqual({
      kind: 'attack',
      commands: [{ type: 'attack', ids: [vil.id, sol.id], targetId: foe.id }],
    })
  })

  it('na saň, která kvůli obrovi tvrdě spí, neútočí nikdo a důvod je u kurzoru', () => {
    const { s, vil, sol, hover } = setup()
    const san = Object.assign(spawn(s, -1, 'san', 12, 12), { neutral: true })
    const lair = { id: 99, kind: 'lair' as const, x: 12, y: 12, radius: 2, readyAt: 0 }
    s.seenSites = [lair]
    expect(resolveOrder(s, [vil, sol], hover({ enemy: san })).kind).toBe('attack')
    s.seenSites = [{ ...lair, numb: true }]
    const refused = { kind: 'none', commands: [], note: 'Saň teď spí jako zabitá, chodí tu obr' }
    expect(resolveOrder(s, [vil, sol], hover({ enemy: san }))).toEqual(refused)
    expect(resolveAttackMove(s, [sol], hover({ enemy: san }))).toEqual(refused)
    san.neutral = false
    expect(resolveOrder(s, [sol], hover({ enemy: san })).kind).toBe('attack')
  })

  it('na strom = těží jen vesničané', () => {
    const { s, vil, sol, hover } = setup()
    expect(resolveOrder(s, [vil, sol], hover({ resource: { gx: 6, gy: 6 } }))).toEqual({
      kind: 'gather',
      commands: [{ type: 'gather', ids: [vil.id], gx: 6, gy: 6 }],
    })
  })

  it('koruna stromu samotným vojákům nepřekáží, jdou na zem pod kurzorem', () => {
    const { s, sol, hover } = setup()
    expect(resolveOrder(s, [sol], hover({ resource: { gx: 6, gy: 6 } }))).toMatchObject({
      kind: 'move',
      commands: [{ tx: 5, ty: 5 }],
    })
  })

  it('na dlaždici se zdrojem vedle spritu = také těžba', () => {
    const { s, vil, hover } = setup()
    expect(resolveOrder(s, [vil], hover({ ground: { gx: 6, gy: 6 } })).kind).toBe('gather')
  })

  it('mimo mapu nebo bez jednotek se nestane nic', () => {
    const { s, vil, hover } = setup()
    const none = { kind: 'none', commands: [] }
    expect(resolveOrder(s, [vil], hover({ ground: { gx: -3, gy: 5 } }))).toEqual(none)
    expect(resolveOrder(s, [], hover({}))).toEqual(none)
  })
})

describe('pravý klik na vlastní budovu', () => {
  it('nedostavěná nebo poškozená = vesničané jdou pomoct', () => {
    const { s, vil, sol, hover } = setup()
    const site = spawn(s, 0, 'house', 12, 12, 5)
    expect(resolveOrder(s, [vil, sol], hover({ own: site }))).toEqual({
      kind: 'assist',
      commands: [{ type: 'assist', ids: [vil.id], buildingId: site.id }],
    })
    const hurt = spawn(s, 0, 'house', 15, 12)
    hurt.hp -= 1
    expect(resolveOrder(s, [vil], hover({ own: hurt })).kind).toBe('assist')
    expect(resolveOrder(s, [sol], hover({ own: hurt })).kind).toBe('move')
  })

  it('zdravá budova = obyčejný pohyb', () => {
    const { s, vil, hover } = setup()
    expect(resolveOrder(s, [vil], hover({ own: spawn(s, 0, 'house', 12, 12) })).kind).toBe('move')
  })
})

describe('pravý klik podle toho, co na cíli jde', () => {
  it('na vlastní pole jdou vesničané sklízet, i když je pole poškozené', () => {
    const { s, vil, sol, hover } = setup()
    const farm = spawn(s, 0, 'farm', 12, 12)
    farm.hp -= 5
    expect(resolveOrder(s, [vil, sol], hover({ own: farm, ground: { gx: 13, gy: 12 } }))).toEqual({
      kind: 'gather',
      commands: [{ type: 'gather', ids: [vil.id], gx: 13, gy: 12 }],
    })
    farm.buildLeft = 3
    expect(resolveOrder(s, [vil], hover({ own: farm })).kind).toBe('assist')
  })

  it('sběr ví, co se bude sbírat, na neprozkoumaném nic neprozradí', () => {
    const { s, vil, hover } = setup()
    const source = (gx: number, gy: number) => gatherSource(s, resolveOrder(s, [vil], hover({ ground: { gx, gy } })))
    putResource(s.map, 7, 6, 'gold')
    putResource(s.map, 8, 6, 'food')
    spawn(s, 0, 'farm', 12, 12)
    expect(source(6, 6)).toBe('wood')
    expect(source(7, 6)).toBe('gold')
    expect(source(8, 6)).toBe('berries')
    expect(source(12, 12)).toBe('farm')
    expect(source(5, 5)).toBeUndefined()
    putResource(s.map, 19, 0, 'gold')
    startFog(s, 'hidden')
    expect(source(19, 0)).toBeUndefined()
    const sheep = spawn(s, 0, 'sheep', 4, 4)
    expect(gatherSource(s, resolveOrder(s, [vil], hover({ own: sheep })))).toBe('hunt')
  })

  it('na pole trefené přes stojícího sedláka se jde taky, na cizí ne', () => {
    const { s, vil, hover } = setup()
    spawn(s, 0, 'farm', 12, 12)
    spawn(s, 1, 'farm', 16, 12)
    const other = spawn(s, 0, 'villager', 12, 12)
    expect(resolveOrder(s, [vil], hover({ own: other, ground: { gx: 12, gy: 12 } })).kind).toBe('gather')
    expect(resolveOrder(s, [vil], hover({ ground: { gx: 16, gy: 12 } })).kind).toBe('move')
  })

  it('do Town Center se jde schovat, do kasáren jen s Altem', () => {
    const { s, vil, sol, hover } = setup()
    const tc = spawn(s, 0, 'townCenter', 12, 12)
    const hall = spawn(s, 0, 'barracks', 16, 12)
    expect(resolveOrder(s, [vil, sol], hover({ own: tc }))).toEqual({
      kind: 'garrison',
      commands: [{ type: 'garrison', ids: [vil.id, sol.id], targetId: tc.id }],
    })
    expect(resolveOrder(s, [sol], hover({ own: hall })).kind).toBe('move')
    expect(resolveOrder(s, [sol], hover({ own: hall }), true).kind).toBe('garrison')
    expect(resolveOrder(s, [sol], hover({}), true).kind).toBe('none')
  })

  it('keř schovaný za věží Town Center má přednost před úkrytem, s Altem ne', () => {
    const { s, vil, sol, hover } = setup()
    const tc = spawn(s, 0, 'townCenter', 12, 12)
    putResource(s.map, 9, 9, 'food')
    const behind = hover({ own: tc, ground: { gx: 9, gy: 9 } })
    expect(resolveOrder(s, [vil], behind).kind).toBe('gather')
    expect(resolveOrder(s, [vil], behind, true).kind).toBe('garrison')
    expect(resolveOrder(s, [sol], behind).kind).toBe('garrison')
  })

  it('poškozenou věž vesničan napřed opraví, s Altem se schová', () => {
    const { s, vil, hover } = setup()
    const tower = spawn(s, 0, 'watchTower', 12, 12)
    tower.hp -= 50
    expect(resolveOrder(s, [vil], hover({ own: tower })).kind).toBe('assist')
    expect(resolveOrder(s, [vil], hover({ own: tower }), true).kind).toBe('garrison')
  })

  it('kdo se dovnitř nevejde nebo nesmí, ten jen dojde', () => {
    const { s, sol, hover } = setup()
    const tower = spawn(s, 0, 'watchTower', 12, 12)
    const ram = spawn(s, 0, 'batteringRam', 8, 8)
    expect(resolveOrder(s, [ram], hover({ own: tower })).kind).toBe('move')
    expect(resolveOrder(s, [sol], hover({ own: ram })).kind).toBe('garrison')
    expect(resolveOrder(s, [spawn(s, 0, 'knight', 9, 9)], hover({ own: ram })).kind).toBe('move')
    for (let i = 0; i < 5; i++) tower.garrison.push(createEntity(90 + i, 0, 'archer', 0, 0))
    expect(resolveOrder(s, [sol], hover({ own: tower })).kind).toBe('move')
  })

  it('mnich léčí vlastní a přemlouvá cizí, na budovu a stroj nemá co říct', () => {
    const { s, sol, foe, hover } = setup()
    const monk = spawn(s, 0, 'monk', 4, 4)
    sol.hp -= 5
    expect(resolveOrder(s, [monk], hover({ own: sol }))).toEqual({
      kind: 'heal',
      commands: [{ type: 'assist', ids: [monk.id], buildingId: sol.id }],
    })
    expect(resolveOrder(s, [monk], hover({ enemy: foe }))).toMatchObject({ kind: 'convert', commands: [{ type: 'attack', targetId: foe.id }] })
    expect(resolveOrder(s, [monk], hover({ enemy: spawn(s, 1, 'house', 15, 15) })).kind).toBe('none')
    expect(resolveOrder(s, [monk, sol], hover({ enemy: spawn(s, 1, 'batteringRam', 14, 9) }))).toMatchObject({
      kind: 'attack',
      commands: [{ ids: [sol.id] }],
    })
  })

  it('Golema opraví vesničan', () => {
    const { s, vil, hover } = setup()
    s.players = []
    addPlayer(s, 'prazaci')
    const golem = spawn(s, 0, 'golem', 8, 8)
    golem.hp -= 50
    expect(resolveOrder(s, [vil], hover({ own: golem })).kind).toBe('assist')
  })
})

describe('shromaždiště', () => {
  it('pravý klik s budovou, která cvičí, i přímo na surovinu', () => {
    const { s, hover } = setup()
    const a = spawn(s, 0, 'barracks', 12, 12)
    const b = spawn(s, 0, 'barracks', 16, 12)
    expect(resolveOrder(s, [a, b], hover({}))).toEqual({
      kind: 'rally',
      commands: [
        { type: 'rally', buildingId: a.id, gx: 5, gy: 5 },
        { type: 'rally', buildingId: b.id, gx: 5, gy: 5 },
      ],
    })
    expect(resolveOrder(s, [a], hover({ resource: { gx: 6, gy: 6 } })).commands).toMatchObject([{ gx: 6, gy: 6 }])
  })

  it('dům ho nemá a mimo mapu se nedá', () => {
    const { s, hover } = setup()
    expect(resolveOrder(s, [spawn(s, 0, 'house', 12, 12)], hover({})).kind).toBe('none')
    expect(resolveOrder(s, [spawn(s, 0, 'barracks', 16, 12)], hover({ ground: { gx: -1, gy: 0 } })).kind).toBe('none')
  })
})

describe('útok za pochodu', () => {
  it('hlídka vede na zem pod kurzorem, i když tam zrovna někdo stojí', () => {
    const { s, sol, foe, hover } = setup()
    const order = { kind: 'patrol', commands: [{ type: 'patrol', ids: [sol.id], tx: 5, ty: 5 }] }
    expect(resolvePatrol(s, [sol], hover({ enemy: foe }))).toEqual(order)
    expect(resolvePatrol(s, [sol], hover({ ground: { gx: -1, gy: 5 } })).kind).toBe('none')
  })

  it('shromaždiště na zvířeti stojí tam, kde stojí zvíře, ne kam sahá obrázek', () => {
    const { s, hover } = setup()
    const tc = spawn(s, 0, 'townCenter', 12, 12)
    const sheep = spawn(s, 0, 'sheep', 6.8, 8.1)
    expect(resolveOrder(s, [tc], hover({ own: sheep })).commands).toEqual([{ type: 'rally', buildingId: tc.id, gx: 7, gy: 8 }])
  })

  it('na zem = attackMove, přímo na nepřítele = útok', () => {
    const { s, sol, foe, hover } = setup()
    expect(resolveAttackMove(s, [sol], hover({}))).toEqual({
      kind: 'attackMove',
      commands: [{ type: 'attackMove', ids: [sol.id], tx: 5, ty: 5 }],
    })
    expect(resolveAttackMove(s, [sol], hover({ enemy: foe })).kind).toBe('attack')
    expect(resolveAttackMove(s, [], hover({})).kind).toBe('none')
  })
})

describe('příkaz přes minimapu', () => {
  it('najde budovu na dlaždici, vlastní i cizí', () => {
    const { s } = setup()
    const mine = spawn(s, 0, 'barracks', 12, 12)
    const theirs = spawn(s, 1, 'barracks', 16, 12)
    expect(hoverOnTile(s, 0, { gx: 13, gy: 13 })).toMatchObject({ own: mine, enemy: null })
    expect(hoverOnTile(s, 0, { gx: 16, gy: 12 })).toMatchObject({ own: null, enemy: theirs })
    expect(hoverOnTile(s, 0, { gx: 1, gy: 1 })).toEqual({ own: null, ally: null, enemy: null, resource: null, relic: null, ground: { gx: 1, gy: 1 } })
  })
})

describe('značky příkazů', () => {
  it('značka postupně zmizí', () => {
    const m = new OrderMarks()
    m.add({ x: 1, y: 2, rx: 20, kind: 'move' })
    m.tick(0.1)
    const early = m.visible()[0].alpha
    m.tick(0.3)
    expect(m.visible()[0].alpha).toBeLessThan(early)
    m.tick(1)
    expect(m.visible()).toEqual([])
  })
})

describe('spojenci', () => {
  it('na spojence se neútočí, jeho poškozenou budovu jde opravit, stavbu ne', () => {
    const { s, vil, sol, hover } = setup()
    const house = spawn(s, 1, 'house', 12, 12)
    const site = spawn(s, 1, 'house', 15, 12, 20)
    house.hp = 10
    s.pacts[0].state = 'ally'
    const on = hoverOnTile(s, 0, { gx: 12, gy: 12 })
    expect([on.enemy, on.ally]).toEqual([null, house])
    expect(resolveOrder(s, [vil, sol], on)).toEqual({ kind: 'assist', commands: [{ type: 'assist', ids: [vil.id], buildingId: house.id }] })
    expect(resolveOrder(s, [sol], on).kind).toBe('move')
    expect(resolveOrder(s, [vil], hover({ ally: site })).kind).toBe('move')
  })

  it('mnich spojence vyléčí, nepřemlouvá ho', () => {
    const { s, hover } = setup()
    const monk = spawn(s, 0, 'monk', 5, 5)
    const friend = spawn(s, 1, 'soldier', 6, 5)
    friend.hp = 5
    s.pacts[0].state = 'ally'
    expect(resolveOrder(s, [monk], hover({ ally: friend })).kind).toBe('heal')
  })
})

describe('pravý klik na pocestného', () => {
  function road() {
    const g = setup()
    const stranger = (kind: 'manAtArms' | 'villager' | 'merchant' | 'trojanHorse', x: number) => Object.assign(spawn(g.s, -1, kind, x, 14), { neutral: true })
    const merc = stranger('manAtArms', 5)
    const pilgrim = stranger('villager', 9)
    const merchant = Object.assign(stranger('merchant', 13), { carry: 150, carryKind: 'gold' })
    g.s.players[0].gold = 80
    return { ...g, merc, pilgrim, merchant, horse: stranger('trojanHorse', 17) }
  }

  it('pod kurzorem je pocestný, ne nepřítel; na trojského koně se útočí dál', () => {
    const { foe, merc, pilgrim, merchant, horse } = road()
    for (const e of [merc, pilgrim, merchant]) expect(strangerOr(e)).toEqual({ enemy: null, stranger: e })
    for (const e of [foe, horse]) expect(strangerOr(e)).toEqual({ enemy: e, stranger: null })
    expect(strangerOr(null)).toEqual({ enemy: null, stranger: null })
  })

  it('na žoldáka = visit s popisem, kdokoli ze souše', () => {
    const { s, vil, sol, merc, hover } = road()
    expect(resolveOrder(s, [vil, sol], hover({ stranger: merc }))).toEqual({
      kind: 'visit',
      commands: [{ type: 'visit', ids: [vil.id, sol.id], targetId: merc.id }],
      note: 'Najmout za 80 zlata',
    })
    expect(markOf('visit')).toBe('rally')
  })

  it('bez zlata se nenajme a řekne se proč, loď ho nenajme nikdy', () => {
    const { s, sol, merc, hover } = road()
    expect(resolveOrder(s, [spawn(s, 0, 'transportShip', 1, 1)], hover({ stranger: merc }))).toMatchObject({ kind: 'none', note: 'Najmout ho může jen jednotka na souši.' })
    s.players[0].gold = 79
    expect(resolveOrder(s, [sol], hover({ stranger: merc }))).toEqual({ kind: 'none', commands: [], note: 'Nemáš 80 zlata.' })
  })

  it('na kupce vojákem = doprovod chůzí, s Altem = okrást', () => {
    const { s, vil, sol, merchant, hover } = road()
    const on = hover({ stranger: merchant })
    expect(resolveOrder(s, [vil, sol], on)).toMatchObject({ kind: 'guard', commands: [{ type: 'guard', ids: [sol.id], targetId: merchant.id }] })
    expect(resolveOrder(s, [vil, sol], on).note).toMatch(/1 zlato za sekundu.*Altem/)
    expect(resolveOrder(s, [vil, sol], on, true)).toMatchObject({ kind: 'rob', commands: [{ type: 'visit', ids: [sol.id], targetId: merchant.id }] })
    expect(resolveOrder(s, [vil, sol], on, true).note).toMatch(/150 zlata/)
    expect(markOf('rob')).toBe('attack')
    expect(resolveGuard([sol], on)).toMatchObject({ kind: 'guard', commands: [{ targetId: merchant.id }] })
  })

  it('okradení hrozí nájezdem, jen když v zápase nějaký může přijít', () => {
    const { s, sol, merchant, hover } = road()
    const note = (over: Partial<MatchSettings>): string | undefined => {
      const c = new Commander({ settings: defaultSettings({ nature: 'medium', ...over }), state: s, me: 0, command: () => undefined, tick: () => undefined, paused: null, pause: () => undefined }, { refuse: () => undefined, confirm: () => undefined, centerOn: () => undefined })
      c.select([sol.id])
      return c.orderFor(hover({ stranger: merchant }), true).note
    }
    const threat = 'Okrást o 150 zlata. Příští nájezdníci pak půjdou na tebe.'
    expect([note({}), note({ nature: 'high', mood: 'both' })]).toEqual([threat, threat])
    expect(note({ mood: 'good' })).toBe('Okrást o 150 zlata')
    expect(note({ nature: 'low' })).toBe('Okrást o 150 zlata')
    expect(note({ mapType: 'islands' })).toBe('Okrást o 150 zlata')
  })

  it('jen s vesničany se ke kupci jde a okrást ho nejde', () => {
    const { s, vil, merchant, hover } = road()
    expect(resolveOrder(s, [vil], hover({ stranger: merchant }))).toEqual({ kind: 'move', commands: [{ type: 'move', ids: [vil.id], tx: 13, ty: 14 }], note: 'Doprovodit ho může jen voják.' })
    expect(resolveOrder(s, [vil], hover({ stranger: merchant }), true)).toEqual({ kind: 'none', commands: [], note: 'Okrást ho může jen voják.' })
  })

  it('okradeného nikdo nehlídá ani znovu neokrade', () => {
    const { s, sol, merchant, hover } = road()
    merchant.carry = 0
    expect(resolveOrder(s, [sol], hover({ stranger: merchant })).kind).toBe('move')
    expect(resolveOrder(s, [sol], hover({ stranger: merchant }), true)).toMatchObject({ kind: 'none', note: 'Už ho někdo okradl.' })
    expect(resolveGuard([sol], hover({ stranger: merchant }))).toEqual({ kind: 'none', commands: [], note: 'Už ho někdo okradl.' })
  })

  it('k poutníkům se prostě jde a útok za pochodu na nikoho z nich nemíří', () => {
    const { s, sol, pilgrim, merc, merchant, hover } = road()
    expect(resolveOrder(s, [sol], hover({ stranger: pilgrim }))).toMatchObject({ kind: 'move', commands: [{ type: 'move', tx: 9, ty: 14 }] })
    for (const e of [pilgrim, merc, merchant]) expect(resolveAttackMove(s, [sol], hover({ stranger: e }))).toMatchObject({ kind: 'attackMove', commands: [{ type: 'attackMove', tx: 5, ty: 5 }] })
  })

  it('Alt dál schovává: do vlastní budovy i vedle kupce, u ostatních pocestných nic', () => {
    const { s, sol, merchant, merc, hover } = road()
    const tc = spawn(s, 0, 'townCenter', 12, 9)
    expect(resolveOrder(s, [sol], hover({ stranger: merchant, own: tc }), true)).toMatchObject({ kind: 'garrison', commands: [{ targetId: tc.id }] })
    expect(resolveOrder(s, [sol], hover({ stranger: merc }), true)).toEqual({ kind: 'none', commands: [] })
  })
})
