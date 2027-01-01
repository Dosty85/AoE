import { describe, expect, it } from 'vitest'
import { defaultSettings, MatchSettings } from '@shared/match'
import { applyCommand } from '@shared/sim/step'
import { channelsFor, splitLinks } from '../client/src/ui/chat'
import { notices, playerRows, scoreLines } from '../client/src/ui/diplomacyModel'
import { newsText } from '../client/src/ui/newsText'
import { niceMax, summaryTabs, teamLine, verdict } from '../client/src/ui/summaryModel'
import { befriend, freeGame, run } from './helpers'

const names = ['Eva', 'Petr', 'Jana', 'Ota']
const settings: MatchSettings = defaultSettings({ players: names.map((name, i) => ({ name, civ: 'britons', color: i, bot: null })) })
const row = (s: ReturnType<typeof freeGame>, me: number, id: number) => playerRows(s, settings, me)[id]

describe('odkazy v chatu', () => {
  it('odkazem je jen http a https adresa, bez interpunkce kolem', () => {
    expect(splitLinks('bez odkazu')).toEqual(['bez odkazu'])
    expect(splitLinks('viz https://a.cz/x?y=1, a (http://b.cz/c_(d)).')).toEqual(['viz ', 'https://a.cz/x?y=1', ', a (', 'http://b.cz/c_(d)', ').'])
    expect(splitLinks('HTTPS://A.CZ!?')).toEqual(['', 'HTTPS://A.CZ', '!?'])
    expect(splitLinks('javascript:alert(1) ftp://a.cz www.a.cz https://.')).toEqual(['javascript:alert(1) ftp://a.cz www.a.cz https://.'])
  })
})

describe('panel diplomacie', () => {
  it('nabízí jen to, co jde, a jinak říká proč ne', () => {
    const s = freeGame()
    expect(row(s, 0, 1)).toMatchObject({ status: 'Válka', score: 0, deals: [{ act: 'offer', why: '' }] })
    applyCommand(s, { type: 'diplomacy', player: 0, to: 1, act: 'offer' })
    expect(row(s, 0, 1).deals.map((d) => d.label)).toEqual(['Stáhnout nabídku (30 s)'])
    expect(row(s, 1, 0).deals.map((d) => d.act)).toEqual(['accept', 'decline'])
    applyCommand(s, { type: 'diplomacy', player: 1, to: 0, act: 'decline' })
    expect(row(s, 0, 1).deals[0].why).toBe('Odmítnuto, znovu za 60 s')
    befriend(s, 0, 2)
    expect(row(s, 0, 2)).toMatchObject({ status: 'Spojenec', score: 0, deals: [{ act: 'cancel' }] })
    applyCommand(s, { type: 'diplomacy', player: 0, to: 2, act: 'cancel' })
    expect(row(s, 0, 2)).toMatchObject({ status: 'Válka za 45 s', score: 0 })
  })

  it('skóre je srovnané od nejlepšího a tým se píše jen v zamčené hře', () => {
    const s = freeGame()
    s.scores[2].total = 300
    s.scores[1].total = 100
    s.players[1].out = true
    const teams = { ...settings, teams: [1, 1, 2, null] }
    expect(scoreLines(s, teams).map((l) => [l.name, l.total, l.out, l.team])).toEqual([['Jana', 300, false, ''], ['Petr', 100, true, ''], ['Eva', 0, false, ''], ['Ota', 0, false, '']])
    s.diplomacy = 'locked'
    expect(scoreLines(s, teams).map((l) => l.team)).toEqual(['tým 2', 'tým 1', 'tým 1', ''])
  })

  it('v zamčené hře nenabízí nic', () => {
    const s = freeGame()
    s.diplomacy = 'locked'
    expect(playerRows(s, settings, 0).flatMap((r) => r.deals)).toEqual([])
  })

  it('nabídka upozorní, že přijetím zápas skončí', () => {
    const s = freeGame(2)
    applyCommand(s, { type: 'diplomacy', player: 0, to: 1, act: 'offer' })
    expect(notices(s, settings, 1).map((n) => n.text)).toEqual(['Eva ti nabízí spojenectví (30 s). Přijetím zápas skončí smírem.'])
    expect(notices(s, settings, 0)).toEqual([])
  })
})

describe('texty a kanály', () => {
  it('cizí nabídku nikdo neuvidí, válku ano', () => {
    const s = freeGame()
    applyCommand(s, { type: 'diplomacy', player: 0, to: 1, act: 'offer' })
    expect([0, 1, 2].map((me) => newsText(s.news[0], s, me, settings)?.title)).toEqual(['Nabízíš spojenectví: Petr.', 'Eva ti nabízí spojenectví.', undefined])
    applyCommand(s, { type: 'diplomacy', player: 1, to: 0, act: 'accept' })
    applyCommand(s, { type: 'diplomacy', player: 1, to: 0, act: 'cancel' })
    expect(newsText(s.news.at(-1)!, s, 0, settings)).toMatchObject({ title: 'Petr ruší spojenectví (Eva). Válka za 45 s.', bad: true })
  })

  it('bez spojence se píše všem, se spojencem napřed jemu, padlý jen všem', () => {
    const s = freeGame()
    expect(channelsFor(s, 0)).toEqual(['all'])
    befriend(s, 0, 1)
    expect(channelsFor(s, 0)).toEqual(['allies', 'all', 'foes'])
    s.players[0].out = true
    expect(channelsFor(s, 0)).toEqual(['all'])
  })
})

describe('souhrn', () => {
  it('výsledek řekne každému jeho pravdu a tabulky mají čísla všech', () => {
    const s = freeGame(3)
    befriend(s, 0, 1)
    applyCommand(s, { type: 'resign', player: 2 })
    run(s, 0.1)
    expect(verdict(s, settings, 0)).toEqual({ cls: 'win', title: 'Vítězství', text: 'Spolu s tebou vyhrává: Petr.' })
    expect(verdict(s, settings, 2)).toMatchObject({ title: 'Porážka', text: 'Vyhrává: Eva, Petr.' })
    const tabs = summaryTabs(s)
    expect(tabs.map((t) => t.name)).toEqual(['Přehled', 'Boj', 'Ekonomika', 'Rozvoj'])
    for (const t of tabs) for (const [, value] of t.columns) s.summary!.players.forEach((p, id) => expect(value(p, id)).not.toMatch(/NaN|undefined/))
    expect(teamLine(s)).toBe('')
    s.teams = [1, 1, 2]
    expect(teamLine(s)).toBe('Průměrné skóre, tým 1: 0, tým 2: 0.')
  })

  it('osa grafu končí hezkým číslem', () => {
    expect([0, 3, 7, 12, 99, 100, 5480].map(niceMax)).toEqual([4, 4, 8, 20, 100, 100, 6000])
  })
})
