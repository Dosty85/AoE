import { describe, expect, it } from 'vitest'
import { CIVS } from '@shared/civs'
import { TECHS, TECH_IDS } from '@shared/data/techs'
import { defaultSettings, Era, MatchSettings, STOCKS } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { allied } from '@shared/sim/diplomacy'
import { createMatch } from '@shared/sim/setup'
import { createState, GameState, popUsed } from '@shared/sim/state'
import { step } from '@shared/sim/step'
import { buildingDef, hasTech, unitDef } from '@shared/sim/stats'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'

const make = (over: Partial<MatchSettings> = {}): GameState => createMatch(defaultSettings(over))
const count = (s: GameState, kind: string, owner = 0): number => s.entities.filter((e) => e.owner === owner && e.kind === kind).length
const bots = (n: number, civs: string[]): MatchSettings['players'] =>
  Array.from({ length: n }, (_, i) => ({ name: `P${i}`, civ: civs[i % civs.length], color: i, bot: 'hard' as const }))

describe('volby zápasu', () => {
  it('bez voleb začíná hra stejně jako s výchozími', () => {
    expect(JSON.stringify(make({ pop: 200, stock: 'standard', era: 'standard' }))).toBe(JSON.stringify(make()))
  })

  it('suroviny a populace podle volby', () => {
    for (const stock of ['standard', 'low', 'medium', 'high'] as const) expect(make({ stock }).players[1]).toMatchObject(STOCKS[stock].goods)
    expect([make().maxPop, make({ pop: 100 }).maxPop, make({ pop: 300 }).maxPop]).toEqual([200, 100, 300])
  })

  it('temný věk začíná bez domu a kasáren, jinak stojí', () => {
    expect([count(make({ era: 'dark' }), 'house'), count(make({ era: 'dark' }), 'barracks')]).toEqual([0, 0])
    for (const era of ['standard', 'feudal', 'castle'] as Era[]) expect([count(make({ era }), 'house'), count(make({ era }), 'barracks')]).toEqual([1, 1])
  })

  it('doba nastaví věk všem a nikomu nepřidá skóre ani zprávy', () => {
    for (const [era, age] of [['feudal', 'feudal'], ['castle', 'castle'], ['imperial', 'imperial'], ['postImperial', 'imperial']] as const) {
      const s = make({ era })
      expect(s.players.map((p) => p.age)).toEqual([age, age])
      expect(s.news).toEqual([])
      expect(s.tallies.map((t) => [t.techs, t.techValue])).toEqual([[0, 0], [0, 0]])
      expect(s.scores.map((x) => x.total)).toEqual([0, 0])
    }
  })

  it('Post-Imperial má vyzkoumané všechno, co národ umí', () => {
    const s = make({ era: 'postImperial' })
    for (const p of s.players) for (const t of TECH_IDS) if (hasTech(p, t)) expect(p.techs, t).toContain(t)
    const tc = s.entities.find((e) => e.kind === 'townCenter')!
    expect(tc.hp).toBeCloseTo(buildingDef(s.players[0], 'townCenter').hp)
  })

  it('se všemi technologiemi mají národy stejné jednotky, celý strom a k tomu jen svoje zvláštnosti', () => {
    const civs = Object.keys(CIVS)
    for (const civ of civs) {
      const [a, b] = make({ allTechs: true, players: bots(2, ['britons', civ]) }).players
      for (const kind of ['villager', 'soldier', 'archer', 'knight'] as const) expect(unitDef(b, kind), `${civ} ${kind}`).toEqual(unitDef(a, kind))
      const common = TECH_IDS.filter((t) => !(TECHS[t] as { civ?: string }).civ)
      expect(common.filter((t) => !hasTech(b, t) && hasTech(a, t)), civ).toEqual([])
      expect(b.civ).toBe(civ)
    }
  })

  it('klient se o volbách dozví', () => {
    const s = make({ allTechs: true, pop: 300, era: 'castle' })
    const c = createState(s.map)
    new SnapshotDecoder(0).apply(c, new SnapshotEncoder(0).encode(s))
    expect([c.maxPop, c.players.map((p) => p.common), c.players[0].age]).toEqual([300, [true, true], 'castle'])
  })

  it('čtyři dvojice drží spolu a sedí vedle sebe', () => {
    const teams = [1, 2, 3, 4, 1, 2, 3, 4]
    const s = make({ size: 120, players: bots(8, Object.keys(CIVS)), teams })
    for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) expect(allied(s, a, b)).toBe(teams[a] === teams[b])
    const gap = (a: number, b: number): number => Math.hypot(s.map.starts[a].x - s.map.starts[b].x, s.map.starts[a].y - s.map.starts[b].y)
    for (let a = 0; a < 4; a++) expect(gap(a, a + 4)).toBeLessThan(50)
  })
})

describe('počítač a volby', () => {
  const play = (over: Partial<MatchSettings>, minutes: number): GameState => {
    const settings = defaultSettings({ players: bots(2, ['britons', 'franks']), ...over })
    const s = createMatch(settings)
    for (let i = 0; i < minutes * 1200 && !s.over; i++) {
      runBots(s, settings)
      step(s, 0.05)
    }
    return s
  }

  it('v temném věku si dům i kasárna postaví sám', () => {
    const s = play({ era: 'dark' }, 6)
    for (const id of [0, 1]) expect([count(s, 'house', id) > 0, count(s, 'barracks', id) > 0]).toEqual([true, true])
  }, 60_000)

  it('v Post-Imperial staví a populaci nepřekročí', () => {
    const s = play({ era: 'postImperial', stock: 'high', pop: 100 }, 6)
    expect(Math.max(popUsed(s, 0), popUsed(s, 1))).toBeGreaterThan(15)
    expect(Math.max(popUsed(s, 0), popUsed(s, 1))).toBeLessThanOrEqual(100)
  }, 60_000)
})
