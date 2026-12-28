import { describe, expect, it } from 'vitest'
import { spawn } from '@shared/sim/state'
import { applyCommand, step } from '@shared/sim/step'
import { tileToWorld, worldToTile } from '../client/src/render/iso'
import { emptyGame, putResource, run } from './helpers'

/**
 * Známé chyby z docs/plan/01-AUDIT.md. `it.fails` projde jen dokud chyba existuje;
 * po opravě začne padat a test patří přepnout na běžné `it`.
 */
describe('známé chyby', () => {
  it.fails('A1: klik kamkoli do dlaždice vrátí tu dlaždici', () => {
    const w = tileToWorld(10 - 0.3, 10 - 0.3)
    expect(worldToTile(w.x, w.y)).toEqual({ gx: 10, gy: 10 })
  })

  it.fails('A13: náklad dřeva se při přechodu na zlato nepřemění', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 5, 5)
    Object.assign(v, { carry: 9, carryKind: 'wood' })
    putResource(s.map, 6, 5, 'gold')
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 6, gy: 5 })
    step(s, 0.05)
    expect(v.carry).toBeLessThan(1)
  })

  it.fails('A14: budova se bez vesničana nepostaví', () => {
    const s = emptyGame()
    applyCommand(s, { type: 'build', player: 0, kind: 'house', gx: 5, gy: 5 })
    run(s, 30)
    expect(s.entities.some((e) => e.kind === 'house' && e.buildLeft <= 0)).toBe(false)
  })

  it.fails('A16: Town Center necvičí vojáky', () => {
    const s = emptyGame()
    const tc = spawn(s, 0, 'townCenter', 5, 5)
    applyCommand(s, { type: 'train', buildingId: tc.id, unit: 'soldier' })
    expect(tc.queue).toEqual([])
  })
})
