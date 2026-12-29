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
    { settings: defaultSettings(), state, me: 0, command: (c) => void sent.push(c), tick: () => undefined, paused: null, pause: () => undefined },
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

  it('zeď se táhne a na co nejsou suroviny, to řekne', () => {
    const { state, sent, refused, commander, vil } = setup()
    state.players[0].wood = 6
    commander.select([vil.id])
    commander.runSlot(13, false)
    commander.runSlot(13, false)
    commander.runSlot(0, false)
    commander.placement.from = { gx: 6, gy: 6 }
    commander.place(10, 6, false)
    expect(sent).toEqual([{ type: 'buildLine', ids: [vil.id], player: 0, kind: 'palisadeWall', gx: 6, gy: 6, tx: 10, ty: 6 }])
    commander.placement.start('palisadeWall')
    state.players[0].wood = 0
    commander.place(12, 6, false)
    expect(refused).toEqual(['Na zeď nejsou suroviny'])
  })

  it('schování: zamíří se klikem, mimo budovu se odmítne, posádka se pustí ven', () => {
    const { state, sent, refused, commander, vil } = setup()
    const tc = spawn(state, 0, 'townCenter', 12, 12)
    const hover = (own: typeof tc | null) => ({ own, enemy: null, resource: null, ground: { gx: 12, gy: 12 } })
    commander.select([vil.id])
    commander.runSlot(12, false)
    expect(commander.aim).toBe('garrison')
    commander.issue(hover(null))
    expect(refused).toEqual(['Tam se schovat nejde'])
    commander.issue(hover(tc), true)
    expect(sent).toEqual([{ type: 'garrison', ids: [vil.id], targetId: tc.id }])
    tc.garrison.push(vil)
    commander.select([tc.id])
    commander.runSlot(12, false)
    expect(sent[1]).toEqual({ type: 'ungarrison', id: tc.id })
  })

  it('se Shiftem jde rozkaz do fronty a míří se dál, dokud se Shift nepustí', () => {
    const { state, sent, commander } = setup()
    const m = spawn(state, 0, 'soldier', 3, 2)
    const at = (gx: number, gy: number) => ({ own: null, enemy: null, resource: null, ground: { gx, gy } })
    commander.select([m.id])
    commander.issue(at(8, 8), false, true)
    expect(sent.pop()).toEqual({ type: 'move', ids: [m.id], tx: 8, ty: 8, queue: true })
    commander.runSlot(13, false)
    expect(commander.aim).toBe('patrol')
    commander.issue(at(9, 9), false, true)
    expect(sent.pop()).toEqual({ type: 'patrol', ids: [m.id], tx: 9, ty: 9, queue: true })
    expect(commander.aim).toBe('patrol')
    commander.shiftUp()
    expect(commander.aim).toBe(null)
    commander.runSlot(13, false)
    commander.shiftUp()
    commander.issue(at(9, 9))
    expect(sent.pop()).toEqual({ type: 'patrol', ids: [m.id], tx: 9, ty: 9 })
  })

  it('postoj se pošle hned a jen těm, kdo ho mají, doprovod čeká na klik na svého', () => {
    const { state, sent, refused, commander, vil } = setup()
    const [m, monk] = [spawn(state, 0, 'soldier', 3, 2), spawn(state, 0, 'monk', 4, 2)]
    const on = (own: typeof m | null) => ({ own, enemy: null, resource: null, ground: { gx: 9, gy: 9 } })
    commander.select([m.id, monk.id])
    commander.runSlot(2, true)
    expect(sent.pop()).toEqual({ type: 'stance', ids: [m.id], stance: 'stand' })
    commander.runSlot(4, false)
    commander.issue(on(null))
    expect(refused).toEqual(['Doprovodit jde jen vlastní nebo spojenecká jednotka či budova'])
    commander.runSlot(4, false)
    commander.issue(on(vil))
    expect(sent.pop()).toEqual({ type: 'guard', ids: [m.id], targetId: vil.id })
  })

  it('formaci dostanou jen ti, kdo ji umějí, útok na zem jen stroje a moc blízko se odmítne', () => {
    const { state, sent, refused, commander, vil } = setup()
    const [m, g] = [spawn(state, 0, 'soldier', 3, 2), spawn(state, 0, 'mangonel', 4, 4)]
    const at = (gx: number, gy: number) => ({ own: null, enemy: null, resource: null, ground: { gx, gy } })
    commander.select([m.id, g.id])
    commander.runSlot(5, false)
    expect(sent.pop()).toEqual({ type: 'formation', ids: [m.id, g.id], formation: 'line' })
    commander.runSlot(9, false)
    expect(commander.aim).toBe('attackGround')
    commander.issue(at(5, 4))
    expect(refused).toEqual(['Tak blízko stroj nedostřelí, zamiř dál nebo s ním popojeď'])
    commander.runSlot(9, false)
    commander.issue(at(12, 4))
    expect(sent).toEqual([{ type: 'attackGround', ids: [g.id], tx: 12, ty: 4 }])
    expect(vil.formation).toBe('none')
  })

  it('stavba se Shiftem se zařadí, poslední bez něj ne', () => {
    const { sent, commander, vil } = setup()
    commander.select([vil.id])
    commander.runSlot(0, false)
    commander.place(8, 8, true)
    commander.place(12, 8, false)
    expect(sent.map((c) => 'queue' in c && c.queue)).toEqual([true, false])
  })

  it('kdo se schoval, zůstane ve své skupině', () => {
    const { state, commander, vil } = setup()
    const tc = spawn(state, 0, 'townCenter', 12, 12)
    commander.select([vil.id])
    commander.runKey({ type: 'group', op: 'set', n: 1 })
    state.entities = [tc]
    tc.garrison.push(vil)
    commander.select([])
    commander.runKey({ type: 'group', op: 'recall', n: 1 })
    expect(commander.selected.size).toBe(0)
    tc.garrison = []
    state.entities = [vil, tc]
    commander.runKey({ type: 'group', op: 'recall', n: 1 })
    expect([...commander.selected]).toEqual([vil.id])
  })

  it('výběr je pořád tentýž objekt, zvuky si ho drží', () => {
    const { commander, vil } = setup()
    const { selected } = commander
    commander.select([vil.id])
    expect(commander.selected).toBe(selected)
    expect([...selected]).toEqual([vil.id])
  })
})

describe('pocestní', () => {
  it('proč najmout nejde, se řekne nahlas; Alt nad kupcem okrade a jinde dál schovává', () => {
    const { state, sent, refused, commander } = setup()
    const sol = spawn(state, 0, 'soldier', 3, 2)
    const merc = Object.assign(spawn(state, -1, 'manAtArms', 9, 9), { neutral: true })
    const merchant = Object.assign(spawn(state, -1, 'merchant', 12, 9), { neutral: true, carry: 150 })
    const on = (stranger: typeof merc | null) => ({ own: null, enemy: null, stranger, resource: null, ground: { gx: 9, gy: 9 } })
    commander.select([sol.id])
    state.players[0].gold = 10
    commander.issue(on(merc))
    expect([sent, refused]).toEqual([[], ['Nemáš 80 zlata.']])
    state.players[0].gold = 80
    commander.issue(on(merc))
    expect(sent.pop()).toEqual({ type: 'visit', ids: [sol.id], targetId: merc.id })
    commander.issue(on(merchant), true)
    expect(sent.pop()).toEqual({ type: 'visit', ids: [sol.id], targetId: merchant.id })
    merchant.carry = 0
    commander.issue(on(merchant), true)
    commander.issue(on(null), true)
    expect(refused).toEqual(['Nemáš 80 zlata.', 'Už ho někdo okradl.', 'Tam se schovat nejde'])
  })
})
