import { describe, expect, it } from 'vitest'
import { applyCommand } from '@shared/sim/step'
import { emptyGame, run } from './helpers'

/**
 * Známé chyby z docs/plan/01-AUDIT.md. `it.fails` projde jen dokud chyba existuje;
 * po opravě začne padat a test patří přepnout na běžné `it`.
 */
describe('známé chyby', () => {
  it.fails('A14: budova se bez vesničana nepostaví', () => {
    const s = emptyGame()
    applyCommand(s, { type: 'build', ids: [], player: 0, kind: 'house', gx: 5, gy: 5 })
    run(s, 30)
    expect(s.entities.some((e) => e.kind === 'house' && e.buildLeft <= 0)).toBe(false)
  })
})
