import { describe, expect, it } from 'vitest'
import { defaultSettings } from '@shared/match'
import { explored } from '@shared/sim/score'
import { createMatch } from '@shared/sim/setup'
import { canSee, isExplored, knownById, knownTo, seesTile, startFog, sightSystem } from '@shared/sim/sight'
import { addPlayer, createState, entityById, spawn } from '@shared/sim/state'
import { SnapshotEncoder } from '@shared/snapshot'
import { applyCommand, siteFree, step } from '@shared/sim/step'
import { generateMap } from '@shared/sim/mapgen'
import { befriend, emptyGame, foggyGame, putResource, run } from './helpers'

const LOOK = 0.3 // s, za tak dlouho se výhled jistě přepočítá

/** Tři hráči, každý s městem v jiném rohu. */
function cornerGame() {
  const s = emptyGame(40, 3)
  ;[[3, 3], [36, 36], [3, 36]].forEach(([x, y], i) => spawn(s, i, 'townCenter', x, y))
  startFog(s, 'hidden')
  return s
}

describe('výhled', () => {
  it('stav bez nastavení mlhu nemá, zápas ano', () => {
    const s = emptyGame()
    const foe = spawn(s, 1, 'villager', 19, 19)
    expect([canSee(s, 0, foe), seesTile(s, 0, 19, 19), isExplored(s, 0, 19, 19)]).toEqual([true, true, true])
    const m = createMatch(defaultSettings())
    const tc = m.entities.find((e) => e.owner === 1 && e.kind === 'townCenter')!
    expect([canSee(m, 0, tc), isExplored(m, 0, tc.x, tc.y)]).toEqual([false, false])
  })

  it('jednotka vidí kruh podle svého dohledu a co viděla, si pamatuje', () => {
    const s = foggyGame()
    const v = spawn(s, 0, 'villager', 10, 10)
    run(s, LOOK)
    expect([seesTile(s, 0, 14, 10), seesTile(s, 0, 15, 10), seesTile(s, 0, 14, 14)]).toEqual([true, false, false])
    expect(seesTile(s, 1, 10, 10)).toBe(false)
    Object.assign(v, { x: 30, y: 30 })
    run(s, LOOK)
    expect([seesTile(s, 0, 10, 10), isExplored(s, 0, 10, 10), isExplored(s, 0, 20, 20)]).toEqual([false, true, false])
  })

  it('staveniště vidí jen kolem sebe, hotová budova dál', () => {
    const s = foggyGame()
    const h = spawn(s, 0, 'watchTower', 20, 20, 80)
    run(s, LOOK)
    expect([seesTile(s, 0, 21, 20), seesTile(s, 0, 23, 20)]).toEqual([true, false])
    h.buildLeft = 0
    run(s, LOOK)
    expect(seesTile(s, 0, 30, 20)).toBe(true)
  })

  it('spojenci vidí totéž, s výpovědí to hned skončí a prozkoumané zůstane', () => {
    const s = cornerGame()
    s.diplomacy = 'free'
    run(s, LOOK)
    expect(seesTile(s, 0, 36, 36)).toBe(false)
    befriend(s, 0, 1)
    run(s, 0.05)
    expect([seesTile(s, 0, 36, 36), seesTile(s, 2, 36, 36)]).toEqual([true, false])
    applyCommand(s, { type: 'diplomacy', player: 1, to: 0, act: 'cancel' })
    run(s, 0.05)
    expect([seesTile(s, 0, 36, 36), isExplored(s, 0, 36, 36)]).toEqual([false, true])
    // město, které stálo na očích, zůstane v paměti
    expect(knownTo(s, 0).map((e) => e.owner)).toEqual([0, 1])
  })

  it('poražený a po konci zápasu každý vidí všechno', () => {
    const s = cornerGame()
    run(s, LOOK)
    applyCommand(s, { type: 'resign', player: 0 })
    run(s, 0.05)
    expect([seesTile(s, 0, 36, 36), seesTile(s, 1, 3, 36)]).toEqual([true, false])
    applyCommand(s, { type: 'resign', player: 1 })
    run(s, 0.05)
    expect(s.over).toBe(true)
    expect(seesTile(s, 2, 36, 36)).toBe(true)
  })

  it('známý terén je prozkoumaný od začátku, soupeř v mlze není vidět; odkrytá mapa ukáže všechno', () => {
    const known = foggyGame('explored')
    const open = foggyGame('revealed')
    for (const s of [known, open]) spawn(s, 1, 'villager', 30, 30)
    run(known, LOOK)
    run(open, LOOK)
    expect([isExplored(known, 0, 30, 30), knownTo(known, 0).length]).toEqual([true, 1])
    expect([seesTile(open, 0, 30, 30), knownTo(open, 0).length]).toEqual([true, 3])
  })

  it('kdo má povoleno vidět všechno, vidí všechno, jeho spojenec ne', () => {
    const s = emptyGame(40)
    startFog(s, 'hidden', [1])
    const v = spawn(s, 0, 'villager', 5, 5)
    const far = spawn(s, 1, 'villager', 35, 35)
    expect([canSee(s, 1, v), canSee(s, 0, far)]).toEqual([true, false])
  })
})

describe('paměť na budovy', () => {
  const scouted = () => {
    const s = foggyGame()
    const scout = spawn(s, 0, 'scoutCavalry', 15, 20)
    const house = spawn(s, 1, 'house', 18, 20)
    run(s, LOOK)
    house.hp = 300
    const leave = (): void => {
      Object.assign(scout, { x: 2, y: 2, path: [], target: null, home: null })
      run(s, LOOK)
    }
    return { s, scout, house, leave }
  }

  it('viděná budova zůstane, jak vypadala naposledy, a nic soukromého neprozradí', () => {
    const { s, house, leave } = scouted()
    leave()
    house.hp = 100
    house.queue.push({ kind: 'villager', left: 1, total: 1 })
    const ghost = knownById(s, 0, house.id)!
    expect([ghost.hp, ghost.queue, canSee(s, 0, ghost)]).toEqual([300, [], false])
    expect(knownTo(s, 0).map((e) => e.id)).toEqual([1, 3, 4]) // cizí Town Center (2) neviděl
  })

  it('zbořená potají v paměti stojí, dokud tam někdo znovu nepřijde', () => {
    const { s, scout, house, leave } = scouted()
    leave()
    house.hp = 0
    run(s, 1)
    expect(entityById(s, house.id)).toBeUndefined()
    expect(knownById(s, 0, house.id)).toBeDefined()
    Object.assign(scout, { x: 15, y: 20 })
    run(s, LOOK)
    expect(knownById(s, 0, house.id)).toBeUndefined()
  })

  it('zbořená před očima v paměti nezůstane, cizí jednotka taky ne', () => {
    const { s, house, leave } = scouted()
    const man = spawn(s, 1, 'villager', 17, 23)
    run(s, 0.05)
    expect(knownById(s, 0, man.id)).toBe(man)
    house.hp = 0
    run(s, 0.05)
    leave()
    expect(knownTo(s, 0).map((e) => e.id)).toEqual([1, 3])
  })
})

describe('průzkum ve skóre', () => {
  it('procento prozkoumané mapy roste a platí i na odkryté mapě', () => {
    for (const mode of ['hidden', 'revealed'] as const) {
      const s = foggyGame(mode)
      const v = spawn(s, 0, 'villager', 10, 10)
      run(s, LOOK)
      const first = explored(s, 0)
      expect(first).toBeGreaterThan(10)
      expect(first).toBeLessThan(25)
      Object.assign(v, { x: 20, y: 5 })
      run(s, 1)
      expect(explored(s, 0)).toBeGreaterThan(first)
      expect(s.scores[0].activity).toBeGreaterThanOrEqual(10 * first)
      expect(explored(s, 1)).toBeLessThan(first)
    }
  })
})

describe('boj v mlze', () => {
  it('rozkaz k útoku na někoho, koho hráč nevidí, neplatí', () => {
    const s = foggyGame()
    spawn(s, 0, 'castle', 10, 10)
    const foe = spawn(s, 1, 'villager', 30, 30)
    run(s, 1)
    applyCommand(s, { type: 'attack', ids: [spawn(s, 0, 'archer', 12, 14).id], targetId: foe.id })
    run(s, 1)
    expect(s.entities.find((e) => e.kind === 'archer')).toMatchObject({ target: null, path: [] })
  })

  it('útok na zapamatovanou budovu je pochod na místo, kde stála', () => {
    const s = foggyGame()
    const scout = spawn(s, 0, 'scoutCavalry', 15, 20)
    const house = spawn(s, 1, 'house', 18, 20)
    run(s, LOOK)
    Object.assign(scout, { x: 2, y: 2, path: [], target: null, home: null })
    run(s, LOOK)
    house.hp = 0
    run(s, 0.1)
    applyCommand(s, { type: 'attack', ids: [scout.id], targetId: house.id })
    expect([scout.task, scout.target]).toEqual(['attackMove', null])
    expect(Math.hypot(scout.dest!.x - 18, scout.dest!.y - 20)).toBeLessThan(3)
  })

  it('kdo zmizel z dohledu na chvíli, toho honí dál, na dlouho ne', () => {
    const s = foggyGame()
    const e = spawn(s, 0, 'soldier', 10, 10)
    const foe = spawn(s, 1, 'scoutCavalry', 13, 10)
    foe.hp = foe.maxHp = 1e6
    run(s, LOOK)
    applyCommand(s, { type: 'attack', ids: [e.id], targetId: foe.id })
    run(s, 0.1)
    Object.assign(foe, { x: 35, y: 35, path: [], target: null, home: null })
    run(s, 1)
    expect(e.target).toBe(foe.id)
    run(s, 4)
    expect(e.target).toBe(null)
  })
})

describe('neprozkoumané místo', () => {
  it('stavět tam nejde, vedle vlastních ano', () => {
    const s = foggyGame()
    spawn(s, 0, 'townCenter', 10, 10)
    run(s, LOOK)
    expect([siteFree(s, 0, 'house', 14, 10), siteFree(s, 0, 'house', 30, 30)]).toEqual([true, false])
  })

  it('cizí jednotka v mlze stavbě nebrání a tím se neprozradí', () => {
    const s = foggyGame()
    const v = spawn(s, 0, 'villager', 10, 10)
    run(s, LOOK)
    Object.assign(v, { x: 20, y: 10 })
    const hidden = spawn(s, 1, 'villager', 10, 10)
    run(s, LOOK)
    expect(siteFree(s, 0, 'house', 10, 10)).toBe(true)
    applyCommand(s, { type: 'build', player: 0, ids: [v.id], kind: 'house', gx: 10, gy: 10 })
    run(s, 3)
    expect(s.map.tiles[Math.round(hidden.y) * 40 + Math.round(hidden.x)].blocked).toBe(false)
  })

  it('surovina, o které hráč neví, se neprozradí rozkazem ani shromaždištěm', () => {
    const s = foggyGame()
    const v = spawn(s, 0, 'villager', 10, 10)
    const tc = s.entities[0]
    putResource(s.map, 30, 30, 'gold')
    run(s, LOOK)
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 30, gy: 30 })
    applyCommand(s, { type: 'rally', buildingId: tc.id, gx: 30, gy: 30 })
    expect([v.task, tc.rally]).toEqual(['idle', { x: 30, y: 30, resource: null }])
  })
})

describe('tajně vytěžené ložisko', () => {
  /** Hráč zlato viděl, odešel a mezitím ho někdo vytěžil. */
  const robbed = () => {
    const s = foggyGame()
    const v = spawn(s, 0, 'villager', 27, 30)
    putResource(s.map, 30, 30, 'gold')
    s.fog!.resources.push(30 * 40 + 30)
    run(s, LOOK)
    Object.assign(v, { x: 10, y: 10 })
    run(s, LOOK)
    Object.assign(s.map.tiles[30 * 40 + 30], { resource: null, amount: 0, blocked: false })
    run(s, LOOK)
    return { s, v }
  }

  it('rozkaz k těžbě ho neprozradí, vesničan se tam jde podívat', () => {
    const { s, v } = robbed()
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 30, gy: 30 })
    const end = v.path[v.path.length - 1]
    expect(Math.hypot(end.x - 30, end.y - 30)).toBeLessThan(2)
  })

  it('ani shromaždiště: co leží pod praporkem, se klientovi neposílá', () => {
    const { s } = robbed()
    const tc = s.entities[0]
    putResource(s.map, 9, 9, 'wood')
    applyCommand(s, { type: 'rally', buildingId: tc.id, gx: 9, gy: 9 })
    expect(tc.rally).toMatchObject({ resource: 'wood' })
    expect(JSON.stringify(new SnapshotEncoder(0).encode(s))).not.toContain('"wood"')
  })
})

describe('stavba na místě, kde soupeř potají postavil dům', () => {
  it('vesničan se jde podívat, suroviny zůstanou a po příchodu je dům vidět', () => {
    const s = foggyGame()
    const v = spawn(s, 0, 'villager', 28, 30)
    run(s, LOOK)
    Object.assign(v, { x: 14, y: 30 })
    run(s, LOOK)
    const house = spawn(s, 1, 'house', 30, 30)
    run(s, LOOK)
    const { wood } = s.players[0]
    applyCommand(s, { type: 'build', ids: [v.id], player: 0, kind: 'house', gx: 30, gy: 30 })
    expect(s.players[0].wood).toBe(wood)
    expect(v.path.length).toBeGreaterThan(0)
    expect(canSee(s, 0, house)).toBe(false)
    run(s, 12)
    expect(canSee(s, 0, house)).toBe(true)
  })

  it('kde překáží něco, co hráč zná, nikdo nikam nejde', () => {
    const s = foggyGame()
    const v = spawn(s, 0, 'villager', 28, 30)
    spawn(s, 1, 'house', 30, 30)
    run(s, LOOK)
    applyCommand(s, { type: 'build', ids: [v.id], player: 0, kind: 'house', gx: 30, gy: 30 })
    expect(v.path).toEqual([])
  })
})

describe('výkon', () => {
  it('800 entit a čtyři hráči na největší mapě', () => {
    const s = createState(generateMap(3, 120, 'arabia', 4))
    for (let i = 0; i < 4; i++) addPlayer(s)
    for (let i = 0; i < 800; i++) spawn(s, i % 4, i < 4 ? 'townCenter' : i % 5 ? 'knight' : 'house', (i * 37) % 94, (i * 59) % 94)
    s.entities.forEach((e) => (e.hp = e.maxHp = 1e9))
    const plain = structuredClone(s)
    startFog(s, 'hidden')
    const time = (g: typeof s): number => {
      const t = performance.now()
      for (let i = 0; i < 100; i++) step(g, 0)
      return (performance.now() - t) / 100
    }
    time(structuredClone(s)) // rozehřátí
    // nejlepší ze tří kol, ať výsledek nezkazí jiná práce počítače
    const best = (g: typeof s): number => Math.min(...[1, 2, 3].map(() => time(g)))
    const [without, fog] = [best(plain), best(s)]
    expect(s.players.some((p) => p.out)).toBe(false)
    s.tick = 0
    const t = performance.now()
    for (let i = 0; i < 100; i++) sightSystem(s)
    console.log(`jeden přepočet výhledu ${((performance.now() - t) / 100).toFixed(2)} ms, běží každý pátý krok`)
    console.log(`krok bez mlhy ${without.toFixed(2)} ms, s mlhou ${fog.toFixed(2)} ms`)
    expect(fog).toBeLessThan(without * 3.5) // poměr, ne ms: stroje jsou různě rychlé (na GitHubu vychází 2,2)
  })
})
