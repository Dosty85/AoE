import { defaultSettings } from '@shared/match'
import { describe, expect, it } from 'vitest'
import { spawn } from '@shared/sim/state'
import { Command } from '@shared/sim/step'
import { Commander } from '../client/src/game/commander'
import { emptyGame } from './helpers'

function setup() {
  const state = emptyGame()
  const sent: Command[] = []
  const refused: string[] = []
  const commander = new Commander(
    { settings: defaultSettings(), state, me: 0, command: (c) => void sent.push(c), tick: () => undefined },
    { refuse: (text) => void refused.push(text), confirm: () => undefined, centerOn: () => undefined },
  )
  return { state, sent, refused, commander, vil: spawn(state, 0, 'villager', 2, 2) }
}

describe('odmítnuté akce', () => {
  it('stavba na obsazeném místě se ohlásí a umisťuje se dál', () => {
    const { state, sent, refused, commander, vil } = setup()
    spawn(state, 0, 'house', 8, 8)
    commander.select([vil.id])
    commander.runSlot(0, false)
    commander.place(8, 8, false)
    expect(refused).toEqual(['Tady stavět nejde'])
    expect(commander.placement.kind).toBe('house')
    commander.place(12, 8, false)
    expect(sent).toEqual([{ type: 'build', ids: [vil.id], player: 0, kind: 'house', gx: 12, gy: 8 }])
    expect(refused).toHaveLength(1)
  })

  it('bez surovin řekne, co chybí, a nic nepošle', () => {
    const { state, sent, refused, commander, vil } = setup()
    state.players[0].wood = 0
    commander.select([vil.id])
    commander.runSlot(0, false)
    expect(refused).toEqual(['Chybí 30 dřeva'])
    expect(sent).toEqual([])
  })

  it('výběr je pořád tentýž objekt, zvuky si ho drží', () => {
    const { commander, vil } = setup()
    const { selected } = commander
    commander.select([vil.id])
    expect(commander.selected).toBe(selected)
    expect([...selected]).toEqual([vil.id])
  })
})
