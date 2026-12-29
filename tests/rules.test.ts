import { describe, expect, it } from 'vitest'
import { BASE_POP } from '@shared/constants'
import { popCap, spawn } from '@shared/sim/state'
import { applyCommand, step } from '@shared/sim/step'
import { trainBlock } from '@shared/sim/availability'
import { LocalDriver } from '../client/src/game/driver'
import { emptyGame, newMatch, putResource, run } from './helpers'

describe('H-01: cesta k cíli', () => {
  it('z výchozí základny se dá těžit po kliknutí na kterýkoli zdroj', () => {
    const stuck: string[] = []
    const ref = newMatch().map
    ref.tiles.forEach((t, i) => {
      if (!t.resource) return
      const s = newMatch()
      const v = s.entities.find((e) => e.kind === 'villager')!
      s.entities = s.entities.filter((e) => e.owner === 0)
      s.players.pop() // bez soupeře, ať boj a konec hry neruší
      const [gx, gy] = [i % ref.size, Math.floor(i / ref.size)]
      applyCommand(s, { type: 'gather', ids: [v.id], gx, gy })
      for (let k = 0; k < 20 * 40 && v.carry === 0; k++) step(s, 0.05)
      if (v.carry === 0) stuck.push(`${gx},${gy}`)
    })
    expect(stuck).toEqual([])
  })

  it('strom uprostřed lesa nahradí nejbližším dostupným', () => {
    const s = emptyGame()
    for (let y = 8; y <= 12; y++) for (let x = 8; x <= 12; x++) putResource(s.map, x, y, 'wood')
    const v = spawn(s, 0, 'villager', 2, 10)
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 10, gy: 10 })
    run(s, 6)
    expect(v.carry).toBeGreaterThan(0)
    expect(v.gather!.kind).toBe('wood')
  })

  it('úplně uzavřený zdroj vesničana nezasekne, zůstane volný', () => {
    const s = emptyGame()
    putResource(s.map, 10, 10, 'gold')
    for (let y = 8; y <= 12; y++)
      for (let x = 8; x <= 12; x++) if (Math.max(Math.abs(x - 10), Math.abs(y - 10)) === 2) s.map.tiles[y * 20 + x].blocked = true
    const v = spawn(s, 0, 'villager', 2, 10)
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 10, gy: 10 })
    run(s, 1)
    expect(v.task).toBe('idle')
  })

  it('na nedostupné místo dojde, co nejblíž to jde', () => {
    const s = emptyGame()
    for (let y = 0; y < 20; y++) s.map.tiles[y * 20 + 10].blocked = true
    const v = spawn(s, 0, 'villager', 2, 10)
    applyCommand(s, { type: 'move', ids: [v.id], tx: 15, ty: 10 })
    run(s, 6)
    expect([v.x, v.y]).toEqual([9, 10])
  })
})

describe('útok na budovu', () => {
  it.each([[2, 2], [10, 2], [18, 2], [2, 10], [18, 10], [2, 18], [10, 18], [18, 18]])(
    'voják z %i,%i začne Town Center poškozovat',
    (x, y) => {
      const s = emptyGame()
      const tc = spawn(s, 1, 'townCenter', 10, 10)
      const v = spawn(s, 0, 'soldier', x, y)
      applyCommand(s, { type: 'attack', ids: [v.id], targetId: tc.id })
      run(s, 12)
      expect(tc.hp).toBeLessThan(tc.maxHp)
    },
  )
})

describe('H-02: změna suroviny', () => {
  it('nedonesené dřevo se zahodí, nepromění se ve zlato', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 5, 5)
    Object.assign(v, { carry: 9, carryKind: 'wood' })
    putResource(s.map, 6, 5, 'gold')
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 6, gy: 5 })
    step(s, 0.05)
    expect(v.carryKind).toBe('gold')
    expect(v.carry).toBeLessThan(1)
  })

  it('stejná surovina se dál sčítá', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 5, 5)
    Object.assign(v, { carry: 5, carryKind: 'gold' })
    putResource(s.map, 6, 5, 'gold')
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 6, gy: 5 })
    step(s, 0.05)
    expect(v.carry).toBeGreaterThan(5)
  })
})

describe('nový příkaz ruší starý', () => {
  it('těžba zruší předchozí útok', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 5, 5)
    const foe = spawn(s, 1, 'villager', 15, 15)
    putResource(s.map, 7, 5, 'wood')
    applyCommand(s, { type: 'attack', ids: [v.id], targetId: foe.id })
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 7, gy: 5 })
    expect(v.target).toBe(null)
  })
})

describe('H-04: výcvik a populace', () => {
  it('každá budova cvičí jen své jednotky', () => {
    const s = emptyGame()
    const tc = spawn(s, 0, 'townCenter', 5, 5)
    const bar = spawn(s, 0, 'barracks', 10, 10)
    expect(trainBlock(s, tc, 'soldier')).toEqual({ why: 'wrongBuilding' })
    expect(trainBlock(s, bar, 'villager')).toEqual({ why: 'wrongBuilding' })
    applyCommand(s, { type: 'train', buildingId: tc.id, unit: 'soldier' })
    expect(tc.queue).toEqual([])
  })

  it('domy nezvednou populaci přes strop', () => {
    const s = emptyGame(40)
    expect(s.maxPop).toBe(200)
    for (let i = 0; i < 65; i++) spawn(s, 0, 'house', i % 40, Math.floor(i / 40))
    expect(BASE_POP + 65 * 5).toBeGreaterThan(300)
    for (const max of [100, 200, 300]) {
      s.maxPop = max
      expect(popCap(s, 0)).toBe(max)
    }
  })
})

describe('H-05: pevný krok', () => {
  it('po 5 sekundách je hra stejná při 10, 60 i 144 FPS', () => {
    const play = (fps: number) => {
      const d = new LocalDriver()
      for (let i = 0; i < fps * 5; i++) d.tick(1 / fps)
      return { tick: d.state.tick, ents: d.state.entities.map((e) => [e.id, e.x, e.y, e.hp]) }
    }
    const ref = play(20)
    expect(ref.tick).toBe(100)
    for (const fps of [10, 60, 144]) expect(play(fps)).toEqual(ref)
  })
})
