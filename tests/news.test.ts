import { MERCENARY, MERCHANT, NatureKind, RAID, SITES, SWORD, SiteKind } from '@shared/data/nature'
import { describe, expect, it, vi } from 'vitest'
import * as nature from '@shared/data/nature'
import { SIM_HZ } from '@shared/constants'
import { defaultSettings, MapType } from '@shared/match'
import { gainTech } from '@shared/sim/research'
import type { SeenSite } from '@shared/sim/legends/sites'
import { News, NewsKind, spawn } from '@shared/sim/state'
import { capture, soundEvents } from '../client/src/audio/events'
import { Alerts, pings } from '../client/src/game/alerts'
import type { CardItem } from '../client/src/input/commandCard'
import { SITE_TEXT } from '../client/src/ui/names'
import { ageState, attackText, blessingState, clock, newsLine, newsText, refusal, wonderText } from '../client/src/ui/newsText'
import { emptyGame } from './helpers'

const KINDS: NewsKind[] = ['relic', 'relicLost', 'alarm', 'calm', 'bells', 'apostles', 'marble', 'marbleTaken', 'bounty', 'migrants', 'derby', 'age', 'wonder', 'wonderLost', 'omen', 'harmless', 'prize', 'lost', 'knock']

describe('zprávy ze hry', () => {
  it('každá má text pro mě i pro ostatní, bez dlouhých pomlček', () => {
    const s = emptyGame()
    for (const kind of KINDS) {
      for (const player of [0, 1]) {
        const { title, text } = newsText({ id: 1, tick: 1, kind, player, nature: 'storm' }, s, 0, null)!
        expect(title, kind).toBeTruthy()
        expect(title + text, kind).not.toMatch(/[—–]/)
      }
    }
  })

  it('co bylo v trojském koni, se řekne po česku a jen přepadení je zlé', () => {
    const s = emptyGame()
    const say = (kind: NewsKind, player: number) => newsText({ id: 1, tick: 1, kind, player, legend: 'horse' }, s, 0, null)!
    expect(say('knock', -1)).toMatchObject({ title: 'Z trojského koně se ozývá ťukání.', bad: false })
    expect(say('prize', 0)).toMatchObject({ title: 'V koni bylo zlato.', bad: false })
    expect(say('lost', 0)).toMatchObject({ title: 'V koni byli vojáci!', bad: true })
    for (const kind of ['prize', 'lost'] as const) {
      expect(say(kind, 1)).toMatchObject({ bad: false })
      expect(say(kind, 1).title).toContain('Hráč 2')
    }
  })

  it('chobotnice řekne, komu loď drží, jak ji zachránit a co za ni je', () => {
    const s = emptyGame()
    const say = (kind: NewsKind, player: number) => newsText({ id: 1, tick: 1, kind, player, nature: 'kraken', x: 3, y: 3 }, s, 0, null)!
    expect(say('omen', 0)).toMatchObject({ title: 'Chobotnice drží tvoji loď!', bad: true })
    expect(say('omen', 0).text).toMatch(/100 HP.*20 s/)
    expect(say('lost', 0).bad).toBe(true)
    expect(say('prize', 0)).toMatchObject({ bad: false })
    expect(say('prize', 0).text).toContain('200 zlata')
    for (const kind of ['omen', 'lost', 'prize'] as const) {
      expect(say(kind, 1).title).toContain('Hráč 2')
      expect(say(kind, 1).title + say(kind, 1).text).not.toMatch(/[—–]/)
    }
  })

  it('obr řekne, že jde, a každému, kdo ho pomohl skolit, jeho díl', () => {
    const s = emptyGame()
    const say = (kind: NewsKind, over: object) => newsText({ id: 1, tick: 1, kind, player: 0, nature: 'giant', ...over }, s, 0, null)!
    expect(say('omen', { x: 3, y: 3 })).toMatchObject({ title: 'Třese se zem, jde obr.', bad: true })
    expect(say('omen', { player: -1 })).toMatchObject({ title: 'Někde se třese zem.', bad: false })
    expect(say('prize', { amount: 188 })).toMatchObject({ title: 'Obr je mrtvý.', bad: false })
    expect(say('prize', { amount: 188 }).text).toContain('188 zlata')
  })

  it('vzbuzenou saň ohlásí jako hrozbu a po její smrti pošle pro zlato', () => {
    const s = emptyGame()
    const say = (kind: NewsKind, player: number) => newsText({ id: 1, tick: 1, kind, player, legend: 'lair', x: 20, y: 20 }, s, 0, null)!
    expect(say('omen', -1)).toMatchObject({ title: 'Saň se vzbudila!', bad: true })
    expect(say('prize', 0)).toMatchObject({ title: 'Saň je mrtvá.', bad: false })
    expect(say('prize', 1).title).toContain('Hráč 2')
  })

  it('výstraha z jiného místa nemluví o sani', () => {
    const s = emptyGame()
    for (const legend of (Object.keys(SITES) as SiteKind[]).filter((k) => k !== 'lair')) {
      const { title, text } = newsText({ id: 1, tick: 1, kind: 'omen', player: -1, legend, x: 20, y: 20 }, s, 0, null)!
      expect(title, legend).toContain(SITE_TEXT[legend].name)
      expect(title + text, legend).not.toMatch(/saň/i)
    }
  })

  it('odměnu i ztrátu na každém legendárním místě umí říct, i když pro ni nemá vlastní větu', () => {
    const s = emptyGame()
    for (const legend of Object.keys(SITES) as SiteKind[]) {
      for (const kind of ['prize', 'lost'] as const) {
        for (const player of [0, 1]) expect(newsText({ id: 1, tick: 1, kind, player, legend }, s, 0, null)!.title, legend).toBeTruthy()
      }
    }
  })

  it('odměna od přírody má pro každý druh vlastní větu', () => {
    const s = emptyGame()
    const say = (nature: NatureKind, player: number): string => newsLine(newsText({ id: 1, tick: 1, kind: 'prize', player, nature, x: 3, y: 3 }, s, 0, null)!)
    const mine = { pilgrims: /^Poutníci/, merchant: /^Kupec je okradený/, mercenary: /^Žoldák je tvůj/, raid: /^Nájezdníci jsou poražení/ }
    for (const [nature, starts] of Object.entries(mine) as [NatureKind, RegExp][]) {
      expect(say(nature, 0)).toMatch(starts)
      expect(say(nature, 1)).toMatch(/^Hráč 2: /)
      for (const player of [0, 1]) expect(say(nature, player), nature).not.toMatch(/odměn[au] ?(je tvoje)?:|[—–]/i)
    }
    expect(say('merchant', 0)).toContain(`${MERCHANT.gold} zlata`)
    expect(say('raid', 0)).toContain(`${RAID.all} zlata`)
  })

  it('čísla v textech přírody jsou z tabulky, ne opsaná', async () => {
    const real = { price: MERCENARY.price, every: SWORD.every, pays: MERCHANT.pays }
    Object.assign(MERCENARY, { price: 95 })
    Object.assign(SWORD, { every: 45 })
    Object.assign(MERCHANT, { pays: 3 })
    vi.resetModules()
    try {
      vi.doMock('@shared/data/nature', () => nature)
      const [news, names] = [await import('../client/src/ui/newsText'), await import('../client/src/ui/names')]
      const say = (over: Partial<News>) => news.newsText({ id: 1, tick: 1, kind: 'omen', player: -1, x: 3, y: 3, ...over }, emptyGame(), 0, null)!.text
      expect(say({ nature: 'mercenary' })).toBe('Za 95 zlata je tvůj.')
      expect(say({ kind: 'harmless', legend: 'sword', player: 0 })).toContain('za 45 s')
      expect(names.SITE_TEXT.sword.hint).toContain('jednou za 45 s')
      expect(names.KIND_TEXT.merchant.hint).toContain('3 zlata za sekundu')
      expect(names.ESCORT_NOTE.does).toContain('3 zlata za sekundu')
    } finally {
      Object.assign(MERCENARY, { price: real.price })
      Object.assign(SWORD, { every: real.every })
      Object.assign(MERCHANT, { pays: real.pays })
      vi.doUnmock('@shared/data/nature')
      vi.resetModules()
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

  it('nadpis a text jsou na řádku dvě věty', () => {
    expect(newsLine({ title: 'Feudální věk', text: 'Otevře střelnici.' })).toBe('Feudální věk. Otevře střelnici.')
    expect(newsLine({ title: 'Poledne! Je jedenáct.', text: 'Pracují rychleji.' })).toBe('Poledne! Je jedenáct. Pracují rychleji.')
    expect(newsLine({ title: 'Hráč 1: feudální věk', text: '' })).toBe('Hráč 1: feudální věk')
  })

  it('útok řekne, na koho a jestli to není jen zvíře', () => {
    expect(attackText('villager', false)).toContain('Vesničan')
    expect(attackText('villager', true)).toContain('zvíře')
    expect(attackText('townCenter', false)).not.toContain('zvíře')
  })

  it('každou zprávu ohlásí jednou a mezerník skočí na její místo', () => {
    const s = emptyGame()
    const a = new Alerts(0)
    a.observe(s, 0)
    s.news.push({ id: 7, tick: 1, kind: 'marble', player: 0, x: 4, y: 5 })
    expect(a.observe(s, 1)).toMatchObject([{ kind: 'news', news: { id: 7 } }])
    expect(a.last).toEqual({ x: 4, y: 5 })
    expect(a.observe(s, 2)).toEqual([])
    // mlha je všude, není kam skákat
    s.news = [{ id: 8, tick: 4, kind: 'omen', nature: 'fog', player: -1, x: 10, y: 10 }]
    expect(a.observe(s, 2)).toHaveLength(1)
    expect(a.last).toEqual({ x: 4, y: 5 })
    s.news = [{ id: 9, tick: 5, kind: 'bells', player: 1 }]
    expect(a.observe(s, 3)).toMatchObject([{ news: { id: 9 } }])
  })

  it('na minimapě blikne červeně jen to, z čeho je škoda', () => {
    const at = { id: 1, tick: 1, player: 0, x: 4, y: 5 }
    expect(pings({ ...at, kind: 'marble' })).toBe(true)
    expect(pings({ ...at, kind: 'omen', nature: 'storm' })).toBe(true)
    expect(pings({ ...at, kind: 'omen', nature: 'pilgrims' })).toBe(false)
    expect(pings({ ...at, kind: 'omen', nature: 'fog' })).toBe(false) // je po celé mapě
    expect(pings({ ...at, kind: 'harmless', nature: 'storm' })).toBe(false)
    expect((['omen', 'prize', 'lost'] as const).map((kind) => pings({ ...at, kind, nature: 'kraken' }))).toEqual([true, false, true])
    expect((['knock', 'prize', 'lost'] as const).map((kind) => pings({ ...at, kind, legend: 'horse' }))).toEqual([false, false, true])
    expect(pings({ ...at, kind: 'omen', legend: 'lair' })).toBe(true)
  })

  it('o meči mluví, jen když jde o meč', () => {
    const told = (legend: 'altar' | 'sword', player: number) => newsText({ id: 1, tick: 1, kind: 'harmless', legend, player }, emptyGame(), 0, null)!
    expect(told('sword', 0).title).toContain('Meč')
    expect(told('sword', -1).title).toContain('Excalibur')
    for (const player of [0, -1]) {
      const { title, text } = told('altar', player)
      expect(title).toContain('Obětiště')
      expect(`${title} ${text}`).not.toMatch(/meč|excalibur/i)
    }
  })

  it('u obětiště řekne, co bůh dal, co se nepovedlo a kdo ho urazil', () => {
    const s = emptyGame()
    const told = (over: Partial<News>, me = 0, mapType: MapType = 'arabia') => newsLine(newsText({ id: 1, tick: 1, kind: 'harmless', legend: 'altar', player: 0, ...over }, s, me, defaultSettings({ mapType }))!)
    expect(told({ kind: 'prize', goods: 'food' })).toContain('rychleji')
    expect(told({ kind: 'prize', goods: 'wood' }, 0, 'yucatan')).toMatch(/Kukulkan.*Budovy/)
    expect(told({ goods: 'gold' })).toContain('nemáš dost zlata')
    expect(told({ amount: 75 })).toContain('1:15')
    expect(told({ player: -1 })).toBe('Obětiště: někdo tu obětoval bohům.')
    expect(told({ kind: 'omen' }, 0, 'arena')).toMatch(/Perun se rozhněval.*8\. minutě/)
    expect(told({ kind: 'omen', tick: 480 * SIM_HZ })).toMatch(/Pošle obra\.$/)
    expect(told({ kind: 'omen', to: [0, 1] }, 1)).toMatch(/Zeus se rozhněval/)
  })

  it('žehnání má odpočet, dokud trvá', () => {
    const s = emptyGame()
    const site: SeenSite = { id: 5, kind: 'altar', x: 5, y: 5, radius: 1, readyAt: 0, bless: 600 }
    s.seenSites = [site]
    expect(blessingState(s, 0)).toBeNull() // cizí
    site.gift = 'gold'
    expect(blessingState(s, 0)).toMatchObject({ gift: 'gold', left: 30 })
    s.tick = 600
    expect(blessingState(s, 0)).toBeNull()
  })

  it('mlhu nazve podle mapy', () => {
    const omen = { id: 1, tick: 1, kind: 'omen' as const, nature: 'fog' as const, player: -1, x: 4, y: 5 }
    const title = (mapType: MapType): string => newsText(omen, emptyGame(), 0, defaultSettings({ mapType }))!.title
    expect((['arena', 'coast', 'islands'] as const).map(title)).toEqual(['Houstne mlha.', 'Zvedá se písečná bouře.', 'Žene se liják.'])
    expect(newsText({ ...omen, kind: 'harmless' }, emptyGame(), 0, defaultSettings({ mapType: 'arabia' }))).toMatchObject({ title: 'Zvedá se písečná bouře.', bad: false })
    expect(newsText(omen, emptyGame(), 0, null)!.title).toBe('Houstne mlha.')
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
    const before = capture(s)
    s.entities = [tc]
    tc.garrison.push(v)
    const inside = capture(s)
    expect(soundEvents(before, inside, 0)).toEqual([])
    tc.garrison = []
    s.entities = [tc, v]
    expect(soundEvents(inside, capture(s), 0)).toEqual([])
  })
})
