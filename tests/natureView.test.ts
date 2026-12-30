import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SIM_HZ } from '@shared/constants'
import { NATURE, NatureKind } from '@shared/data/nature'
import { defaultSettings, MatchSettings } from '@shared/match'
import { eventsFor, NatureEvent, natureSystem, Rule, RULES, startEvent, startNature } from '@shared/sim/nature'
import { seesTile, startFog } from '@shared/sim/sight'
import { createState, Entity, GameState, News, spawn } from '@shared/sim/state'
import { SnapMsg, SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { newsSound } from '../client/src/audio/news'
import { newsText } from '../client/src/ui/newsText'
import { befriend, freeGame } from './helpers'

const KINDS = Object.keys(NATURE) as NatureKind[]
const AT = { x: 20, y: 20 }
const HERE: Rule = { place: () => ({ at: { ...AT }, radius: 10 }) }

const real = { ...RULES }
beforeEach(() => KINDS.forEach((k) => (RULES[k] = HERE)))
afterEach(() => {
  KINDS.forEach((k) => delete RULES[k])
  Object.assign(RULES, real)
})

/** Čtyři hráči v rozích: 0 je cíl, 1 cizí, 2 jeho spojenec, 3 má u místa vojáka. */
function game(over: Partial<MatchSettings> = {}, post = { x: AT.x + 1, y: AT.y }): { state: GameState; scout: Entity } {
  const state = freeGame(4, 40)
  befriend(state, 0, 2)
  const scout = spawn(state, 3, 'soldier', post.x, post.y)
  startFog(state, 'hidden')
  const [player] = defaultSettings().players
  startNature(state, defaultSettings({ nature: 'high', players: state.players.map(() => player), ...over }), 1)
  state.news = []
  return { state, scout }
}

/** Klient jednoho hráče: co mu přišlo a jak si to poskládal. */
function client(state: GameState, me: number) {
  const encoder = new SnapshotEncoder(me)
  const decoder = new SnapshotDecoder(me)
  const view = createState({ ...state.map, tiles: state.map.tiles.map((t) => ({ ...t })) })
  const look = (): SnapMsg => {
    const msg = JSON.parse(JSON.stringify(encoder.encode(state))) as SnapMsg
    decoder.apply(view, msg)
    return msg
  }
  return { view, look }
}

const placed = (state: GameState): boolean[] => [0, 1, 2, 3].map((me) => eventsFor(state, me)[0].at !== undefined)

describe('kdo smí znát místo', () => {
  it('cizí bouřka přijde bez místa, moje, spojencova a ta na očích s místem', () => {
    const { state } = game()
    startEvent(state, 'storm', 0)
    expect(placed(state)).toEqual([true, false, true, true])
    expect(eventsFor(state, 0)[0]).toMatchObject({ kind: 'storm', at: AT, radius: 10, show: false })
    const hidden = eventsFor(state, 1)[0]
    expect(Object.keys(hidden).sort()).toEqual(['id', 'kind', 'on', 'show', 'start', 'until'])
  })

  /** Hráč 3 s vojákem na `post` (vidí asi 7 dlaždic daleko) po cizí události. */
  const fromPost = (post: { x: number; y: number }) => {
    const { state } = game({}, post)
    startEvent(state, 'storm', 0)
    return { state, at: eventsFor(state, 3)[0].at, news: state.news.find((n) => n.to!.includes(3))! }
  }

  it('cizí bouřka, u které vidím jen okraj kruhu, přijde s místem', () => {
    const { state, at, news } = fromPost({ x: AT.x + 13, y: AT.y })
    expect(seesTile(state, 3, AT.x, AT.y)).toBe(false)
    expect(at).toEqual(AT)
    expect([news.x, news.y]).toEqual([AT.x, AT.y])
  })

  it('bouřka celá mimo dohled přijde bez místa', () => {
    const { at, news } = fromPost({ x: AT.x + 19, y: AT.y })
    expect(at).toBeUndefined()
    expect(news.x).toBeUndefined()
  })

  it('dráha viděná až v druhé půli přijde s místem, ale jen s tím, na které vidím', () => {
    const from = { x: 8, y: 20 }
    const path = [from, { x: 20, y: 20 }, { x: 32, y: 20 }]
    RULES.storm = { place: () => ({ at: from, radius: 2, path }) }
    const { state, at, news } = fromPost({ x: 30, y: 25 })
    expect([from, path[1]].some((p) => seesTile(state, 3, p.x, p.y))).toBe(false)
    expect(at).toEqual(path[2])
    expect(news.x).toBe(path[2].x)
    const [first] = eventsFor(state, 3)[0].path!
    expect(first.x).toBeGreaterThan(20) // odkud jde, nevidím
    expect(fromPost({ x: 30, y: 31 }).at).toBeUndefined()
  })

  it('kdo na místo přestane vidět, přestane ho dostávat', () => {
    const { state, scout } = game()
    startEvent(state, 'storm', 0)
    const c = client(state, 3)
    c.look()
    expect(c.view.seenEvents[0].at).toEqual(AT)
    state.entities = state.entities.filter((e) => e !== scout)
    startFog(state, 'hidden')
    c.look()
    expect(c.view.seenEvents).toHaveLength(1)
    expect(c.view.seenEvents[0].at).toBeUndefined()
  })

  it('meteorit, mlhu a duhu vidí všichni', () => {
    for (const kind of ['meteor', 'fog', 'rainbow'] as const) {
      const { state } = game()
      startEvent(state, kind, null)
      expect(placed(state), kind).toEqual([true, true, true, true])
    }
  })
})

describe('snapshot', () => {
  const marks = [{ x: 19, y: 20, at: 16 * SIM_HZ }, { x: 22, y: 21, at: 40 * SIM_HZ }]
  const path = [{ x: 15, y: 15 }, { x: 25, y: 25 }]

  it('ve snapshotu nejsou nextAt, luck ani budoucí marks', () => {
    RULES.storm = { place: () => ({ at: { ...AT }, radius: 10, path, marks, ids: [1] }) }
    const { state } = game()
    startEvent(state, 'storm', 0)
    const c = client(state, 0)
    const first = c.look()
    expect(Object.keys(first.events![0]).sort()).toEqual(['at', 'id', 'kind', 'marks', 'on', 'path', 'radius', 'show', 'start', 'until'])
    expect(c.view.seenEvents[0]).toMatchObject({ path, marks: [] })
    expect(JSON.stringify(first)).not.toMatch(/nextAt|luck|toll|targets|calmUntil/)

    state.tick = marks[0].at - 3 * SIM_HZ - 1
    expect(c.look().events).toBeUndefined()
    state.tick++
    expect(c.look().events![0].marks).toEqual([marks[0]])
  })

  it('posílá se jen změna a konec události zmizí i u klienta', () => {
    const { state } = game()
    const ev = startEvent(state, 'storm', 0)!
    const c = client(state, 1)
    expect(c.look().events).toHaveLength(1)
    expect(c.look().events).toBeUndefined()
    state.tick = ev.until
    natureSystem(state, 1 / SIM_HZ)
    expect(c.look().events).toEqual([])
    expect(c.view.seenEvents).toEqual([])
  })

  it('kdo se vrátí, dostane běžící události hned v první zprávě', () => {
    const { state } = game()
    startEvent(state, 'storm', 0)
    const c = client(state, 0)
    c.look()
    state.tick += 5 * SIM_HZ
    const back = new SnapshotEncoder(0).encode(state)
    expect(back.events).toEqual(c.view.seenEvents)
    c.view.seenEvents = [{ id: 99, kind: 'fog', start: 0, on: 0, until: 1, show: false }]
    state.nature!.events = []
    new SnapshotDecoder(0).apply(c.view, new SnapshotEncoder(0).encode(state))
    expect(c.view.seenEvents).toEqual([])
  })

  it('bez přírody se události neposílají', () => {
    const state = freeGame()
    const c = client(state, 0)
    expect(c.look().events).toBeUndefined()
    expect(c.view.seenEvents).toEqual([])
  })
})

describe('zprávy', () => {
  const got = (state: GameState, me: number): News[] => {
    const c = client(state, me)
    c.look()
    return c.view.news
  }

  it('varování s místem dostane, kdo ho smí znát, ostatní bez místa', () => {
    const { state } = game()
    startEvent(state, 'storm', 0)
    for (const me of [0, 1, 2, 3]) {
      const news = got(state, me)
      expect(news, `hráč ${me}`).toHaveLength(1)
      // na koho to jde, ví ze zprávy jen on sám
      expect(news[0]).toMatchObject({ kind: 'omen', nature: 'storm', player: me === 0 ? 0 : -1 })
      // cíl a spojenec na místo nevidí, i tak ho ze zprávy mlha nevyškrtne
      expect([news[0].x, news[0].y], `hráč ${me}`).toEqual(me === 1 ? [undefined, undefined] : [AT.x, AT.y])
    }
  })

  it('cizímu přijde totéž, ať událost míří na kohokoli', () => {
    const seen = [0, 2, 3].map((target) => {
      const { state } = game()
      startEvent(state, 'storm', target)
      const msg = new SnapshotEncoder(1).encode(state)
      expect(msg.news).toHaveLength(1)
      return JSON.stringify({ ...msg, news: msg.news!.map(({ id: _id, ...n }) => n) })
    })
    expect(seen[1]).toBe(seen[0])
    expect(seen[2]).toBe(seen[0])
  })

  it('kdo místo zná, nepozná, kdo další ho zná, a zprávu i tak vidí a slyší', () => {
    const { state } = game()
    startEvent(state, 'storm', 0)
    for (const me of [0, 1, 2, 3]) {
      const [news] = got(state, me)
      expect(news.to, `hráč ${me}`).toBeUndefined()
      expect(newsText(news, state, me, null), `hráč ${me}`).not.toBeNull()
      expect(newsSound(news, me), `hráč ${me}`).toBe('omen')
    }
  })

  it('odměna a ztráta jdou taky bez seznamu příjemců, ostatní zprávy se nemění', () => {
    const { state } = game()
    state.news.push(
      { id: state.nextId++, tick: state.tick, kind: 'prize', nature: 'meteor', player: 3, to: [3] },
      { id: state.nextId++, tick: state.tick, kind: 'alarm', player: 3, to: [3] },
    )
    expect(got(state, 3).map((n) => n.to)).toEqual([undefined, [3]])
    expect(got(state, 1)).toEqual([])
  })

  it('co je jen na pohled, se neohlašuje jako hrozba', () => {
    const { state } = game({ mood: 'show' })
    startEvent(state, 'storm')
    expect(state.news.map((n) => n.kind)).toEqual(['harmless', 'harmless'])
    expect(got(state, 3)[0]).toMatchObject({ kind: 'harmless', nature: 'storm', x: AT.x, y: AT.y })
    expect(got(state, 1)[0].x).toBeUndefined()
  })

  it('když místo znají všichni, je zpráva jen jedna', () => {
    const { state } = game()
    startEvent(state, 'meteor', null)
    expect(state.news).toMatchObject([{ kind: 'omen', nature: 'meteor', player: -1, to: [0, 1, 2, 3] }])
  })

  it('každý NatureKind má text varování', () => {
    const { state } = game()
    for (const nature of KINDS) {
      const texts = (['omen', 'harmless', 'prize', 'lost'] as const).flatMap((kind) =>
        [{ x: 4, y: 4 }, {}].flatMap((at) => [0, 1].map((me) => newsText({ id: 1, tick: 1, kind, nature, player: 0, ...at }, state, me, null)!)),
      )
      for (const { title, text } of texts) {
        expect(title, nature).toBeTruthy()
        expect(title + text, nature).not.toMatch(/[—–]|undefined/)
      }
    }
  })

  it('bez místa řekne, že se něco děje někde, a jen cíli škodu červeně', () => {
    const { state } = game()
    const omen = { id: 1, tick: 1, kind: 'omen' as const, nature: 'storm' as const, player: 0 }
    expect(newsText(omen, state, 1, null)).toMatchObject({ title: 'Někde se stahuje bouřka.', bad: false })
    expect(newsText({ ...omen, x: 1, y: 1 }, state, 0, null)).toMatchObject({ title: 'Stahuje se bouřka.', bad: true })
    expect(newsText({ ...omen, x: 1, y: 1 }, state, 3, null)).toMatchObject({ bad: false })
  })
})

it('událost v zápase zůstává celá jen na serveru', () => {
  const { state } = game()
  const ev = startEvent(state, 'storm', 0)!
  const seen = eventsFor(state, 0)[0]
  seen.at!.x = 0
  expect((ev as NatureEvent).at).toEqual(AT)
})
