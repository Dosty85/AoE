import { describe, expect, it } from 'vitest'
import { defaultSettings } from '@shared/match'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { startEvent, startNature } from '@shared/sim/nature'
import { growResource, knownGrown, startFog } from '@shared/sim/sight'
import { GameState, addPlayer, createState, spawn } from '@shared/sim/state'
import { applyCommand, step } from '@shared/sim/step'
import { emptyTile } from '@shared/types'
import { befriend, emptyGame, freeGame, newMatch, putResource, run } from './helpers'

/** Klient: stejná mapa bez budov a stav jen ze zpráv, které prošly textem. */
function client(server: GameState, me: number, seen?: Map<number, number>) {
  const map = structuredClone(server.map)
  // co přibylo za hry, v mapě ze semínka není
  for (const { tile } of server.fog?.grown ?? []) emptyTile(map.tiles[tile])
  for (const t of map.tiles) if (!t.resource && t.terrain !== 'water') t.blocked = false
  const state = createState(map)
  const encoder = new SnapshotEncoder(me, seen)
  const decoder = new SnapshotDecoder(me)
  return {
    state,
    amounts: encoder.amounts,
    sync(): number {
      const text = JSON.stringify(encoder.encode(server))
      decoder.apply(state, JSON.parse(text))
      return text.length
    },
  }
}

describe('N-12: změnový snapshot', () => {
  it('klient má po každé zprávě stejný stav jako server', () => {
    const s = newMatch()
    const c = client(s, 0)
    c.sync()
    const mine = s.entities.filter((e) => e.owner === 0 && e.kind === 'villager').map((e) => e.id)
    applyCommand(s, { type: 'move', ids: mine, tx: 20, ty: 20 })
    applyCommand(s, { type: 'build', ids: [mine[0]], player: 0, kind: 'house', gx: 16, gy: 16 })
    for (let i = 0; i < 200; i++) {
      step(s, 0.05)
      if (i === 100) s.entities.find((e) => e.owner === 1 && e.kind === 'house')!.hp = 0
      c.sync()
    }
    expect(c.state.tick).toBe(s.tick)
    const look = (g: GameState) =>
      g.entities.map((e) => [e.id, e.owner, e.kind, Math.round(e.x * 100), Math.round(e.y * 100), Math.ceil(e.hp), e.maxHp, e.act, e.face, e.radius])
    expect(look(c.state)).toEqual(look(s))
    expect(c.state.map.tiles.map((t) => t.blocked)).toEqual(s.map.tiles.map((t) => t.blocked))
  })

  it('majitel vidí frontu, shromaždiště, úkol a zásoby, soupeř ne', () => {
    const s = emptyGame()
    const tc = spawn(s, 0, 'townCenter', 5, 5)
    putResource(s.map, 10, 5, 'gold')
    const v = spawn(s, 0, 'villager', 9, 6)
    const [own, foe] = [client(s, 0), client(s, 1)]
    applyCommand(s, { type: 'train', buildingId: tc.id, unit: 'villager' })
    applyCommand(s, { type: 'rally', buildingId: tc.id, gx: 10, gy: 5 })
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 10, gy: 5 })
    run(s, 3)
    own.sync()
    foe.sync()
    const [b, w] = own.state.entities
    expect(b.queue).toEqual([{ kind: 'villager', left: 3, total: 6 }])
    expect(b.rally).toEqual({ x: 10, y: 5, resource: null }) // co je pod praporkem, se neposílá
    expect([w.task, w.carryKind, w.carry]).toEqual(['gather', 'gold', Math.floor(v.carry)])
    expect(own.state.players[0].food).toBe(150)
    const [fb, fw] = foe.state.entities
    expect([fb.queue, fb.rally, fw.task, fw.carryKind]).toEqual([[], null, 'idle', 'gold'])
    expect(foe.state.players[0].food).toBe(0)
  })

  it('vylepšení změní druh i u klienta, technologie soupeře zůstanou tajné', () => {
    const s = createState(emptyGame().map)
    addPlayer(s, 'franks')
    addPlayer(s, 'mayans')
    s.players[0].age = 'castle'
    const b = spawn(s, 0, 'stable', 5, 5)
    spawn(s, 0, 'townCenter', 14, 14)
    const k = spawn(s, 0, 'knight', 9, 9)
    const [own, foe] = [client(s, 0), client(s, 1)]
    own.sync()
    foe.sync()
    expect(foe.state.entities[2].maxHp).toBe(115)
    s.players[0].age = 'imperial'
    Object.assign(s.players[0], { food: 999, gold: 999 })
    applyCommand(s, { type: 'research', buildingId: b.id, tech: 'up:cavalier' })
    own.sync()
    expect(own.state.entities[0].queue).toEqual([{ kind: 'up:cavalier', left: 24, total: 24 }])
    run(s, 25)
    own.sync()
    foe.sync()
    for (const c of [own, foe]) {
      expect(c.state.players.map((p) => [p.civ, p.age])).toEqual([['franks', 'imperial'], ['mayans', 'dark']])
      expect([c.state.entities[2].kind, c.state.entities[2].maxHp]).toEqual(['cavalier', k.maxHp])
    }
    expect([own.state.players[0].techs, foe.state.players[0].techs]).toEqual([['up:cavalier'], []])
  })

  it('schovaná jednotka zmizí a vrátí se, posádku a zásobu pole vidí jen majitel', () => {
    const s = emptyGame()
    const tower = spawn(s, 0, 'watchTower', 10, 10)
    const man = spawn(s, 0, 'archer', 10, 12)
    spawn(s, 0, 'farm', 4, 4)
    spawn(s, 0, 'stoneWall', 15, 15)
    const [own, foe] = [client(s, 0), client(s, 1)]
    own.sync()
    foe.sync()
    applyCommand(s, { type: 'garrison', ids: [man.id], targetId: tower.id })
    run(s, 1)
    own.sync()
    foe.sync()
    expect(own.state.entities[0].garrison.map((e) => [e.id, e.kind])).toEqual([[man.id, 'archer']])
    expect(foe.state.entities[0].garrison).toEqual([])
    expect([own.state.entities[1].food, foe.state.entities[1].food]).toEqual([180, 0])
    applyCommand(s, { type: 'ungarrison', id: tower.id })
    Object.assign(s.players[0], { wood: 99, age: 'feudal', stone: 99, out: false })
    applyCommand(s, { type: 'build', player: 0, ids: [man.id], kind: 'gate', gx: 15, gy: 15 })
    own.sync()
    expect(own.state.map.tiles[15 * 20 + 15]).toMatchObject({ blocked: true, gate: 0 })
    expect(own.state.entities.map((e) => e.id)).toEqual(s.entities.map((e) => e.id))
    expect(own.state.map.tiles.map((t) => [t.gate, !!t.farm])).toEqual(s.map.tiles.map((t) => [t.gate, !!t.farm]))
  })

  it('stavba posílá průběh, dostavěná je hotová', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 4, 6)
    const c = client(s, 1)
    applyCommand(s, { type: 'build', ids: [v.id], player: 0, kind: 'house', gx: 5, gy: 5 })
    run(s, 4)
    c.sync()
    const b = c.state.entities[1]
    expect(b.buildLeft).toBeCloseTo(s.entities[1].buildLeft, 0)
    run(s, 6)
    c.sync()
    expect(c.state.entities[1].buildLeft).toBe(0)
  })

  it('výstřel dorazí jednou a po dopadu zmizí', () => {
    const s = emptyGame()
    spawn(s, 0, 'townCenter', 5, 5)
    const foe = spawn(s, 1, 'villager', 11, 5)
    foe.hp = foe.maxHp = 1000
    const c = client(s, 1)
    step(s, 0.05)
    c.sync()
    expect(c.state.shots).toEqual(s.shots)
    for (let i = 0; i < 15; i++) {
      step(s, 0.05)
      c.sync()
    }
    expect(c.state.shots).toEqual(s.shots)
    expect(c.state.shots.length).toBeLessThanOrEqual(1)
  })

  it('kdo se připojí později, dostane všechno', () => {
    const s = newMatch()
    run(s, 2)
    const c = client(s, 1)
    c.sync()
    expect(c.state.entities.length).toBe(s.entities.length)
  })

  it('zápas o 200 jednotkách, z nichž 50 jde, se vejde pod 0,5 Mb/s', () => {
    const s = emptyGame(120)
    for (let i = 0; i < 200; i++) spawn(s, i % 2, 'villager', 2 + (i % 40) * 2, 2 + Math.floor(i / 40) * 4)
    const c = client(s, 0)
    c.sync()
    applyCommand(s, { type: 'move', ids: s.entities.slice(0, 50).map((e) => e.id), tx: 60, ty: 85 })
    let bytes = 0
    let walking = 0
    for (let i = 0; i < 200; i++) {
      step(s, 0.05)
      bytes += c.sync()
      walking += s.entities.filter((e) => e.path.length).length
    }
    expect(walking / 200).toBeGreaterThan(49)
    const mbit = (bytes * 8) / 10 / 1e6
    expect(mbit).toBeLessThan(0.5)
  })
})

describe('vztahy a skóre ve snapshotu', () => {
  it('vztahy zná každý, nabídku jen ti dva rozpis skóre jen já a spojenci', () => {
    const s = freeGame(4)
    const all = [0, 1, 2, 3].map((p) => client(s, p))
    const sync = (): void => all.forEach((c) => c.sync())
    sync()
    befriend(s, 0, 1)
    applyCommand(s, { type: 'diplomacy', player: 2, to: 0, act: 'offer' })
    s.tallies.forEach((t, i) => (t.gathered.wood = 1000 * (i + 1)))
    run(s, 1)
    sync()
    for (const { state } of all) {
      expect(state.pacts.map((p) => [p.a, p.b, p.state, p.until])).toEqual(s.pacts.map((p) => [p.a, p.b, p.state, p.until]))
      expect(state.diplomacy).toBe('free')
    }
    expect(all.map((c) => c.state.offers.length)).toEqual([1, 0, 1, 0])
    expect(all.map((c) => c.state.news.filter((n) => n.kind === 'offer' && n.player === 2).length)).toEqual([1, 0, 1, 0])
    expect(all.map((c) => c.state.scores.map((x) => x.total))).toEqual(Array(4).fill([100, 200, 300, 400]))
    expect(all.map((c) => c.state.scores.map((x) => x.economy))).toEqual([[100, 200, 0, 0], [100, 200, 0, 0], [0, 0, 300, 0], [0, 0, 0, 400]])
  })

  it('odmítnutí se dozví jen ten, kdo nabízel, a po ztrátě spojení má klient zase všechno', () => {
    const s = freeGame(3)
    befriend(s, 0, 1)
    applyCommand(s, { type: 'diplomacy', player: 0, to: 2, act: 'offer' })
    applyCommand(s, { type: 'diplomacy', player: 2, to: 0, act: 'decline' })
    const [from, to] = [client(s, 0), client(s, 2)]
    from.sync()
    to.sync()
    expect(from.state.offers).toEqual(s.offers)
    expect(to.state.offers).toEqual([])
    expect(from.state.pacts.map((p) => p.state)).toEqual(['ally', 'war', 'war'])
  })

  it('ze soupeřova skóre je vidět jen součet, z čeho se skládá, ukáže až konec zápasu', () => {
    const s = freeGame(3)
    const c = client(s, 0)
    c.sync()
    applyCommand(s, { type: 'resign', player: 0 })
    s.tallies[1].gathered.gold = 5000
    run(s, 2)
    const text = JSON.stringify(new SnapshotEncoder(0).encode(s))
    expect(text).not.toContain('5000')
    c.sync()
    expect([c.state.scores[1].total, c.state.scores[1].economy, c.state.summary]).toEqual([s.scores[1].total, 0, null])
    applyCommand(s, { type: 'resign', player: 1 })
    run(s, 0.1)
    c.sync()
    expect([c.state.over, c.state.winners, c.state.summary]).toEqual([true, [2], JSON.parse(JSON.stringify(s.summary))])
  })

  it('klid nepřidá do zprávy nic', () => {
    const s = freeGame(4)
    const encoder = new SnapshotEncoder(0)
    encoder.encode(s)
    run(s, 1)
    expect(Object.keys(encoder.encode(s))).not.toEqual(expect.arrayContaining(['pacts']))
    expect(encoder.encode(s)).not.toHaveProperty('scores')
  })

  it('zprávy se u klienta neztratí, když jich mezi snímky přijde víc', () => {
    const s = freeGame(3)
    const c = client(s, 2)
    c.sync()
    befriend(s, 0, 1)
    c.sync()
    applyCommand(s, { type: 'diplomacy', player: 0, to: 1, act: 'cancel' })
    c.sync()
    expect(c.state.news.map((n) => n.kind)).toEqual(['ally', 'ending'])
  })
})

describe('návrat do hry uprostřed události', () => {
  it('kdo se připojí znovu během bouřky, ví o ní totéž co ten, kdo nevypadl', () => {
    const s = freeGame(3, 60)
    const [player] = defaultSettings().players
    startNature(s, defaultSettings({ nature: 'high', players: [player, player, player] }), 1)
    s.nature!.nextAt = Infinity
    startFog(s, 'hidden')
    const stayed = [0, 1].map((p) => client(s, p))
    const ev = startEvent(s, 'storm', 1)!
    const sync = (): void => stayed.forEach((c) => c.sync())
    // do chvíle, kdy je blesk ohlášený a ještě neuhodil
    while (!ev.marks?.some((m) => m.at > s.tick + 1)) {
      step(s, 0.05)
      sync()
    }
    const back = [0, 1].map((p) => client(s, p)) // nový kodér jako po výpadku
    back.forEach((c) => c.sync())
    expect(back.map((c) => c.state.seenEvents)).toEqual(stayed.map((c) => c.state.seenEvents))
    expect(back[1].state.seenEvents[0].marks).toHaveLength(1)
    expect(back[0].state.seenEvents[0].at).toBeUndefined() // cizí bouřka zůstane i po návratu tajná
    // a dál už jim chodí stejné změny
    for (let i = 0; i < 300; i++) {
      step(s, 0.05)
      sync()
      back.forEach((c) => c.sync())
    }
    expect(back.map((c) => c.state.seenEvents)).toEqual(stayed.map((c) => c.state.seenEvents))
  })
})

describe('nové ložisko', () => {
  const at = 20 * 40 + 20

  /** Dva hráči daleko od sebe, uprostřed přibylo zlato. */
  function grown(mode: 'hidden' | 'explored' = 'explored') {
    const s = freeGame(2, 40)
    startFog(s, mode)
    const [a, b] = [client(s, 0), client(s, 1)]
    for (const c of [a, b]) c.sync()
    growResource(s, at, 'gold', 400)
    return { s, a, b }
  }
  const step1 = (s: GameState, ...cs: { sync(): number }[]): void => {
    run(s, 0.5)
    for (const c of cs) c.sync()
  }

  it('klient ho zná, až když ho vidí', () => {
    for (const mode of ['hidden', 'explored'] as const) {
      const { s, a, b } = grown(mode)
      step1(s, a, b)
      expect(a.state.map.tiles[at]).toMatchObject({ resource: null, blocked: false })
      spawn(s, 0, 'villager', 22, 20)
      step1(s, a, b)
      expect(a.state.map.tiles[at]).toMatchObject({ resource: 'gold', amount: 400, blocked: true })
      expect(a.state.map.grown).toEqual([at])
      expect(b.state.map.tiles[at]).toMatchObject({ resource: null, blocked: false })
      expect(knownGrown(s, 1)).toEqual([])
    }
  })

  it('spojenec, který se dívá s ním, ho zná taky', () => {
    const { s, b } = grown()
    befriend(s, 0, 1)
    spawn(s, 0, 'villager', 22, 20)
    step1(s, b)
    expect(b.state.map.tiles[at].resource).toBe('gold')
  })

  it('kolik zbývá, ví jen ten, kdo se dívá', () => {
    const { s, a, b } = grown()
    const man = spawn(s, 0, 'villager', 22, 20)
    step1(s, a, b)
    s.map.tiles[at].amount = 250
    step1(s, a, b)
    expect(a.state.map.tiles[at].amount).toBe(250)
    man.hp = 0
    run(s, 0.5)
    s.map.tiles[at].amount = 100
    step1(s, a, b)
    expect(a.state.map.tiles[at].amount).toBe(250)
    // kdo přijde později, dostane skutečné množství
    spawn(s, 1, 'villager', 22, 20)
    step1(s, a, b)
    expect(b.state.map.tiles[at]).toMatchObject({ resource: 'gold', amount: 100 })
  })

  it('kdo vypadl a vrátil se, má ho taky a s množstvím, které viděl naposledy', () => {
    const { s, a } = grown()
    const man = spawn(s, 0, 'villager', 22, 20)
    s.map.tiles[at].amount = 250
    step1(s, a)
    man.hp = 0
    run(s, 0.5)
    s.map.tiles[at].amount = 100
    const back = client(s, 0, a.amounts)
    expect(back.state.map.tiles[at].resource).toBeNull() // mapa ze semínka o něm neví
    step1(s, back)
    expect(back.state.map.tiles[at]).toMatchObject({ resource: 'gold', amount: 250, blocked: true })
  })

  it('vytěžené se vrátivšímu nevrátí a kdo ho neviděl, nic nepozná', () => {
    const { s, a, b } = grown()
    spawn(s, 0, 'villager', 22, 20)
    step1(s, a, b)
    emptyTile(s.map.tiles[at])
    step1(s, a, b)
    expect(a.state.map.tiles[at]).toMatchObject({ resource: null, blocked: false })
    const back = client(s, 0, a.amounts)
    step1(s, back)
    expect(back.state.map.tiles[at]).toMatchObject({ resource: null, amount: 0, blocked: false })
    expect(b.state.map.grown ?? []).toEqual([])
    // kdo na prázdné místo přijde, ložisko už nikdy neuvidí
    spawn(s, 1, 'villager', 18, 20)
    step1(s, b)
    expect(knownGrown(s, 1)).toEqual([])
    expect(b.state.map.tiles[at].resource).toBeNull()
  })

  it('bez nového ložiska se ve zprávách nic nezmění', () => {
    const s = freeGame(2, 40)
    startFog(s, 'explored')
    expect(new SnapshotEncoder(0).encode(s)).not.toHaveProperty('grown')
  })
})
