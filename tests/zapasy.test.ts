import { describe, expect, it } from 'vitest'
import { SIM_HZ } from '@shared/constants'
import { defaultSettings } from '@shared/match'
import { startEvent } from '@shared/sim/nature'
import { harm } from '@shared/sim/nature/harm'
import { createMatch } from '@shared/sim/setup'
import { Entity, GameState, spawn } from '@shared/sim/state'
import { step } from '@shared/sim/step'
import { watcher } from '../tools/zapasy'

function match(): GameState {
  const [p] = defaultSettings().players
  const s = createMatch(defaultSettings({ mapType: 'arabia', size: 72, seed: 3, legends: true, nature: 'off', players: [{ ...p }, { ...p }] }), 3)
  s.tick = 10 * 60 * SIM_HZ
  return s
}

/** Dojde až k obrovi na mapě. */
function withGiant(): { s: GameState; giant: Entity; w: ReturnType<typeof watcher> } {
  const s = match()
  const w = watcher(s)
  startEvent(s, 'giant', 1)
  for (;;) {
    step(s, 0.05)
    w.look()
    const giant = s.entities.find((e) => e.kind === 'giant')
    if (giant) return { s, giant, w }
  }
}

describe('měření zápasů', () => {
  it('pozná skoleného obra i v kroku, kdy zmizí', () => {
    const { s, giant, w } = withGiant()
    giant.hp = 60
    for (let k = 0; k < 12; k++) spawn(s, 0, 'champion', Math.min(70, Math.max(1, giant.x + (k % 4) - 2)), Math.min(70, Math.max(1, giant.y + Math.floor(k / 4))))
    for (let i = 0; i < 60 * SIM_HZ && s.entities.includes(giant); i++) {
      step(s, 0.05)
      w.look()
    }
    expect(giant.hp).toBeLessThanOrEqual(0)
    expect(w.wild.giant!.by).toEqual([0])
  })

  it('kdo odešel, skolený není', () => {
    const { s, giant, w } = withGiant()
    s.entities = s.entities.filter((e) => e !== giant)
    for (let i = 0; i < 20; i++) w.look()
    expect(w.wild.giant!.by).toBeNull()
  })

  it('mrtvý od blesku není ztráta od nájezdníků, ani když jsou na mapě', () => {
    const s = match()
    const w = watcher(s)
    const ev = startEvent(s, 'raid', 1)!
    while (!s.nature!.bands.length) {
      step(s, 0.05)
      w.look()
    }
    const band = s.nature!.bands[0]
    const man = s.entities.find((e) => band.ids.includes(e.id))!
    const [far, near, bitten] = [[40, 0], [1, 0], [1, 1]].map(([dx, dy]) => spawn(s, 1, 'villager', man.x > 36 ? man.x - dx : man.x + dx, man.y + dy))
    w.look()
    for (const e of [far, near]) harm(s, ev, e, 100)
    Object.assign(bitten, { hp: 0, hurtBy: -2 })
    w.look()
    expect(w.wild.lost[1]).toEqual({ raid: 1, giant: 0, other: 2 })
  })
})
