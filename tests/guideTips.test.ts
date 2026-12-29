import { describe, expect, it } from 'vitest'
import { applyCommand, step } from '@shared/sim/step'
import { GameState, spawn } from '@shared/sim/state'
import { GoalId } from '../client/src/guide/goals'
import { BOAR_CREW, TIP_GAP, TIP_SHOWN, Tips } from '../client/src/guide/tips'
import { emptyGame } from './helpers'

/** Vesnice, kde není co vytknout. */
function village(): GameState {
  const s = emptyGame(40)
  spawn(s, 0, 'townCenter', 8, 8)
  spawn(s, 0, 'villager', 12, 12).task = 'gather'
  Object.assign(s.players[0], { wood: 100, food: 100, gold: 100, stone: 100 })
  return s
}

/** Sekundu po sekundě, vrátí časy, kdy se rada poprvé objevila, a její text. */
function watch(tips: Tips, s: GameState, from: number, to: number, goal: GoalId | null = 'win', attackedAt = -1): [number, string][] {
  const out: [number, string][] = []
  let last: string | null = null
  for (let t = from; t <= to; t++) {
    const tip = tips.update(s, 0, goal, t === attackedAt, t)
    if (tip && tip !== last) out.push([t, tip])
    last = tip
  }
  return out
}

describe('rady podle situace', () => {
  it('když je všechno v pořádku, mlčí', () => {
    expect(watch(new Tips(), village(), 0, 600)).toEqual([])
  })

  it('kdo dlouho stojí, na toho upozorní nejvýš dvakrát a s odstupem', () => {
    const s = village()
    spawn(s, 0, 'villager', 14, 14)
    const said = watch(new Tips(), s, 0, 900)
    expect(said).toHaveLength(2)
    expect(said[0][0]).toBeGreaterThanOrEqual(20)
    expect(said[0][1]).toContain('nic nedělá')
    expect(said[1][0] - said[0][0]).toBeGreaterThan(TIP_GAP)
  })

  it('opuštěnou stavbu připomene, dokud na ní někdo nezačne dělat', () => {
    const s = village()
    const house = spawn(s, 0, 'house', 20, 20, 10)
    const said = watch(new Tips(), s, 0, 40)
    expect(said).toHaveLength(1)
    expect(said[0][1]).toContain('Dům')
    s.entities[1].goal = { type: 'assist', buildingId: house.id }
    expect(watch(new Tips(), s, 0, 600)).toEqual([])
  })

  it('na začátku o nečinných mlčí, první cíl říká totéž', () => {
    const s = village()
    spawn(s, 0, 'villager', 14, 14)
    expect(watch(new Tips(), s, 0, 100, 'sheep')).toEqual([])
  })

  it('kdo si poradí, tomu rada zmizí hned', () => {
    const s = village()
    const lazy = spawn(s, 0, 'villager', 14, 14)
    const tips = new Tips()
    const [[at]] = watch(tips, s, 0, 25)
    expect(tips.update(s, 0, 'win', false, 26)).not.toBeNull()
    lazy.task = 'gather'
    expect(tips.update(s, 0, 'win', false, at + 7)).toBeNull()
  })

  it('jinak zůstane jen chvíli', () => {
    const s = village()
    spawn(s, 0, 'villager', 14, 14)
    const tips = new Tips()
    const [[at]] = watch(tips, s, 0, 25)
    watch(tips, s, 26, at + TIP_SHOWN - 1)
    expect(tips.update(s, 0, 'win', false, at + TIP_SHOWN)).toBeNull()
  })

  it('plná populace: cena domu je z tabulky, rozestavěný dům radu umlčí', () => {
    const s = village()
    for (let i = 0; i < 4; i++) spawn(s, 0, 'villager', 14 + i, 14).task = 'gather'
    expect(watch(new Tips(), s, 0, 60)[0][1]).toContain('30 dřeva')
    expect(watch(new Tips(), s, 0, 60, 'house')).toEqual([])
    const house = spawn(s, 0, 'house', 20, 20, 5)
    s.entities[1].goal = { type: 'assist', buildingId: house.id }
    expect(watch(new Tips(), s, 0, 60)).toEqual([])
  })

  it('nevyužité suroviny pojmenuje', () => {
    const s = village()
    s.players[0].wood = 950
    expect(watch(new Tips(), s, 0, 60)[0][1]).toContain('dřeva')
  })

  it('útok ohlásí hned, i přes jinou radu', () => {
    const s = village()
    spawn(s, 0, 'villager', 14, 14)
    const said = watch(new Tips(), s, 0, 40, 'win', 23)
    expect(said.map(([t]) => t)).toContain(23)
    expect(said.at(-1)![1]).toContain('Útočí')
  })

  it('u živého kance varuje, u mrtvého ne', () => {
    const s = village()
    const boar = spawn(s, -1, 'boar', 15, 15)
    expect(watch(new Tips(), s, 0, 5)[0][1]).toContain(`${BOAR_CREW}`)
    boar.hp = 0
    expect(watch(new Tips(), s, 0, 5)).toEqual([])
  })

  it('tolik vesničanů, kolik radí, kance opravdu zvládne beze ztrát', () => {
    const s = village()
    s.entities = s.entities.filter((e) => e.kind !== 'villager')
    const boar = spawn(s, -1, 'boar', 18, 18)
    const crew = Array.from({ length: BOAR_CREW }, (_, i) => spawn(s, 0, 'villager', 14 + (i % 3), 14 + Math.floor(i / 3)))
    applyCommand(s, { type: 'attack', ids: crew.map((e) => e.id), targetId: boar.id })
    for (let t = 0; t < 600 && boar.hp > 0; t++) step(s, 0.05)
    expect(boar.hp).toBe(0)
    expect(s.entities.filter((e) => e.kind === 'villager')).toHaveLength(BOAR_CREW)
  })

  it('texty jsou krátké a bez pomlček', () => {
    const s = village()
    s.players[0].wood = 950
    spawn(s, 0, 'villager', 14, 14)
    spawn(s, -1, 'boar', 15, 15)
    const all = watch(new Tips(), s, 0, 900, 'win', 300)
    expect(all.length).toBeGreaterThan(5)
    for (const [, t] of all) {
      expect(t.length).toBeLessThan(150)
      expect(t).not.toMatch(/[—–]|  /)
    }
  })
})
