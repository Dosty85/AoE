import { describe, expect, it } from 'vitest'
import { SIM_HZ } from '@shared/constants'
import { FOG, NATURE } from '@shared/data/nature'
import { defaultSettings, FogMode, MAPS, MapType, Mood } from '@shared/match'
import { startEvent, startNature } from '@shared/sim/nature'
import { fogLook, sightFactor } from '@shared/sim/nature/fog'
import { canSee, seesTile, startFog } from '@shared/sim/sight'
import { Entity, GameState, spawn } from '@shared/sim/state'
import { defFor } from '@shared/sim/stats'
import { emptyGame, foggyGame, run } from './helpers'

const LOOK = 0.3 // s, za tak dlouho se výhled jistě přepočítá
const { warn, lasts } = NATURE.fog

/** Mapa 40 × 40 s mlhou války a přírodou, která sama nic neplánuje. */
function game(mood: Mood = 'both', mode: FogMode = 'hidden', s = foggyGame(mode)): GameState {
  const [player] = defaultSettings().players
  startNature(s, defaultSettings({ nature: 'high', mood, players: s.players.map(() => player) }), 1)
  s.nature!.nextAt = Infinity
  return s
}

/** Kolik dlaždic vedle sebe entita vidí doprava od svého okraje. Kolem nesmí nikdo jiný stát. */
function reach(s: GameState, e: Entity): number {
  let n = 0
  while (seesTile(s, e.owner, e.x + e.radius + n + 1, e.y)) n++
  return n
}

describe('mlha', () => {
  it('60 s vidí všichni o 40 % míň, i budovy, a po ní zase jako dřív', () => {
    const s = game()
    const own = [spawn(s, 0, 'scoutCavalry', 12, 12), spawn(s, 1, 'watchTower', 20, 28)]
    run(s, LOOK)
    const full = own.map((e) => reach(s, e))
    expect(full).toEqual(own.map((e) => defFor(s, e).sight))
    startEvent(s, 'fog')
    run(s, warn - LOOK)
    expect(own.map((e) => reach(s, e))).toEqual(full) // zatím jen houstne
    run(s, 2 * LOOK)
    // dlaždice se počítá, když její střed leží nejvýš půl dlaždice za dohledem
    const short = own.map((e) => Math.floor(defFor(s, e).sight * 0.6 + 0.5))
    expect(own.map((e) => reach(s, e))).toEqual(short)
    run(s, lasts - 3 * LOOK)
    expect(own.map((e) => reach(s, e))).toEqual(short)
    run(s, 3 * LOOK)
    expect(own.map((e) => reach(s, e))).toEqual(full)
  })

  it('nejmíň 3 dlaždice, a kdo vidí ještě blíž, tomu se nic nezmění', () => {
    const s = game()
    const man = spawn(s, 0, 'villager', 12, 12)
    const site = spawn(s, 0, 'watchTower', 20, 28, 80)
    run(s, LOOK)
    expect([reach(s, man), reach(s, site)]).toEqual([4, 1])
    startEvent(s, 'fog')
    run(s, warn + LOOK)
    expect([reach(s, man), reach(s, site)]).toEqual([FOG.least, 1])
  })

  it('dostřel se nemění, věž trefí i dál, než sama vidí, ale jen toho, koho vidí někdo z jejích', () => {
    const shot = (spotter: boolean): boolean => {
      const s = game()
      const tower = spawn(s, 0, 'watchTower', 20, 20)
      startEvent(s, 'fog')
      run(s, warn + LOOK)
      const far = defFor(s, tower).attack!.range
      const foe = spawn(s, 1, 'villager', 20 + far, 20)
      expect(far).toBeGreaterThan(defFor(s, tower).sight * FOG.sight + 0.5)
      if (spotter) spawn(s, 0, 'house', 20 + far, 23)
      run(s, LOOK)
      expect(canSee(s, 0, foe)).toBe(spotter)
      run(s, 5)
      return foe.hp < foe.maxHp
    }
    expect([shot(true), shot(false)]).toEqual([true, false])
  })

  it('s mapou bez mlhy války se výhled nemění', () => {
    const s = game('both', 'revealed')
    startEvent(s, 'fog')
    run(s, warn + LOOK)
    expect(sightFactor(s)).toBe(FOG.sight)
    expect([seesTile(s, 0, 20, 20), seesTile(s, 1, 0, 39)]).toEqual([true, true])
  })

  it('zkrátí výhled v Rázu Obojí a Drsné, v Pozitivní a Jen na efekt je jen na pohled', () => {
    const during = (mood: Mood): [boolean, number] => {
      const s = game(mood)
      const man = spawn(s, 0, 'scoutCavalry', 12, 12)
      const ev = startEvent(s, 'fog')!
      run(s, warn + LOOK)
      return [ev.show, reach(s, man) / defFor(s, man).sight]
    }
    for (const mood of ['both', 'harsh'] as const) expect(during(mood)[1], mood).toBeLessThan(0.7)
    for (const mood of ['good', 'show'] as const) expect(during(mood), mood).toEqual([true, 1])
  })

  it('spojenec vidí i v mlze to, co jeho spojenci, a taky o 40 % míň', () => {
    const map = emptyGame(40, 3)
    for (const [p, x, y] of [[0, 3, 36], [1, 36, 3], [2, 36, 36]]) spawn(map, p, 'townCenter', x, y)
    startFog(map, 'hidden')
    const s = game('both', 'hidden', map)
    s.pacts[0].state = 'ally' // hráči 0 a 1, třetí je nepřítel, jinak by zápas skončil
    const scout = spawn(s, 1, 'scoutCavalry', 20, 20)
    const { sight } = defFor(s, scout)
    const sees = (tiles: number): boolean[] => [0, 1, 2].map((p) => seesTile(s, p, 20 + scout.radius + tiles, 20))
    run(s, LOOK)
    expect(sees(sight)).toEqual([true, true, false])
    startEvent(s, 'fog')
    run(s, warn + LOOK)
    expect(sees(sight)).toEqual([false, false, false])
    expect(sees(Math.floor(sight * FOG.sight))).toEqual([true, true, false])
  })

  it('dvě mlhy naráz nezkrátí výhled dvakrát a varují jednou zprávou všechny', () => {
    const s = game()
    startEvent(s, 'fog')
    expect(s.news).toMatchObject([{ kind: 'omen', nature: 'fog', player: -1, to: [0, 1] }])
    expect(sightFactor(s)).toBe(1)
    startEvent(s, 'fog')
    s.tick += warn * SIM_HZ
    expect(sightFactor(s)).toBe(0.6)
  })

  it('podle mapy je to mlha, písečná bouře, nebo liják', () => {
    const looks = Object.fromEntries((Object.keys(MAPS) as MapType[]).map((m) => [m, fogLook(m)]))
    expect(looks).toEqual({ arabia: 'sand', blackForest: 'mist', goldRush: 'mist', yucatan: 'rain', coast: 'sand', rivers: 'mist', arena: 'mist', islands: 'rain' })
  })
})
