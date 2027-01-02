import { defaultSettings } from '@shared/match'
import { describe, expect, it } from 'vitest'
import { spawn } from '@shared/sim/state'
import { Command } from '@shared/sim/step'
import { Commander } from '../client/src/game/commander'
import { CARD_SIZE } from '../client/src/input/commandCard'
import { keyAction } from '../client/src/input/hotkeys'
import { emptyGame, flood } from './helpers'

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

it('zámek platí pro všechny vybrané hotové brány', () => {
  const { state, sent, commander } = setup()
  const gates = [spawn(state, 0, 'gate', 5, 5), spawn(state, 0, 'palisadeGate', 5, 9), spawn(state, 0, 'gate', 5, 13, 20)]
  commander.select(gates.map((g) => g.id))
  gates[0].locked = true
  commander.runSlot(10, false)
  gates[1].locked = true
  commander.runSlot(10, false)
  expect(sent).toEqual([true, false].flatMap((on) => gates.slice(0, 2).map(({ id }) => ({ type: 'lock', id, on }))))
})

it('zámek brány nemá klávesu, ostatní příkazy na stejném poli ano', () => {
  const { state, sent, commander } = setup()
  const [gate, hall] = [spawn(state, 0, 'gate', 5, 5), spawn(state, 0, 'townCenter', 12, 12)]
  const press = () => commander.runKey(keyAction({ code: 'KeyZ', ctrl: false, alt: false, shift: false, meta: false }, false) as { type: 'slot'; index: number; many: boolean })
  for (const locked of [false, true]) {
    gate.locked = locked
    commander.select([gate.id])
    for (let index = 0; index < CARD_SIZE; index++) if (commander.card()[index]?.id !== 'demolish') commander.runKey({ type: 'slot', index, many: false })
    press()
  }
  expect(sent).toEqual([])
  commander.select([hall.id])
  press()
  expect(sent).toEqual([{ type: 'bell', player: 0, on: true }])
})

describe('oběť', () => {
  const at = { gx: 20, gy: 20 }
  function altar() {
    const it = setup()
    it.state.map = emptyGame(40).map
    Object.assign(it.state.players[0], { food: 999, wood: 999, gold: 999 })
    const site = { id: 900, kind: 'altar' as const, x: 20, y: 20, radius: 1, readyAt: 0, wrath: 0.1 }
    it.state.seenSites = [site]
    const hover = { own: null, enemy: null, resource: null, site, ground: at }
    const click = (): void => void it.commander.issue(hover)
    return { ...it, site, hover, click, add: (kind: 'villager' | 'monk' | 'soldier', x: number, busy = false) => Object.assign(spawn(it.state, 0, kind, x, 20), busy && { task: 'gather' }) }
  }
  const sent = (id: number, gift: string) => ({ type: 'visit', ids: [id], targetId: 900, gift })

  it('pravý klik vesničanem nebo mnichem otevře panel obětiště a nosiče si pamatuje', () => {
    for (const kind of ['villager', 'monk'] as const) {
      const it = altar()
      const [far, near] = [it.add(kind, 5), it.add(kind, 12)]
      it.add('villager', 22) // blíž, ale nevybraný
      it.commander.select([far.id, near.id])
      it.click()
      expect(it.sent).toEqual([])
      expect(it.commander.viewed).toEqual({ site: 900, by: near.id })
      expect(it.commander.card().slice(0, 3).map((i) => i?.id)).toEqual(['offer:food', 'offer:wood', 'offer:gold'])
      it.commander.runSlot(2, false)
      expect(it.sent).toEqual([sent(near.id, 'gold')])
      expect(it.commander.viewed).toMatchObject({ site: 900 }) // panel zůstane
    }
  })

  it('voják na obětiště jen dojde', () => {
    const it = altar()
    it.commander.select([it.add('soldier', 12).id])
    it.click()
    expect(it.sent).toMatchObject([{ type: 'move' }])
  })

  it('smíšená skupina k obětišti dojde jako vojáci, výběr jí zůstane a hráč ví, kdo oběť přinese', () => {
    const it = altar()
    const ids = [it.add('soldier', 12), it.add('soldier', 13), it.add('villager', 14)].map((e) => e.id)
    it.commander.select(ids)
    expect(it.commander.orderFor(it.hover)).toMatchObject({ kind: 'move', note: 'Oběť přinese jen vesničan nebo mnich, vyber ho samotného' })
    it.click()
    expect(it.sent).toEqual([{ type: 'move', ids, tx: 20, ty: 20 }])
    expect([...it.commander.selected]).toEqual(ids)
    expect(it.commander.viewed).toBeNull()
    expect(it.refused).toEqual([])
  })

  it('bez vybraného nese nejbližší nečinný vesničan nebo mnich, jinak nejbližší vesničan', () => {
    const it = altar()
    it.vil.task = 'gather'
    const [busy, monk, idle] = [it.add('villager', 18, true), it.add('monk', 10), it.add('villager', 8)]
    const offer = (): unknown => {
      it.sent.length = 0
      it.commander.inspect({ site: 900 })
      it.commander.runSlot(0, false)
      return it.sent[0]
    }
    expect(offer()).toEqual(sent(monk.id, 'food'))
    monk.task = 'gather'
    expect(offer()).toEqual(sent(idle.id, 'food'))
    idle.task = 'gather'
    expect(offer()).toEqual(sent(busy.id, 'food'))
    // kdo už oběť nese, tomu se jen změní, další se kvůli ní neposílá
    it.vil.goal = { type: 'visit', targetId: 900, gift: 'wood' }
    expect(offer()).toEqual(sent(it.vil.id, 'food'))
  })

  it('zapamatovaný nosič, který mezitím padl, se nahradí', () => {
    const it = altar()
    const [man, other] = [it.add('villager', 16), it.add('villager', 14)]
    it.commander.select([man.id])
    it.click()
    it.state.entities = it.state.entities.filter((e) => e !== man)
    it.commander.runSlot(1, false)
    expect(it.sent).toEqual([sent(other.id, 'wood')])
  })

  it('přes vodu nikoho neposílá a řekne to', () => {
    const it = altar()
    flood(it.state.map, 15, 0, 16, 39)
    it.commander.inspect({ site: 900 })
    it.commander.runSlot(0, false)
    expect(it.sent).toEqual([])
    expect(it.refused).toEqual(['K obětišti se nikdo pěšky nedostane, převez někoho lodí'])
    const here = it.add('villager', 25, true)
    it.commander.runSlot(0, false)
    expect(it.sent).toEqual([sent(here.id, 'food')])
  })
})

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
