import { beforeEach, describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { BLAZE } from '@shared/data/nature'
import { defaultSettings } from '@shared/match'
import { NatureEvent, natureSystem, startEvent, startNature } from '@shared/sim/nature'
import { canSee, startFog } from '@shared/sim/sight'
import { createState, Entity, GameState, spawn } from '@shared/sim/state'
import { step } from '@shared/sim/step'
import { SnapMsg, SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { capture, soundEvents } from '../client/src/audio/events'
import { Alerts } from '../client/src/game/alerts'
import { fireText } from '../client/src/ui/newsText'
import { freeGame, run } from './helpers'

// Co klient hráče 0 ohlásí, když mu ubližuje příroda, a co, když na něj někdo útočí. Vše přes snapshot.

let s: GameState
let ev: NatureEvent
let house: Entity
let man: Entity

beforeEach(() => {
  s = freeGame(2, 60)
  const [player] = defaultSettings().players
  startNature(s, defaultSettings({ nature: 'high', players: [player, player] }), 1)
  s.nature!.nextAt = Infinity
  s.tick = 600 * SIM_HZ
  house = spawn(s, 0, 'house', 30, 30)
  man = spawn(s, 0, 'villager', 35, 30)
  ev = startEvent(s, 'storm', 0)!
  Object.assign(ev, { at: { x: 30, y: 30 }, on: s.tick - 1, until: s.tick + 90 * SIM_HZ })
})

function client(state: GameState) {
  const [encoder, decoder, alerts] = [new SnapshotEncoder(0), new SnapshotDecoder(0), new Alerts(0)]
  const view = createState({ ...state.map, tiles: state.map.tiles.map((t) => ({ ...t })) })
  const sync = (): SnapMsg => {
    const msg = JSON.parse(JSON.stringify(encoder.encode(state))) as SnapMsg
    decoder.apply(view, msg)
    return msg
  }
  sync()
  alerts.observe(view, 0)
  let before = capture(view)
  /** Co po další zprávě vyskočí a jestli zatroubí roh. */
  const look = () => {
    const msg = sync()
    const news = alerts.observe(view, (state.tick - 600 * SIM_HZ) / SIM_HZ).filter((a) => a.kind !== 'news')
    const now = capture(view)
    const horn = soundEvents(before, now, 0).some((e) => e.name === 'horn')
    before = now
    return { msg, alerts: news, horn }
  }
  return { look, alerts, view }
}

/** Jen příroda, hlásí se po každém kroku. */
function burn(c: ReturnType<typeof client>, sec: number) {
  const out: ReturnType<typeof c.look>[] = []
  for (let i = 0; i < sec * SIM_HZ; i++) {
    s.tick++
    natureSystem(s, SIM_DT)
    out.push(c.look())
  }
  return out
}
const strike = (x: number, y: number): void => void (ev.marks ??= []).push({ x, y, at: s.tick + 1 })
const FIRE = { kind: 'fire', x: 30, y: 30, building: 'house' }

describe('upozornění a příroda', () => {
  it('blesk do domu neohlásí útok, ale jednou požár, a mezerník tam skočí', () => {
    const c = client(s)
    strike(30, 30)
    const seen = burn(c, 35)
    expect(house.hp).toBeLessThan(house.maxHp * 0.7)
    expect(seen.flatMap((l) => l.alerts)).toEqual([FIRE])
    expect(seen.some((l) => l.horn)).toBe(false)
    expect(c.alerts.last).toEqual({ x: 30, y: 30 })
    expect(fireText('house')).toContain('Hoří ti Dům')
  })

  it('další blesk do hořícího domu je pořád týž požár, po uhašení nový', () => {
    const c = client(s)
    strike(30, 30)
    burn(c, 5)
    strike(30, 30)
    expect(burn(c, 5).flatMap((l) => l.alerts)).toEqual([])
    house.burnUntil = 0
    burn(c, 1)
    strike(30, 30)
    expect(burn(c, 1).flatMap((l) => l.alerts)).toEqual([FIRE])
  })

  it('blesk do vesničana útok neohlásí', () => {
    const c = client(s)
    strike(35, 30)
    const seen = burn(c, 1)
    expect(man.hp).toBeLessThan(man.maxHp)
    expect(seen.flatMap((l) => l.alerts)).toEqual([])
    expect(seen.some((l) => l.horn)).toBe(false)
  })

  it('rána soupeře se ohlásí, i když dům zrovna hoří', () => {
    const c = client(s)
    strike(30, 30)
    burn(c, 3)
    house.hp -= 2
    const { alerts, horn } = c.look()
    expect(alerts).toMatchObject([{ kind: 'attack', target: 'house', beast: false }])
    expect(horn).toBe(true)
  })

  it('vlk, který kousne během bouřky, se ohlásí jako zvíře', () => {
    man.hp = 5 + man.maxHp / 2
    const c = client(s)
    strike(30, 30)
    spawn(s, -1, 'wolf', 36, 30)
    const all = Array.from({ length: 6 * SIM_HZ }, () => {
      step(s, SIM_DT)
      return c.look()
    })
    expect(all.flatMap((l) => l.alerts).filter((a) => a.kind === 'attack')).toMatchObject([{ kind: 'attack', target: 'villager', beast: true }])
    expect(all.some((l) => l.horn)).toBe(true)
  })

  it('u cizí budovy na očích ví klient jen to, že hoří, ne kolik jí příroda vzala, a nehlásí ji', () => {
    const theirs = spawn(s, 1, 'house', 28, 34)
    const c = client(s)
    strike(28, 34)
    const [look, ...rest] = burn(c, 3)
    const seen = (): Entity => c.view.entities.find((e) => e.id === theirs.id)!
    expect(theirs.spoiled).toBeGreaterThan(0)
    expect(seen()).toMatchObject({ burnUntil: theirs.burnUntil, spoiled: 0 })
    expect([look, ...rest].flatMap((l) => l.alerts)).toEqual([])
    expect([look, ...rest].some((l) => l.horn)).toBe(false)
  })

  it('kdo cizí budovu spatří až po požáru, nepozná, že do ní uhodilo', () => {
    const theirs = spawn(s, 1, 'house', 45, 30)
    const scout = spawn(s, 0, 'scoutCavalry', 20, 30)
    startFog(s, 'hidden')
    strike(45, 30)
    const c = client(s)
    burn(c, 1)
    const until = theirs.burnUntil
    expect(until).toBeGreaterThan(s.tick)
    burn(c, BLAZE.lasts)
    expect(theirs.burnUntil).toBe(0)
    scout.x = 42
    run(s, 0.3)
    const { msg } = c.look()
    expect(canSee(s, 0, theirs)).toBe(true)
    expect(c.view.entities.find((e) => e.id === theirs.id)!.burnUntil).toBe(0)
    expect(JSON.stringify(msg)).not.toContain(String(until))
  })

  it('že hoří budova v mlze nebo zapamatovaná, se klient nedozví', () => {
    const theirs = spawn(s, 1, 'house', 45, 30)
    const scout = spawn(s, 0, 'scoutCavalry', 42, 30)
    startFog(s, 'hidden')
    const c = client(s)
    const seen = (): Entity => c.view.entities.find((e) => e.id === theirs.id)!
    strike(45, 30)
    burn(c, 1)
    expect(seen().burnUntil).toBe(theirs.burnUntil)
    scout.x = 20
    run(s, 0.3)
    c.look()
    expect(canSee(s, 0, theirs)).toBe(false)
    expect(seen().burnUntil).toBe(0)
    strike(45, 30)
    expect(burn(c, 1).every(({ msg }) => !JSON.stringify(msg).includes(String(theirs.burnUntil)))).toBe(true)
  })

  it('mezerník po meteoritu skočí tam, kam opravdu dopadne, i když mu někdo místo zastavěl', () => {
    s.nature!.events = []
    const c = client(s)
    const meteor = startEvent(s, 'meteor')!
    const old = { ...meteor.at }
    c.look()
    expect(c.alerts.last).toEqual(old)
    spawn(s, 1, 'house', Math.floor(old.x), Math.floor(old.y))
    for (let i = 0; i < 13 * SIM_HZ; i++) {
      step(s, SIM_DT)
      c.look()
    }
    expect(meteor.at).not.toEqual(old)
    expect(c.alerts.last).toEqual(meteor.at)
  })

  it('novější zpráva má přednost a za událostí bez místa se neskáče', () => {
    const view = freeGame(2, 60)
    const alerts = new Alerts(0)
    alerts.observe(view, 0)
    const ev = { id: 5, kind: 'meteor' as const, start: 1, on: 240, until: 900, show: false, at: { x: 20, y: 20 } }
    view.seenEvents = [ev]
    view.news = [{ id: 7, tick: 1, kind: 'omen', nature: 'meteor', player: -1, x: 20, y: 20 }]
    alerts.observe(view, 1)
    view.seenEvents = [{ ...ev, at: undefined }]
    alerts.observe(view, 2)
    expect(alerts.last).toEqual({ x: 20, y: 20 })
    view.news.push({ id: 8, tick: 2, kind: 'marble', player: 0, x: 4, y: 5 })
    view.seenEvents = [{ ...ev, at: { x: 30, y: 30 } }]
    alerts.observe(view, 3)
    expect(alerts.last).toEqual({ x: 4, y: 5 })
  })

  it('bez přírody chodí ve snapshotu totéž co dřív', () => {
    const calm = freeGame(2, 60)
    const hit = spawn(calm, 0, 'house', 30, 30)
    const c = client(calm)
    hit.hp -= 10
    run(calm, 0.05)
    const { msg, alerts } = c.look()
    expect(msg.set!.find(([id]) => id === hit.id)).toEqual([hit.id, 1 << 4, hit.hp]) // jen zdraví
    expect(alerts).toHaveLength(1)
  })
})
