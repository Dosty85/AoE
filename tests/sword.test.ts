import { describe, expect, it } from 'vitest'
import { SIM_HZ } from '@shared/constants'
import { SWORD } from '@shared/data/nature'
import { UNITS, UNIT_KINDS } from '@shared/data/units'
import { MatchSettings, defaultSettings } from '@shared/match'
import { Site, sitesFor } from '@shared/sim/legends/sites'
import { facing } from '@shared/sim/activity'
import { drawSword } from '@shared/sim/legends/sword'
import { roll } from '@shared/sim/rng'
import { startNature } from '@shared/sim/nature'
import { Entity, GameState, NewsKind, UnitKind, createState, spawn } from '@shared/sim/state'
import { Command, applyCommand } from '@shared/sim/step'
import { visitBlock } from '@shared/sim/visit'
import { removeDead } from '@shared/sim/combat'
import { convertible } from '@shared/sim/monk'
import { gainTech } from '@shared/sim/research'
import { landShots, launch, smash } from '@shared/sim/shots'
import { defFor } from '@shared/sim/stats'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import type { TechId } from '@shared/data/techs'
import { hoverOnTile, resolveOrder } from '../client/src/input/orders'
import { routes } from '../client/src/input/route'
import { cursorCss, cursorFor } from '../client/src/ui/cursor'
import { siteHint } from '../client/src/ui/names'
import { newsText } from '../client/src/ui/newsText'
import { unitInfo } from '../client/src/ui/selectionInfo'
import { befriend, emptyGame, flood, foggyGame, freeGame, run } from './helpers'

const settings = (over: Partial<MatchSettings> = {}): MatchSettings => defaultSettings({ legends: true, ...over })

/** Zapne legendy a doprostřed postaví kámen s mečem. */
function withSword(s: GameState, at = { x: 20, y: 20 }): Site {
  startNature(s, settings(), 1)
  const site: Site = { id: s.nextId++, kind: 'sword', ...at, radius: 1, readyAt: 0, tries: {} }
  s.nature!.sites = [site]
  return site
}
const visit = (e: Entity | Entity[], site: Site): Command => ({ type: 'visit', ids: [e].flat().map((o) => o.id), targetId: site.id })
/** Voják hned u kamene. */
const beside = (s: GameState, owner = 0, kind: UnitKind = 'soldier'): Entity => spawn(s, owner, kind, 21, 20)
/** Ať příští pokus vyjde, nebo ne. */
function luck(s: GameState, wins: boolean): void {
  const rolls = (rng: number): number => {
    const gen = { rng }
    return roll(gen)
  }
  let rng = s.nature!.luck.rng
  while (rolls(rng) < SWORD.chance !== wins) rng++
  s.nature!.luck.rng = rng
}

describe('pokus', () => {
  it('zkouší jen pěší voják, zblízka i střelec', () => {
    const s = emptyGame(40)
    const site = withSword(s)
    const may = UNIT_KINDS.filter((k) => visitBlock(s, 0, site.id, undefined, spawn(s, 0, k, 5, 5)) === null)
    expect(may).toEqual(expect.arrayContaining(['soldier', 'champion', 'pikeman', 'archer', 'longbowman', 'handCannoneer', 'throwingAxeman', 'eagleScout']))
    for (const k of may) expect(UNITS[k].classes.some((c) => ['cavalry', 'camel', 'siege', 'ship', 'villager', 'monk', 'mountedArcher'].includes(c)), k).toBe(false)
    for (const k of ['villager', 'monk', 'knight', 'cavalryArcher', 'mangonel', 'galley', 'golem'] as const) {
      expect(visitBlock(s, 0, site.id, undefined, spawn(s, 0, k, 5, 5)), k).toBe('wrongUnit')
    }
  })
})

describe('jak dlouho a jak často', () => {
  it('táhne 5 s v kuse, stojí přitom u kamene a dívá se na něj', () => {
    const s = freeGame(2)
    const site = withSword(s)
    luck(s, true)
    const man = spawn(s, 0, 'soldier', 26, 20)
    applyCommand(s, visit(man, site))
    let from = 0
    for (let t = 0; t < 400 && !man.hero; t++) {
      run(s, 0.05)
      if (man.act === 'pull') {
        from ||= s.tick
        expect(Math.hypot(man.x - site.x, man.y - site.y)).toBeLessThanOrEqual(SWORD.reach)
        expect(man).toMatchObject({ task: 'visit', path: [], face: facing(site.x - man.x, site.y - man.y) })
      }
    }
    expect(man).toMatchObject({ hero: true, task: 'idle' })
    expect(s.tick - from).toBe(SWORD.takes * SIM_HZ)
  })

  it('rozkaz i boj pokus zruší a ten se nepočítá', () => {
    for (const breaks of ['stop', 'fight'] as const) {
      const s = freeGame(2)
      const site = withSword(s)
      const man = beside(s)
      applyCommand(s, visit(man, site))
      run(s, 4.8)
      if (breaks === 'stop') applyCommand(s, { type: 'stop', ids: [man.id] })
      else applyCommand(s, { type: 'attack', ids: [spawn(s, 1, 'soldier', 22, 20).id], targetId: man.id })
      run(s, 1)
      expect(man.tried, breaks).toBeUndefined()
      expect(visitBlock(s, 0, site.id, undefined, breaks === 'stop' ? man : beside(s)), breaks).toBeNull()
      if (breaks === 'fight') continue
      applyCommand(s, visit(man, site)) // a začíná se od začátku
      run(s, 4.8)
      expect(man.tried).toBeUndefined()
      run(s, 0.4)
      expect(man.tried).toBe(true)
    }
  })

  it('po boji táhne znovu od začátku', () => {
    const s = freeGame(2)
    const site = withSword(s)
    const man = beside(s, 0, 'champion')
    applyCommand(s, visit(man, site))
    run(s, 4)
    const foe = spawn(s, 1, 'villager', 22, 20)
    applyCommand(s, { type: 'attack', ids: [foe.id], targetId: man.id })
    while (s.entities.includes(foe)) run(s, 0.05)
    run(s, 4)
    expect(man.tried).toBeUndefined()
    run(s, 2)
    expect(man.tried).toBe(true)
  })

  it('každý jednou, hráč jednou za minutu od konce pokusu', () => {
    const s = freeGame(2)
    const site = withSword(s)
    luck(s, false)
    const [man, next, foe] = [beside(s), beside(s), beside(s, 1)]
    applyCommand(s, visit(man, site))
    run(s, 5.2)
    expect(man).toMatchObject({ tried: true, hero: false, task: 'idle' })
    expect(visitBlock(s, 0, site.id, undefined, man)).toBe('tried')
    expect(visitBlock(s, 0, site.id, undefined, next)).toBe('waiting')
    expect(visitBlock(s, 1, site.id, undefined, foe)).toBeNull() // jiný hráč smí hned
    run(s, SWORD.every - 0.5)
    expect(visitBlock(s, 0, site.id, undefined, next)).toBe('waiting')
    run(s, 0.5)
    expect(visitBlock(s, 0, site.id, undefined, next)).toBeNull()
    expect(visitBlock(s, 0, site.id, undefined, man)).toBe('tried')
  })

  it('u kamene táhne vždycky jen jeden, i z celé skupiny a cizích', () => {
    const s = freeGame(3)
    befriend(s, 0, 1) // ať se tam nepoperou
    const site = withSword(s)
    luck(s, false)
    const men = Array.from({ length: 12 }, (_, i) => spawn(s, i % 2, 'soldier', 24 + (i % 4), 18 + Math.floor(i / 4)))
    for (const owner of [0, 1]) applyCommand(s, visit(men.filter((e) => e.owner === owner), site))
    for (let t = 0; t < 300; t++) {
      run(s, 0.05)
      expect(men.filter((e) => e.act === 'pull').length).toBeLessThanOrEqual(1)
    }
    // druhý hráč počkal, až bude volno
    expect(men.filter((e) => e.tried).map((e) => e.owner).sort()).toEqual([0, 1])
    expect(men.every((e) => e.task === 'idle')).toBe(true)
  })

  it('kdo k meči jde a uvidí, že je pryč, zastaví se; druhý příkaz ke kameni pokus nepřeruší', () => {
    const s = freeGame(2)
    const site = withSword(s)
    const [walker, man] = [spawn(s, 0, 'soldier', 37, 20), beside(s)]
    applyCommand(s, visit([walker, man], site))
    run(s, 3)
    const { since } = site.pull!
    applyCommand(s, visit(man, site))
    run(s, 1)
    expect(site.pull).toMatchObject({ by: man.id, since })
    luck(s, true)
    drawSword(s, man, site)
    run(s, 0.1)
    expect(walker).toMatchObject({ task: 'idle', path: [], hero: false })
    expect(walker.x).toBeGreaterThan(23)
  })

  it('z 2000 pokusů se povede 6 až 10 %', () => {
    const s = freeGame(2)
    const site = withSword(s)
    let won = 0
    for (let i = 0; i < 2000; i++) {
      const man = beside(s)
      drawSword(s, man, site)
      if (man.hero) won++
      delete site.taken
    }
    expect(won / 2000).toBeGreaterThan(0.06)
    expect(won / 2000).toBeLessThan(0.1)
  })
})

/** Voják, kterému se to povedlo. */
function makeHero(s: GameState, site: Site, owner = 0, kind: UnitKind = 'soldier'): Entity {
  const man = beside(s, owner, kind)
  luck(s, true)
  drawSword(s, man, site)
  return man
}
const news = (s: GameState, legend = 'sword') => s.news.filter((n) => n.legend === legend).map(({ kind, player, to, x }) => ({ kind, player, to, placed: x !== undefined }))

describe('hrdina', () => {
  it('má o polovinu víc zdraví a útoku, zraněný dostane stejný kus a každý má jméno', () => {
    const s = freeGame(2)
    const site = withSword(s)
    const man = beside(s)
    const { hp, attack } = UNITS.soldier
    man.hp = 10
    luck(s, true)
    drawSword(s, man, site)
    expect(man).toMatchObject({ hero: true, maxHp: hp * 1.5, hp: 10 + hp * 0.5 })
    expect(SWORD.names).toContain(man.heroName)
    expect(defFor(s, man).attack!.damage).toBe(attack!.damage * 1.5)
    expect(defFor(s, beside(s)).attack!.damage).toBe(attack!.damage)
    expect(site).toMatchObject({ taken: true, unit: man.id })
  })

  it('opravdu víc ubere, zblízka i střelou, která trefí jiného', () => {
    const s = freeGame(2)
    const site = withSword(s)
    const bare = { x: 30, y: 30 }
    const loss = (kind: UnitKind, hero: boolean, stray: boolean): number => {
      const foe = Object.assign(spawn(s, 1, 'villager', bare.x, bare.y), { hp: 500, maxHp: 500 })
      const man = hero ? makeHero(s, site, 0, kind) : beside(s, 0, kind)
      const attack = defFor(s, man).attack!
      const hurt = (_: GameState, o: Entity, n: number): void => void (o.hp -= n)
      if (kind === 'soldier') smash(s, man, foe, attack, hurt)
      else {
        launch(s, man, foe, attack)
        const shot = s.shots.at(-1)!
        Object.assign(shot, { to: { ...bare }, land: s.tick, ...(stray && { target: man.id }) })
        landShots(s, hurt)
      }
      const lost = 500 - foe.hp
      foe.hp = 0
      man.hp = 0
      removeDead(s)
      return lost
    }
    for (const [kind, stray] of [['soldier', false], ['archer', false], ['archer', true]] as const) {
      const { damage, type } = UNITS[kind].attack!
      const armour = UNITS.villager.armour[type]
      expect(loss(kind, false, stray), kind).toBeCloseTo(damage - armour)
      expect(loss(kind, true, stray), kind).toBeCloseTo(damage * 1.5 - armour)
    }
  })

  it('vylepšení linie i další výzkum mu bonus nechá a nesečte ho dvakrát', () => {
    const s = freeGame(2)
    const man = makeHero(s, withSword(s))
    for (const id of ['up:manAtArms', 'up:longSwordsman', 'forging'] as TechId[]) gainTech(s, s.players[0], id)
    const plain = spawn(s, 0, 'longSwordsman', 5, 20)
    expect(man.kind).toBe('longSwordsman')
    expect(man).toMatchObject({ hero: true, maxHp: Math.round(plain.maxHp * 1.5), hp: Math.round(plain.maxHp * 1.5) })
    expect(defFor(s, man).attack!.damage).toBe(defFor(s, plain).attack!.damage * 1.5)
  })

  it('mnich ho nepřetáhne, vyléčit a schovat jde', () => {
    const s = freeGame(2)
    const man = makeHero(s, withSword(s))
    expect(convertible(man)).toBe(false)
    expect(convertible(beside(s))).toBe(true)
    const enemy = spawn(s, 1, 'monk', 25, 20)
    applyCommand(s, { type: 'attack', ids: [enemy.id], targetId: man.id })
    run(s, 15)
    expect(man.owner).toBe(0)
    man.hp = 20
    applyCommand(s, { type: 'assist', ids: [spawn(s, 0, 'monk', man.x - 1, man.y).id], buildingId: man.id })
    run(s, 5)
    expect(man.hp).toBeGreaterThan(20)
    const tower = spawn(s, 0, 'watchTower', Math.round(man.x), Math.round(man.y) + 4)
    applyCommand(s, { type: 'garrison', ids: [man.id], targetId: tower.id })
    run(s, 5)
    expect(tower.garrison).toEqual([man])
    applyCommand(s, { type: 'ungarrison', id: tower.id })
    run(s, 0.1)
    expect(man).toMatchObject({ hero: true, maxHp: UNITS.soldier.hp * 1.5 })
    expect(s.nature!.sites[0].taken).toBe(true) // ani schovaný meč nevrátil
  })
})

describe('návrat meče', () => {
  const ends: Record<string, (s: GameState, man: Entity) => void> = {
    padl: (_, man) => (man.hp = 0),
    rozpuštěný: (s, man) => applyCommand(s, { type: 'demolish', id: man.id }),
    'hráč se vzdal': (s) => applyCommand(s, { type: 'resign', player: 0 }),
    'hráč se vzdal se schovaným': (s, man) => {
      const tower = spawn(s, 0, 'watchTower', 22, 22)
      applyCommand(s, { type: 'garrison', ids: [man.id], targetId: tower.id })
      run(s, 3)
      expect(tower.garrison).toEqual([man])
      applyCommand(s, { type: 'resign', player: 0 })
    },
    'utopil se s lodí': (s, man) => {
      const ship = spawn(s, 0, 'transportShip', 10, 10)
      s.entities = s.entities.filter((e) => e !== man)
      ship.garrison = [man]
      ship.hp = 0
    },
  }
  for (const [how, end] of Object.entries(ends)) {
    it(`${how}: meč jde hned znovu vytáhnout, kdo to zkusil, už nesmí`, () => {
      const s = freeGame(3)
      const site = withSword(s)
      const old = beside(s, 1)
      old.tried = true
      const man = makeHero(s, site)
      expect(visitBlock(s, 1, site.id, undefined, beside(s, 1))).toBe('gone')
      end(s, man)
      run(s, 0.15)
      expect(site.taken).toBeUndefined()
      expect(site.unit).toBeUndefined()
      expect(visitBlock(s, 1, site.id, undefined, beside(s, 1))).toBeNull()
      expect(visitBlock(s, 1, site.id, undefined, old)).toBe('tried')
    })
  }
})

describe('fronta u kamene', () => {
  it('i nejvzdálenější ze čtyřiceti stojících kolem kamene se dostane na řadu', () => {
    for (const n of [20, 40]) {
      const s = freeGame(2)
      const site = withSword(s)
      const men = Array.from({ length: n }, () => spawn(s, 0, 'soldier', 28, 20))
      applyCommand(s, { type: 'move', ids: men.map((e) => e.id), tx: 20, ty: 20 })
      run(s, 20)
      const away = (e: Entity): number => Math.hypot(e.x - site.x, e.y - site.y)
      const far = men.reduce((a, b) => (away(b) > away(a) ? b : a))
      expect(away(far)).toBeGreaterThan(SWORD.reach)
      applyCommand(s, visit(far, site))
      run(s, 12)
      expect(far.tried, `${n}`).toBe(true)
    }
  })

  it('kam se dojít nedá, tam se nejde', () => {
    const s = freeGame(2)
    const site = withSword(s)
    flood(s.map, 16, 16, 24, 24)
    flood(s.map, 19, 19, 21, 21, 'grass')
    const man = spawn(s, 0, 'soldier', 28, 20)
    applyCommand(s, visit(man, site))
    run(s, 0.5)
    expect(man).toMatchObject({ x: 28, y: 20, task: 'idle', path: [] })
  })

  /** Cizí voják táhne a můj k tomu dojde. */
  function queue(): { s: GameState; site: Site; foe: Entity; man: Entity } {
    const s = freeGame(3)
    befriend(s, 0, 1)
    const site = withSword(s)
    luck(s, false)
    const [man, foe] = [spawn(s, 0, 'soldier', 23, 20), beside(s, 1)]
    applyCommand(s, visit(man, site))
    applyCommand(s, visit(foe, site))
    run(s, 3)
    expect(foe.act).toBe('pull')
    expect(man).toMatchObject({ task: 'visit', act: 'idle', path: [] })
    return { s, site, foe, man }
  }

  it('kdo přijde, když táhne jiný, počká a pak to zkusí', () => {
    const { s, foe, man } = queue()
    run(s, 2.5)
    expect(foe.tried).toBe(true)
    expect(man.act).toBe('pull')
    run(s, 5)
    expect(man).toMatchObject({ tried: true, task: 'idle' })
  })

  it('čekání skončí jiným rozkazem, vytaženým mečem i vlastní minutou', () => {
    const ends: Record<string, (q: ReturnType<typeof queue>) => void> = {
      stop: ({ s, man }) => applyCommand(s, { type: 'stop', ids: [man.id] }),
      'meč je pryč': ({ s }) => luck(s, true),
      'minuta běží': ({ s, site }) => (site.rest = { 0: s.tick + 60 * SIM_HZ }),
    }
    for (const [how, end] of Object.entries(ends)) {
      const q = queue()
      end(q)
      run(q.s, 8)
      expect(q.foe.tried, how).toBe(true)
      expect(q.man.tried, how).toBeUndefined()
      expect(q.man.task, how).toBe('idle')
    }
  })
})

describe('co se kdo dozví', () => {
  /** Meč daleko od měst, hráč 0 u něj má vojáka, hráč 1 tam nevidí. */
  function hidden(): { s: GameState; site: Site } {
    const s = foggyGame()
    return { s, site: withSword(s) }
  }

  it('kdo na hrdinu nevidí, ví jen, že je meč venku a že se zase vrátil', () => {
    const { s, site } = hidden()
    const man = beside(s)
    run(s, 0.5)
    luck(s, true)
    drawSword(s, man, site)
    expect(news(s)).toEqual([{ kind: 'prize', player: 0, to: [0], placed: true }, { kind: 'omen', player: -1, to: [1], placed: false }])
    s.news = []
    man.hp = 0
    run(s, 0.05)
    expect(news(s)).toEqual([{ kind: 'lost', player: 0, to: [0], placed: true }, { kind: 'harmless', player: -1, to: [1], placed: false }])
  })

  it('kdo se utopil s lodí, padl tam, kde se potopila, a ne kde nastoupil', () => {
    for (const watched of ['přístav', 'potopení'] as const) {
      const { s, site } = hidden()
      const man = makeHero(s, site)
      const ship = spawn(s, 0, 'transportShip', 33, 33)
      s.entities = s.entities.filter((e) => e !== man)
      ship.garrison = [man]
      if (watched === 'přístav') spawn(s, 1, 'villager', man.x + 1, man.y)
      else spawn(s, 1, 'villager', 34, 33)
      run(s, 0.5)
      s.news = []
      ship.hp = 0
      run(s, 0.05)
      const sees = watched === 'potopení'
      expect(news(s).map(({ kind, to }) => ({ kind, to })), watched).toEqual(sees ? [{ kind: 'lost', to: [0, 1] }] : [{ kind: 'lost', to: [0] }, { kind: 'harmless', to: [1] }])
      expect(s.news.find((n) => n.kind === 'lost'), watched).toMatchObject({ x: 33, y: 33 })
    }
  })

  it('nezdar se řekne jen tomu, kdo to zkusil', () => {
    const { s, site } = hidden()
    luck(s, false)
    drawSword(s, beside(s), site)
    expect(news(s)).toEqual([{ kind: 'harmless', player: 0, to: [0], placed: true }])
  })

  it('kdo meč zná a nevidí na něj, tomu ho zprávy opraví i v paměti', () => {
    const { s, site } = hidden()
    const scout = spawn(s, 1, 'villager', 21, 21)
    run(s, 0.5)
    Object.assign(scout, { x: 34, y: 6 })
    run(s, 0.5)
    const man = makeHero(s, site)
    run(s, 0.1)
    expect(sitesFor(s, 1)).toMatchObject([{ kind: 'sword', taken: true }])
    man.hp = 0
    run(s, 0.1)
    expect(sitesFor(s, 1)[0].taken).toBeUndefined()
  })

  it('jméno zná jen ten, kdo hrdinu vidí, a kdo už to zkusil, ví jen jeho hráč', () => {
    const { s, site } = hidden()
    const client = (me: number): { see(): Entity[] } => {
      const [enc, dec] = [new SnapshotEncoder(me), new SnapshotDecoder(me)]
      const c = createState({ ...s.map, tiles: s.map.tiles.map((t) => ({ ...t })) })
      return { see: () => (dec.apply(c, JSON.parse(JSON.stringify(enc.encode(s)))), c.entities) }
    }
    const [mine, theirs] = [client(0), client(1)]
    const [man, loser] = [makeHero(s, site), beside(s)]
    loser.tried = true
    run(s, 0.3)
    expect(mine.see().find((e) => e.id === man.id)).toMatchObject({ hero: true, heroName: man.heroName, maxHp: man.maxHp })
    expect(mine.see().find((e) => e.id === loser.id)).toMatchObject({ hero: false, tried: true })
    expect(theirs.see().some((e) => e.id === man.id)).toBe(false)
    spawn(s, 1, 'villager', 23, 22)
    run(s, 0.3)
    expect(theirs.see().find((e) => e.id === man.id)).toMatchObject({ hero: true, heroName: man.heroName })
    expect(theirs.see().find((e) => e.id === loser.id)!.tried).toBeUndefined()
  })

  it('klient ví, že u meče někdo táhne a dokdy, svoje čekání, cizí ne, a nikdy kdo', () => {
    const { s, site } = hidden()
    const man = beside(s)
    spawn(s, 1, 'villager', 23, 22)
    luck(s, false)
    run(s, 0.3)
    applyCommand(s, visit(man, site))
    run(s, 1)
    const until = site.pull!.since + SWORD.takes * SIM_HZ
    for (const me of [0, 1]) expect(sitesFor(s, me)).toEqual([{ id: site.id, kind: 'sword', x: 20, y: 20, radius: 1, readyAt: 0, busy: until }])
    run(s, 5)
    expect(sitesFor(s, 0)[0].readyAt).toBe(until + SWORD.every * SIM_HZ)
    expect(sitesFor(s, 1)[0]).toMatchObject({ readyAt: 0 })
    expect(sitesFor(s, 1)[0].busy).toBeUndefined()
  })
})

describe('v rozhraní', () => {
  const at = { gx: 20, gy: 20 }
  /** Stav, jak ho zná klient hráče 0. */
  function view(s: GameState): GameState {
    return Object.assign(s, { seenSites: sitesFor(s, 0), nature: null })
  }

  it('pravý klik na kámen pošle jednoho, nejbližšího, kdo to smí zkusit', () => {
    const s = freeGame(2)
    const site = withSword(s)
    const [far, near, done, knight] = [spawn(s, 0, 'archer', 28, 20), spawn(s, 0, 'soldier', 24, 20), beside(s), spawn(s, 0, 'knight', 22, 20)]
    done.tried = true
    view(s)
    const hover = hoverOnTile(s, 0, at)
    expect(hover.site?.id).toBe(site.id)
    const order = resolveOrder(s, [far, near, done, knight], hover)
    expect(order).toMatchObject({ kind: 'visit', commands: [{ type: 'visit', ids: [near.id], targetId: site.id }] })
    expect(order.note).toMatch(/5 s.*8 %/)
    expect(cursorFor({ placing: null, canOrder: true, order: order.kind, overOwn: false })).toBe('visit')
    expect(cursorCss('visit')).toContain('svg')
  })

  it('kdo to už zkusil nebo musí počkat, zůstane stát a dozví se proč', () => {
    const s = freeGame(2)
    const site = withSword(s)
    const [man, done, knight] = [beside(s), beside(s), spawn(s, 0, 'knight', 22, 20)]
    done.tried = true
    expect(resolveOrder(view(s), [done, knight], hoverOnTile(s, 0, at))).toMatchObject({ kind: 'none', commands: [], note: expect.stringContaining('zkusil') })
    s.seenSites[0].readyAt = s.tick + 30 * SIM_HZ
    expect(resolveOrder(s, [man], hoverOnTile(s, 0, at)).note).toContain('30 s')
    Object.assign(s.seenSites[0], { readyAt: 0, busy: s.tick + 20 })
    expect(resolveOrder(s, [man], hoverOnTile(s, 0, at)).note).toContain('někdo')
    expect(site.kind).toBe('sword')
  })

  it('jezdec a vesničan ke kameni prostě dojdou, k prázdnému i voják', () => {
    const s = freeGame(2)
    withSword(s)
    const [man, knight, worker] = [beside(s), spawn(s, 0, 'knight', 22, 20), spawn(s, 0, 'villager', 22, 21)]
    view(s)
    expect(resolveOrder(s, [knight, worker], hoverOnTile(s, 0, at)).kind).toBe('move')
    s.seenSites[0].taken = true
    expect(resolveOrder(s, [man], hoverOnTile(s, 0, at)).kind).toBe('move')
  })

  it('cesta k meči má praporek u kamene', () => {
    const s = freeGame(2)
    const site = withSword(s)
    const man = beside(s)
    man.goal = { type: 'visit', targetId: site.id }
    expect(routes(view(s), [man]).flags).toEqual([{ x: 20, y: 20 }])
  })

  it('panel řekne, kdo hrdina je, i u cizího, a že voják táhne', () => {
    const s = freeGame(2)
    const site = withSword(s)
    const man = makeHero(s, site)
    for (const me of [0, 1]) {
      const info = unitInfo(s, man, me)
      expect(info.name).toContain(man.heroName)
      expect(info.notes.join(' ')).toContain('Excalibur')
    }
    expect(unitInfo(s, man).stats[0].value).toMatch(/\+/)
    const other = Object.assign(beside(s), { act: 'pull' })
    expect(unitInfo(s, other).notes[0]).toBe('Tahá meč z kamene')
    expect(unitInfo(s, other, 1).notes[0]).toBe('Tahá meč z kamene')
  })

  it('zprávy: úspěch, nezdar, hrdinova smrt a návrat mají každý svou větu a cizím neřeknou koho se týkají', () => {
    const s = freeGame(2)
    const say = (kind: NewsKind, player: number) => newsText({ id: 1, tick: 1, kind, player, legend: 'sword' }, s, 0, null)!
    const all = [say('prize', 0), say('prize', 1), say('harmless', 0), say('harmless', -1), say('lost', 0), say('lost', 1), say('omen', -1)]
    expect(new Set(all.map((t) => t.title)).size).toBe(all.length)
    for (const t of all) expect(t.title + t.text).toMatch(/Excalibur|[Mm]eč/)
    for (const t of [say('omen', -1), say('harmless', -1)]) expect(t.title + t.text).not.toMatch(/Hráč/)
    expect([say('lost', 0).bad, say('omen', -1).bad, say('harmless', 0).bad]).toEqual([true, false, false])
  })

  it('panel místa řekne, co se u něj děje, a u prázdného kamene, kdy se meč vrátí', () => {
    expect(siteHint('sword')).toMatch(/[Pp]ěší/)
    expect(siteHint('sword')).toContain('8 %')
    expect(siteHint('sword', { taken: true })).toContain('hrdina')
    expect(siteHint('henge')).toContain('15')
  })
})
