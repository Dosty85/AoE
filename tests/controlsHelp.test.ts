import { describe, expect, it } from 'vitest'
import { FIXED } from '../client/src/input/hotkeys'
import { controlsHelp } from '../client/src/ui/controlsText'

describe('přehled ovládání', () => {
  const text = (wasd: boolean): string => JSON.stringify(controlsHelp(wasd))

  it('zmíní každou pevnou klávesu', () => {
    const names: Record<string, string> = { KeyH: 'H', Period: '.', Comma: ',', Space: 'Mezerník', Escape: 'Esc', Delete: 'Delete', KeyP: 'P' }
    const keys = controlsHelp(false).flatMap((g) => g.rows.flatMap(([k]) => k))
    for (const code of Object.keys(FIXED)) expect(keys, code).toContain(names[code] ?? code)
  })

  it('WASD nabízí jen tomu, kdo je má zapnuté', () => {
    expect(text(true)).toContain('"W"')
    expect(text(false)).not.toContain('"W"')
  })

  it('je bez dlouhých pomlček', () => expect(text(true)).not.toMatch(/[—–]/))
})
