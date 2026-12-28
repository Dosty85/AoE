import { describe, expect, it } from 'vitest'
import { defaultSettings, MatchSettings } from '@shared/match'
import { answerOffers, strengthOf, wantsTreaty } from '@shared/sim/botDiplomacy'
import { allied, hostile, offerBlock, pactOf } from '@shared/sim/diplomacy'
import { groundOf, walkable } from '@shared/sim/pathfinding'
import { RNG } from '@shared/sim/rng'
import { createMatch } from '@shared/sim/setup'
import { startFog } from '@shared/sim/sight'
import { Entity, EntityKind, GameState, spawn } from '@shared/sim/state'
import { applyCommand, Command, step } from '@shared/sim/step'
import { befriend, emptyGame, freeGame, run } from './helpers'

type Act = Extract<Command, { type: 'diplomacy' }>['act']
const deal = (s: GameState, player: number, to: number, act: Act): void => applyCommand(s, { type: 'diplomacy', player, to, act })
const relation = (s: GameState, a: number, b: number) => pactOf(s, a, b)!.state
const heard = (s: GameState): string[] => s.news.map((n) => n.kind)
const fall = (s: GameState, p: number): void => {
  for (const e of s.entities) if (e.owner === p && e.kind === 'townCenter') e.hp = 0
}
const settings = (over: Partial<MatchSettings>, n = 4): MatchSettings =>
  defaultSettings({ players: Array.from({ length: n }, (_, i) => ({ name: `H${i}`, civ: 'britons', color: i, bot: null })), ...over })

describe('vztahy', () => {
  it('bez týmů je každý s každým ve válce a nikdo sám se sebou', () => {
    const s = freeGame()
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) expect(hostile(s, a, b)).toBe(a !== b)
    expect(s.pacts.map((p) => [p.a, p.b])).toEqual([[0, 1], [0, 2], [1, 2], [0, 3], [1, 3], [2, 3]])
  })

  it('stejný tým začíná spojený na sousedních základnách, kdo tým nemá, je sám', () => {
    const s = createMatch(settings({ teams: [1, 2, 1, null] }))
    expect(allied(s, 0, 2)).toBe(true)
    for (const [a, b] of [[0, 1], [0, 3], [1, 2], [1, 3], [2, 3]]) expect(hostile(s, a, b)).toBe(true)
    const [home, , mate] = s.map.starts
    expect(home.x === mate.x || home.y === mate.y).toBe(true) // ne v protějším rohu
    const hall = (p: number): Entity => s.entities.find((e) => e.owner === p && e.kind === 'townCenter')!
    expect(s.map.starts.map(({ x, y }) => [x, y])).toEqual([0, 1, 2, 3].map((p) => [hall(p).x, hall(p).y]))
  })

  it('v zamčené hře příkaz nic nezmění', () => {
    const s = createMatch(settings({ teams: [1, 1, 2, 2] }))
    const before = structuredClone([s.pacts, s.offers])
    for (const act of ['offer', 'accept', 'decline', 'cancel'] as const) for (const to of [1, 2]) deal(s, 0, to, act)
    expect([s.pacts, s.offers]).toEqual(before)
    expect(offerBlock(s, 0, 2)).toBe('locked')
  })

  it('náhodné příkazy nechají vztahy souměrné a zápas pokaždé doběhne stejně', () => {
    const play = (seed: number): GameState => {
      const s = freeGame()
      const rng = new RNG(seed)
      const acts = ['offer', 'accept', 'decline', 'cancel'] as const
      for (let i = 0; i < 4000 && !s.over; i++) {
        if (rng.chance(0.2)) deal(s, rng.int(-1, 4), rng.int(-1, 4), acts[rng.int(0, 3)])
        step(s, 0.05)
        for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) expect(hostile(s, a, b)).toBe(hostile(s, b, a))
      }
      return s
    }
    for (const seed of [1, 2, 3]) expect(play(seed)).toEqual(play(seed))
  })
})

describe('jednání', () => {
  it('spojenectví vznikne až souhlasem obou', () => {
    const s = freeGame()
    deal(s, 0, 1, 'offer')
    expect(hostile(s, 0, 1)).toBe(true)
    expect(s.news.at(-1)).toMatchObject({ kind: 'offer', player: 0, other: 1, to: [0, 1] })
    deal(s, 2, 0, 'accept') // cizí souhlas nic neznamená
    deal(s, 1, 0, 'accept')
    expect([allied(s, 0, 1), s.offers]).toEqual([true, []])
    expect(allied(s, 0, 2)).toBe(false)
  })

  it('dvě nabídky proti sobě platí jako přijetí, stažená se přijmout nedá', () => {
    const s = freeGame()
    deal(s, 0, 1, 'offer')
    deal(s, 1, 0, 'offer')
    expect(allied(s, 0, 1)).toBe(true)
    deal(s, 2, 3, 'offer')
    deal(s, 2, 3, 'cancel')
    deal(s, 3, 2, 'accept')
    expect(allied(s, 2, 3)).toBe(false)
  })

  it('nabídka propadne za 30 s, odmítnutou jde zopakovat za minutu', () => {
    const s = freeGame()
    deal(s, 0, 1, 'offer')
    run(s, 29.9)
    expect(offerBlock(s, 0, 1)).toBe('waiting')
    run(s, 0.2)
    expect(s.news.at(-1)).toMatchObject({ kind: 'expired', player: 1, other: 0, to: [0] })
    expect(offerBlock(s, 0, 1)).toBe(null)
    deal(s, 0, 1, 'offer')
    deal(s, 1, 0, 'decline')
    expect(offerBlock(s, 0, 1)).toBe('refused')
    expect(offerBlock(s, 1, 0)).toBe(null) // druhá strana si to může rozmyslet
    run(s, 59.9)
    expect(offerBlock(s, 0, 1)).toBe('refused')
    run(s, 0.2)
    expect(offerBlock(s, 0, 1)).toBe(null)
  })

  it('zrušení spojenectví dá 45 s výpovědi, po začátku války jde nová dohoda až za dvě minuty', () => {
    const s = freeGame()
    befriend(s, 0, 1)
    deal(s, 1, 0, 'cancel')
    expect(s.news.at(-1)).toMatchObject({ kind: 'ending', player: 1, other: 0 })
    run(s, 44.95)
    expect([hostile(s, 0, 1), allied(s, 0, 1)]).toEqual([false, false])
    run(s, 0.05)
    expect(hostile(s, 0, 1)).toBe(true)
    expect(s.news.at(-1)).toMatchObject({ kind: 'war', player: 1, other: 0 })
    run(s, 119.9)
    expect(offerBlock(s, 0, 1)).toBe('war')
    run(s, 0.2)
    expect(offerBlock(s, 0, 1)).toBe(null)
  })

  it('nabídka z výpovědi začátkem války padá, ať nejde válku hned zastavit', () => {
    const s = freeGame()
    befriend(s, 0, 1)
    deal(s, 1, 0, 'cancel')
    run(s, 44)
    deal(s, 1, 0, 'offer')
    run(s, 2)
    deal(s, 0, 1, 'accept')
    expect([hostile(s, 0, 1), s.offers]).toEqual([true, []])
  })

  it('nabízet a stahovat pořád dokola soupeře nezahltí zprávami', () => {
    const s = freeGame()
    for (let i = 0; i < 10; i++) {
      deal(s, 0, 1, 'offer')
      deal(s, 0, 1, 'cancel')
    }
    deal(s, 0, 1, 'offer')
    expect(heard(s)).toEqual(['offer'])
    expect(s.offers).toHaveLength(1)
  })

  it('výpověď jde přerušit novou dohodou, dvojí zrušení ji neprodlouží', () => {
    const s = freeGame()
    befriend(s, 0, 1)
    deal(s, 0, 1, 'cancel')
    const { until } = pactOf(s, 0, 1)!
    run(s, 10)
    deal(s, 1, 0, 'cancel')
    expect(pactOf(s, 0, 1)!.until).toBe(until)
    befriend(s, 0, 1)
    run(s, 60)
    expect(allied(s, 0, 1)).toBe(true)
  })

  it('s vypadlým se nejedná a jeho nabídky zmizí', () => {
    const s = freeGame()
    deal(s, 0, 1, 'offer')
    applyCommand(s, { type: 'resign', player: 0 })
    step(s, 0.05)
    deal(s, 1, 0, 'accept')
    expect([s.offers, relation(s, 0, 1)]).toEqual([[], 'war'])
  })
})

describe('spojenci na sebe neútočí', () => {
  const duel = (s: GameState): Entity[] => [0, 1].flatMap((o) => Array.from({ length: 6 }, (_, i) => spawn(s, o, i % 2 ? 'archer' : 'soldier', 18 + o * 3, 16 + i)))

  it('dohoda uprostřed bitvy ji do kroku zastaví, po výpovědi se zase rozhoří', () => {
    const s = freeGame()
    const all = duel(s)
    for (const e of all) e.hp = e.maxHp = 500
    run(s, 4)
    expect(all.every((e) => e.target !== null)).toBe(true)
    befriend(s, 0, 1)
    run(s, 0.05)
    expect(all.filter((e) => e.target !== null)).toEqual([])
    const hp = all.map((e) => e.hp)
    run(s, 60)
    expect(all.map((e) => e.hp)).toEqual(hp)
    deal(s, 0, 1, 'cancel')
    run(s, 44.95)
    expect(all.map((e) => e.hp)).toEqual(hp)
    run(s, 1)
    expect(all.some((e) => e.target !== null)).toBe(true)
  })

  it('letící šíp po dohodě nezraní', () => {
    const s = freeGame()
    const [a, b] = [spawn(s, 0, 'archer', 15, 20), spawn(s, 1, 'villager', 18, 20)]
    applyCommand(s, { type: 'attack', ids: [a.id], targetId: b.id })
    for (let i = 0; i < 60 && !s.shots.length; i++) step(s, 0.05)
    expect(s.shots.length).toBe(1)
    befriend(s, 0, 1)
    run(s, 3)
    expect(b.hp).toBe(b.maxHp)
  })

  it('kámen spojence zraní stejně jako vlastní, sám od sebe ale do něj nikdo nestřílí', () => {
    const s = freeGame()
    const stones = spawn(s, 0, 'mangonel', 15, 20)
    const foe = spawn(s, 2, 'house', 21, 20)
    const mate = spawn(s, 1, 'knight', 21, 18)
    befriend(s, 0, 1)
    applyCommand(s, { type: 'attack', ids: [stones.id], targetId: foe.id })
    run(s, 8)
    expect(mate.hp).toBeLessThan(mate.maxHp)
    expect(s.tallies[0].killValue).toBe(0)
  })

  it('věže, hrady, rozkaz k útoku ani mnich spojenci neublíží, léčit smí', () => {
    const s = freeGame()
    befriend(s, 0, 1)
    spawn(s, 0, 'watchTower', 20, 20)
    const [monk, knight, mate] = [spawn(s, 0, 'monk', 18, 18), spawn(s, 0, 'knight', 17, 18), spawn(s, 1, 'knight', 19, 18)]
    for (const e of [monk, knight]) {
      applyCommand(s, { type: 'attack', ids: [e.id], targetId: mate.id })
      expect(e.target).toBe(null)
    }
    mate.hp = 50
    run(s, 25)
    expect([mate.owner, mate.hp]).toEqual([1, mate.maxHp])
  })

  /** Čím vším se dá útočit. Kameny jsou zvlášť, ty zraní i vlastní. */
  const FIGHTERS: EntityKind[] = ['soldier', 'archer', 'knight', 'scoutCavalry', 'batteringRam', 'scorpion', 'monk', 'watchTower', 'castle', 'townCenter', 'villager']

  it('v promíchaném davu dvou spojenců si za minutu nikdo nic neudělá', () => {
    for (const seed of [1, 2, 3, 4]) {
      const s = freeGame(3)
      befriend(s, 0, 1)
      const rng = new RNG(seed)
      const crowd = Array.from({ length: 40 }, () => {
        const kind = FIGHTERS[rng.int(0, FIGHTERS.length - 1)]
        return spawn(s, rng.int(0, 1), kind, rng.int(10, 29), rng.int(10, 29))
      })
      const units = crowd.filter((e) => e.radius === 0)
      for (let i = 0; i < 60; i++) {
        const e = units[rng.int(0, units.length - 1)]
        const o = crowd[rng.int(0, crowd.length - 1)]
        applyCommand(s, { type: 'attack', ids: [e.id], targetId: o.id })
        applyCommand(s, { type: 'attackMove', ids: [units[rng.int(0, units.length - 1)].id], tx: rng.int(8, 30), ty: rng.int(8, 30) })
        run(s, 1)
      }
      expect(crowd.filter((e) => e.hp < e.maxHp).map((e) => e.kind)).toEqual([])
      expect(crowd.map((e) => e.hurtBy)).toEqual(crowd.map(() => -1))
    }
  })
})

describe('pomoc spojenci', () => {
  it('nečinní vojáci přijdou bránit i spojence, do sporu dvou svých spojenců nezasáhnou', () => {
    const s = freeGame()
    befriend(s, 0, 1)
    const [guard, victim, foe] = [spawn(s, 0, 'knight', 12, 20), spawn(s, 1, 'villager', 20, 20), spawn(s, 2, 'soldier', 22, 20)]
    victim.hp = victim.maxHp = 500
    applyCommand(s, { type: 'attack', ids: [foe.id], targetId: victim.id })
    run(s, 2)
    expect(guard.target).toBe(foe.id)
    befriend(s, 0, 2)
    run(s, 2)
    expect(victim.hp).toBeLessThan(500)
    expect(guard.target).toBe(null)
  })

  it('branou projde spojenec, nepřítel ne, a po začátku války se zavře i jemu', () => {
    const s = freeGame(3)
    for (let y = 0; y < 40; y++) spawn(s, 0, y === 20 ? 'gate' : 'stoneWall', 20, y)
    const [mate, foe] = [spawn(s, 1, 'knight', 15, 20), spawn(s, 2, 'knight', 15, 22)]
    befriend(s, 0, 1)
    for (const e of [mate, foe]) applyCommand(s, { type: 'move', ids: [e.id], tx: 30, ty: 20 })
    run(s, 12)
    expect([mate.x > 20, foe.x < 20]).toEqual([true, true])
    deal(s, 0, 1, 'cancel')
    run(s, 44)
    applyCommand(s, { type: 'move', ids: [mate.id], tx: 21, ty: 20 })
    run(s, 20)
    expect(walkable(groundOf(s.map, 1), 20, 20)).toBe(false)
    applyCommand(s, { type: 'move', ids: [mate.id], tx: 10, ty: 20 })
    run(s, 10)
    expect(mate.x).toBeGreaterThan(20)
  })

  it('spojenci opravím budovu na svoje náklady, stavět za něj nejde', () => {
    const s = freeGame()
    befriend(s, 0, 1)
    const [worker, house, site] = [spawn(s, 0, 'villager', 14, 20), spawn(s, 1, 'house', 16, 20), spawn(s, 1, 'house', 16, 26, 20)]
    house.hp = 100
    const [mine, theirs] = [s.players[0].wood, s.players[1].wood]
    applyCommand(s, { type: 'assist', ids: [worker.id], buildingId: site.id })
    expect(worker.task).toBe('idle')
    applyCommand(s, { type: 'assist', ids: [worker.id], buildingId: house.id })
    run(s, 10)
    expect(house.hp).toBeGreaterThan(100)
    expect(s.players[0].wood).toBeLessThan(mine)
    expect(s.players[1].wood).toBe(theirs)
    deal(s, 1, 0, 'cancel')
    run(s, 0.1)
    expect(worker.task).toBe('idle')
  })

  it('surovinu pošle jen spojenci, jen s tržištěm a s poplatkem 30 %', () => {
    const s = freeGame()
    const give = (to: number, amount: number): void => applyCommand(s, { type: 'gift', player: 0, to, goods: 'wood', amount })
    const wood = (): number[] => [s.players[0].wood, s.players[1].wood]
    Object.assign(s.players[0], { wood: 1000 })
    befriend(s, 0, 1)
    give(1, 100)
    expect(wood()).toEqual([1000, 200])
    spawn(s, 0, 'market', 20, 20)
    give(2, 100)
    give(0, 100)
    give(1, -500)
    expect(wood()).toEqual([1000, 200])
    give(1, 100)
    give(1, 500)
    give(1, 500) // už nemá dost
    expect(wood()).toEqual([220, 800])
    expect([s.tallies[0].sent, s.tallies[1].received]).toEqual([600, 600])
  })
})

describe('vítězství', () => {
  it('spojenci vyhrají spolu, když padne poslední nepřítel', () => {
    const s = freeGame(3)
    befriend(s, 0, 1)
    fall(s, 2)
    run(s, 0.1)
    expect(s).toMatchObject({ over: true, winners: [0, 1], truce: false })
  })

  it('nestačí, že každý má nějakého spojence', () => {
    const s = freeGame(4)
    befriend(s, 0, 1)
    befriend(s, 1, 2)
    fall(s, 3)
    run(s, 0.1)
    expect(s.over).toBe(false)
  })

  it('výpověď se počítá jako válka', () => {
    const s = freeGame(3)
    befriend(s, 0, 1)
    deal(s, 0, 1, 'cancel')
    fall(s, 2)
    run(s, 50)
    expect([s.over, hostile(s, 0, 1)]).toEqual([false, true])
    fall(s, 1)
    run(s, 0.1)
    expect([s.over, s.winners]).toEqual([true, [0]])
  })

  it('podpis, po kterém nezbude nepřítel, je smír bez vítěze', () => {
    const s = freeGame(2)
    befriend(s, 0, 1)
    expect(s).toMatchObject({ over: true, winners: [], truce: true })
    expect(s.summary!.players).toHaveLength(2)
  })

  it('jen jeden vítěz: poslední spojenci dostanou výpověď a smír nejde', () => {
    const s = freeGame(3)
    s.victory = 'single'
    befriend(s, 0, 1)
    fall(s, 2)
    run(s, 0.1)
    expect([s.over, relation(s, 0, 1)]).toEqual([false, 'ending'])
    expect(heard(s)).toContain('dissolved')
    befriend(s, 0, 1)
    expect([s.over, offerBlock(s, 0, 1)]).toEqual([false, 'last'])
    run(s, 45)
    expect(hostile(s, 0, 1)).toBe(true)
  })

  it('v zamčeném týmu vyhrává i ten, kdo už padl', () => {
    const s = createMatch(settings({ teams: [1, 1, 2, 2] }))
    fall(s, 0)
    run(s, 0.1)
    expect(s.over).toBe(false)
    fall(s, 2)
    fall(s, 3)
    run(s, 0.1)
    expect([s.over, s.winners]).toEqual([true, [0, 1]])
  })

  it('když padnou všichni naráz, je to remíza', () => {
    const s = freeGame(3)
    for (const p of [0, 1, 2]) fall(s, p)
    run(s, 0.1)
    expect(s).toMatchObject({ over: true, winners: [], truce: false })
  })

  it('div vyhraje i spojencům', () => {
    const s = freeGame(4)
    s.wonders = true
    befriend(s, 0, 1)
    befriend(s, 0, 2) // 1 a 2 spolu válčí dál
    spawn(s, 0, 'wonder', 20, 20)
    run(s, 300.2)
    expect([s.over, s.winners]).toEqual([true, [0, 1, 2]])
  })

  it('ať se spojenci přeskupují jakkoli, po vyřazování zápas vždycky skončí', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = freeGame(4)
      if (seed % 3 === 0) s.victory = 'single'
      const rng = new RNG(seed)
      const order = [0, 1, 2, 3].sort(() => rng.next() - 0.5).slice(0, 3)
      for (const loser of order) {
        for (let i = 0; i < 6 && !s.over; i++) befriend(s, rng.int(0, 3), rng.int(0, 3))
        run(s, 1)
        if (rng.chance(0.5)) fall(s, loser)
        else applyCommand(s, { type: 'resign', player: loser })
        run(s, 1)
      }
      expect(s.over, `semínko ${seed}`).toBe(true)
      if (s.victory === 'single') expect(s.winners.length).toBeLessThanOrEqual(1)
      expect(s.truce ? s.winners.length : 0).toBe(0)
    }
  })
})

describe('počítač odpovídá na nabídky', () => {
  const bots = (n: number, humans: number[]): MatchSettings => {
    const m = settings({ diplomacy: 'free' }, n)
    m.players.forEach((p, i) => (p.bot = humans.includes(i) ? null : 'medium'))
    return m
  }
  const later = (s: GameState): void => void (s.tick = 200 * 20)

  it('přijme jen proti silnějšímu společnému nepříteli', () => {
    const s = freeGame(3)
    const m = bots(3, [0])
    later(s)
    expect(wantsTreaty(s, m, 1, 0)).toBe(true)
    for (let i = 0; i < 5; i++) spawn(s, 1, 'knight', 10 + i, 20)
    expect(wantsTreaty(s, m, 1, 0)).toBe(false) // nikdo není silnější než on
    for (let i = 0; i < 9; i++) spawn(s, 2, 'knight', 10 + i, 25)
    for (let i = 0; i < 4; i++) spawn(s, 0, 'knight', 10 + i, 30)
    expect(wantsTreaty(s, m, 1, 0)).toBe(true)
    pactOf(s, 0, 1)!.broke = 0
    expect(wantsTreaty(s, m, 1, 0)).toBe(false)
  })

  it('první tři minuty odmítá, smír chce jen slabší a dva počítače se nespojí proti jednomu člověku', () => {
    const s = freeGame(3)
    expect(wantsTreaty(s, bots(3, [0]), 1, 0)).toBe(false)
    later(s)
    expect(wantsTreaty(s, bots(3, [0]), 1, 2)).toBe(false)
    const two = freeGame(2)
    later(two)
    expect(wantsTreaty(two, bots(2, [0]), 1, 0)).toBe(false)
    for (let i = 0; i < 9; i++) spawn(two, 0, 'knight', 10 + i, 25)
    expect(wantsTreaty(two, bots(2, [0]), 1, 0)).toBe(true)
  })

  it('cizí sílu odhaduje jen z toho, co ví: skryté vojsko odpověď nezmění', () => {
    const hidden = (knights: number): GameState => {
      const s = freeGame(3)
      later(s)
      startFog(s, 'hidden')
      for (let i = 0; i < knights; i++) spawn(s, 0, 'knight', 4 + (i % 4), 8 + (i >> 2))
      return s
    }
    const [none, many] = [hidden(0), hidden(30)]
    expect(strengthOf(many, 1, 0)).toBe(strengthOf(none, 1, 0))
    expect(strengthOf(none, 1, 0)).toBeGreaterThan(0) // počítá s obvyklým vojskem
    expect(strengthOf(many, 0, 0)).toBeGreaterThan(strengthOf(none, 0, 0)) // vlastní zná celé
    for (let i = 0; i < 30; i++) spawn(many, 0, 'knight', 30 + (i % 6), 8 + Math.floor(i / 6))
    expect(strengthOf(many, 1, 0)).toBeGreaterThan(strengthOf(none, 1, 0)) // tyhle vidí
  })

  it('odpoví za dvě až pět sekund', () => {
    const s = freeGame(3)
    later(s)
    deal(s, 0, 1, 'offer')
    const made = s.tick
    while (relation(s, 0, 1) === 'war' && s.tick < made + 200) {
      answerOffers(s, bots(3, [0]))
      step(s, 0.05)
    }
    expect(allied(s, 0, 1)).toBe(true)
    expect(s.tick - made).toBeGreaterThanOrEqual(40)
    expect(s.tick - made).toBeLessThanOrEqual(101)
  })
})

it('dvouhráčový stav bez pravidel se chová jako dřív: válka a jeden vítěz', () => {
  const s = emptyGame()
  spawn(s, 0, 'townCenter', 5, 5)
  const tc = spawn(s, 1, 'townCenter', 15, 15)
  tc.hp = 0
  run(s, 0.1)
  expect([s.over, s.winners]).toEqual([true, [0]])
})
