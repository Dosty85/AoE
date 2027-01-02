import { describe, expect, it } from 'vitest'
import { LEASH } from '@shared/constants'
import { spawn } from '@shared/sim/state'
import { applyCommand, step } from '@shared/sim/step'
import { emptyGame, newMatch, putResource, run } from './helpers'

describe('N-04: obrana', () => {
  it('napadený vesničan se brání a pak dál těží', () => {
    const s = emptyGame()
    spawn(s, 0, 'townCenter', 17, 17)
    putResource(s.map, 5, 5, 'wood', 1000)
    const mine = [4, 5, 6].map((x) => spawn(s, 0, 'villager', x, 7))
    applyCommand(s, { type: 'gather', ids: mine.map((e) => e.id), gx: 5, gy: 5 })
    run(s, 2)
    const foe = spawn(s, 1, 'villager', 5, 8)
    applyCommand(s, { type: 'attack', ids: [foe.id], targetId: mine[1].id })
    run(s, 3)
    expect(foe.hp).toBeLessThan(foe.maxHp)
    applyCommand(s, { type: 'demolish', id: foe.id })
    run(s, 3)
    expect(mine.map((e) => [e.task, e.target])).toEqual([['gather', null], ['gather', null], ['gather', null]])
  })

  it('nečinní vojáci poblíž přijdou na pomoc', () => {
    const s = emptyGame(30)
    const v = spawn(s, 0, 'villager', 10, 10)
    const guard = spawn(s, 0, 'soldier', 10, 18)
    const foe = spawn(s, 1, 'soldier', 10, 9)
    applyCommand(s, { type: 'attack', ids: [foe.id], targetId: v.id })
    run(s, 1)
    expect(guard.target).toBe(foe.id)
  })

  it('vesničan po ručním útoku sám nic dalšího nenapadne', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 5, 5)
    const foe = spawn(s, 1, 'house', 7, 5)
    foe.hp = 2
    const other = spawn(s, 1, 'house', 9, 5)
    applyCommand(s, { type: 'attack', ids: [v.id], targetId: foe.id })
    run(s, 8)
    expect(s.entities).not.toContain(foe)
    expect([v.target, other.hp]).toEqual([null, other.maxHp])
  })

  it('voják nepronásleduje do nekonečna a vrátí se', () => {
    const s = emptyGame(60)
    const a = spawn(s, 0, 'soldier', 10, 10)
    const prey = spawn(s, 1, 'villager', 13, 10)
    applyCommand(s, { type: 'move', ids: [prey.id], tx: 55, ty: 10 })
    let far = 0
    for (let i = 0; i < 20 * 25; i++) {
      step(s, 0.05)
      far = Math.max(far, a.x - 10)
    }
    expect(far).toBeGreaterThan(3)
    expect(far).toBeLessThan(LEASH + 1)
    expect([a.x, a.y]).toEqual([10, 10])
  })

  it('na rozkaz pronásleduje dál a cestu si opravuje', () => {
    const s = emptyGame(60)
    const a = spawn(s, 0, 'soldier', 10, 10)
    const prey = spawn(s, 1, 'villager', 13, 10)
    applyCommand(s, { type: 'move', ids: [prey.id], tx: 40, ty: 30 })
    applyCommand(s, { type: 'attack', ids: [a.id], targetId: prey.id })
    run(s, 30)
    expect(prey.hp).toBeLessThan(prey.maxHp)
  })

  it('odříznutý cíl jednotku nezasekne', () => {
    const s = emptyGame()
    for (let y = 0; y < 20; y++) s.map.tiles[y * 20 + 10].blocked = true
    const a = spawn(s, 0, 'soldier', 5, 5)
    const foe = spawn(s, 1, 'villager', 15, 5)
    applyCommand(s, { type: 'attack', ids: [a.id], targetId: foe.id })
    run(s, 1)
    expect([a.target, a.path]).toEqual([null, []])
  })
})

describe('N-07: Town Center a začátek hry', () => {
  it('střílí šípy, poškození dopadne až s nimi', () => {
    const s = emptyGame()
    spawn(s, 0, 'townCenter', 5, 5)
    const foe = spawn(s, 1, 'villager', 11, 5)
    step(s, 0.05)
    expect(s.shots).toMatchObject([{ kind: 'arrow', from: { x: 5, y: 5 }, to: { x: 11, y: 5 }, target: foe.id }])
    expect(foe.hp).toBe(foe.maxHp)
    run(s, 0.8)
    expect(foe.hp).toBeLessThan(foe.maxHp)
  })

  it('rozestavěné nestřílí', () => {
    const s = emptyGame()
    spawn(s, 0, 'townCenter', 5, 5, 60)
    spawn(s, 1, 'villager', 8, 5)
    run(s, 2)
    expect(s.shots).toEqual([])
  })

  /** Hráč 1 jen stojí, hráč 0 pošle na jeho Town Center dané síly. */
  const assault = (soldiers: number, villagers: number, seconds: number) => {
    const s = newMatch()
    s.entities = s.entities.filter((e) => (e.owner === 1 && e.kind !== 'scoutCavalry') || e.kind === 'townCenter')
    const tc = s.entities.find((e) => e.owner === 1 && e.kind === 'townCenter')!
    const ids = [
      ...Array.from({ length: soldiers }, (_, i) => spawn(s, 0, 'soldier', 22 + (i % 6), 22 + Math.floor(i / 6)).id),
      ...Array.from({ length: villagers }, (_, i) => spawn(s, 0, 'villager', 21, 22 + i).id),
    ]
    applyCommand(s, { type: 'attack', ids, targetId: tc.id })
    for (let t = 0; t < seconds; t += 0.05) {
      step(s, 0.05)
      if (s.over) return { won: s.winners.includes(0), at: t, left: s.entities.filter((e) => ids.includes(e.id)).length }
    }
    return { won: false, at: seconds, left: s.entities.filter((e) => ids.includes(e.id)).length }
  }

  it('výpad pěti úvodních jednotek selže i proti nečinnému hráči', () => {
    expect(assault(2, 3, 120)).toMatchObject({ won: false, left: 0 })
    expect(assault(5, 0, 120)).toMatchObject({ won: false, left: 0 })
  })

  it('dvacet vojáků Town Center zboří, ale ne do minuty', () => {
    const r = assault(20, 0, 240)
    expect(r.won).toBe(true)
    expect(r.at).toBeGreaterThan(40)
  })

  it('pár vojáků by i nebráněné Town Center bouralo přes minutu', () => {
    const s = emptyGame()
    const tc = spawn(s, 1, 'townCenter', 10, 10)
    const ids = Array.from({ length: 6 }, (_, i) => spawn(s, 0, 'soldier', 5 + i, 5))
    applyCommand(s, { type: 'attack', ids: ids.map((e) => e.id), targetId: tc.id })
    for (let i = 0; i < 20 * 60; i++) {
      for (const e of ids) e.hp = e.maxHp
      step(s, 0.05)
    }
    expect(tc.hp).toBeGreaterThan(0)
  })
})
