import { describe, expect, it } from 'vitest'
import { SIM_HZ } from '@shared/constants'
import { gainTech } from '@shared/sim/research'
import { NewsKind, spawn } from '@shared/sim/state'
import { capture, soundEvents } from '../client/src/audio/events'
import { Alerts } from '../client/src/game/alerts'
import { Entering } from '../client/src/game/entering'
import type { CardItem } from '../client/src/input/commandCard'
import { ageState, clock, newsText, refusal, wonderText } from '../client/src/ui/newsText'
import { emptyGame } from './helpers'

const KINDS: NewsKind[] = ['bells', 'apostles', 'marble', 'marbleTaken', 'bounty', 'migrants', 'derby', 'age', 'wonder', 'wonderLost']

describe('zprávy ze hry', () => {
  it('každá má text pro mě i pro ostatní, bez dlouhých pomlček', () => {
    const s = emptyGame()
    for (const kind of KINDS) {
      for (const player of [0, 1]) {
        const { title, text } = newsText({ id: 1, tick: 1, kind, player }, s, 0, null)!
        expect(title, kind).toBeTruthy()
        expect(title + text, kind).not.toMatch(/[—–]/)
      }
    }
  })

  it('můj nový věk je velké oznámení a řekne, co otevřel, soupeřův jen řádek', () => {
    const s = emptyGame()
    gainTech(s, s.players[0], 'feudalAge')
    const news = { id: 1, tick: 1, kind: 'age' as const, player: 0 }
    expect(newsText(news, s, 0, null)).toMatchObject({ title: 'Feudální věk', big: true })
    expect(newsText(news, s, 0, null)!.text).toContain('střelnici')
    expect(newsText(news, s, 1, null)).toMatchObject({ title: 'Hráč 1: feudální věk', big: false })
  })

  it('každou zprávu ohlásí jednou a mezerník skočí na její místo', () => {
    const s = emptyGame()
    const a = new Alerts(0)
    a.observe(s, 0)
    s.news.push({ id: 7, tick: 1, kind: 'marble', player: 0, x: 4, y: 5 })
    expect(a.observe(s, 1)).toMatchObject([{ kind: 'news', news: { id: 7 } }])
    expect(a.last).toEqual({ x: 4, y: 5 })
    expect(a.observe(s, 2)).toEqual([])
    s.news = [{ id: 9, tick: 5, kind: 'bells', player: 1 }]
    expect(a.observe(s, 3)).toMatchObject([{ news: { id: 9 } }])
  })

  it('hotový výzkum ohlásí, věk nechá na zprávě a co bylo na začátku, přejde', () => {
    const s = emptyGame()
    gainTech(s, s.players[0], 'loom')
    const a = new Alerts(0)
    expect(a.observe(s, 0)).toEqual([])
    gainTech(s, s.players[0], 'feudalAge')
    gainTech(s, s.players[0], 'forging')
    expect(a.observe(s, 1)).toEqual([{ kind: 'tech', tech: 'forging' }])
  })
})

describe('věk a div v horní liště', () => {
  it('ukáže postup i s tím, co je ve frontě před ním', () => {
    const s = emptyGame()
    const tc = spawn(s, 0, 'townCenter', 8, 8)
    expect(ageState(s, 0)).toEqual({ name: 'Temný věk', next: null })
    tc.queue.push({ kind: 'villager', left: 4, total: 6 }, { kind: 'feudalAge', left: 30, total: 40 })
    expect(ageState(s, 0).next).toEqual({ name: 'Feudální věk', part: 0.25, left: 34, at: tc.id })
    expect(ageState(s, 1).next).toBe(null)
  })

  it('odpočet divu', () => {
    const s = emptyGame()
    expect(wonderText(s, 0, null)).toBe(null)
    s.wonder = { id: 1, player: 1, until: 95 * SIM_HZ }
    expect(wonderText(s, 0, null)).toContain('1:35')
    expect(wonderText(s, 1, null)).toBe('Tvůj div vyhraje za 1:35')
    expect(clock(61)).toBe('1:01')
  })

  it('Brňan nemá love a Pražák na byt', () => {
    const item = { id: 'build:house', lack: ['wood'], blocked: 'Chybí 5 dřeva' } as unknown as CardItem
    expect(refusal('prazaci', item)).toBe('Na byt nemáte. Chybí 5 dřeva')
    expect(refusal('brnane', item)).toBe('Chybí 5 dřeva')
    expect(refusal('brnane', { ...item, lack: ['gold'] })).toMatch(/^Nejsou love/)
  })
})

describe('kdo vejde do budovy, neumřel', () => {
  it('vlastní se pozná podle posádky a nezní ani smrt, ani nový voják', () => {
    const s = emptyGame()
    const tc = spawn(s, 0, 'townCenter', 8, 8)
    const v = spawn(s, 0, 'soldier', 10, 8)
    v.hp -= 10
    const w = new Entering(0)
    w.observe(s)
    const before = capture(s)
    s.entities = [tc]
    tc.garrison.push(v)
    const inside = capture(s)
    expect(w.observe(s)).toEqual([v])
    expect(soundEvents(before, inside, 0)).toEqual([])
    tc.garrison = []
    s.entities = [tc, v]
    expect(soundEvents(inside, capture(s), 0)).toEqual([])
  })

  it('mrtvý se za schovaného nepovažuje', () => {
    const s = emptyGame()
    spawn(s, 0, 'townCenter', 8, 8)
    const v = spawn(s, 0, 'soldier', 10, 8)
    const w = new Entering(0)
    w.observe(s)
    s.entities = s.entities.filter((e) => e !== v)
    expect(w.observe(s)).toEqual([])
  })

  it('cizí zdravá jednotka u vlastního domu vešla, uprostřed pole padla', () => {
    const s = emptyGame()
    spawn(s, 1, 'townCenter', 8, 8)
    const near = spawn(s, 1, 'villager', 10, 8)
    const far = spawn(s, 1, 'villager', 18, 18)
    const w = new Entering(0)
    w.observe(s)
    s.entities = s.entities.filter((e) => e !== near && e !== far)
    expect(w.observe(s)).toEqual([near])
  })
})
