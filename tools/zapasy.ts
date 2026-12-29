// Zápasy počítačů proti sobě bez obrazovky. Vypíše úspěšnost, délky a cenu přemýšlení.
//   npx tsx tools/zapasy.ts medium easy 100        soupeři a počet zápasů, každý druhý zápas si vymění strany
//   npx tsx tools/zapasy.ts easy human 14          proti hráči, který nic nedělá
//   npx tsx tools/zapasy.ts medium easy 100 1/2    první polovina, ať jde pustit víc procesů
//   npx tsx tools/zapasy.ts hard,easy,medium,easy  víc hráčů v jednom zápase
//   npx tsx tools/zapasy.ts hard+easy,medium+medium 8  dva proti dvěma
//   npx tsx tools/zapasy.ts civs 2                 těžký proti těžkému, každý národ s každým, 2 mapy s výměnou stran
//   OUT=a.jsonl npx tsx tools/zapasy.ts civs 2 3/9  třetí devítina, výsledky přidá do souboru
//   npx tsx tools/zapasy.ts souhrn a.jsonl         úspěšnost národů, složení vojsk a délky ze souborů
// Národy se střídají. SEED=1000 posune semínka map, ať se neladí a neověřuje na stejných. TRACE=1 vypisuje stav po minutách,
// MAPA=islands hraje jen na jedné mapě, NAROD=franks,mayans pustí z ligy jen zápasy těchto národů.
import { appendFileSync, readFileSync } from 'node:fs'
import { SIM_DT, SIM_HZ } from '../shared/src/constants'
import { Difficulty, MAPS, MapSize, MapType, MatchSettings, minSize } from '../shared/src/match'
import { CIVS } from '../shared/src/civs'
import { baseOf } from '../shared/src/data/effects'
import { UNITS, UNIT_KINDS, UnitKind } from '../shared/src/data/units'
import { runBots } from '../shared/src/sim/ai'
import { isFighter } from '../shared/src/sim/ai/roles'
import { createMatch } from '../shared/src/sim/setup'
import { step } from '../shared/src/sim/step'

const LIMIT = 60 * 60 // s, delší zápas se počítá jako zaseknutý
const TYPES = process.env.MAPA ? [process.env.MAPA as MapType] : (Object.keys(MAPS) as MapType[])
const SIZES: MapSize[] = [48, 72, 96] // větší minSize vybere sám, když je hráčů víc

const min = (s: number): string => (s / 60).toFixed(1)

type Who = Difficulty | 'human'

export interface Outcome {
  winners: number[]
  seconds: number
  think: number // ms přemýšlení na krok
  worst: number // ms nejdražší krok
  ages: Record<string, number>[] // kdy který hráč došel do věku, s
  armies: Record<string, number>[] // kolik vojáků které linie kdo vycvičil
}

const NAMES = Object.keys(CIVS)
const ONLY = process.env.NAROD?.split(',')
const SHIFT = Number(process.env.SEED ?? 0)
const done: Outcome[] = []

export function play(settings: MatchSettings, limit = LIMIT): Outcome {
  const state = createMatch(settings)
  let think = 0
  let worst = 0
  const ages: Outcome['ages'] = state.players.map(() => ({}))
  const armies: Outcome['armies'] = state.players.map(() => ({}))
  let last = state.nextId
  while (!state.over && state.tick < limit * SIM_HZ) {
    const t = performance.now()
    runBots(state, settings)
    const ms = performance.now() - t
    think += ms
    worst = Math.max(worst, ms)
    step(state, SIM_DT)
    for (const p of state.players) ages[p.id][p.age] ??= state.tick / SIM_HZ
    if (state.nextId !== last) {
      for (const e of state.entities) {
        if (e.id < last || e.owner < 0 || !isFighter(e.kind)) continue
        const line = baseOf(e.kind as UnitKind)
        armies[e.owner][line] = (armies[e.owner][line] ?? 0) + 1
      }
      last = state.nextId
    }
    if (process.env.TRACE && state.tick % (60 * SIM_HZ) === 0) trace(state)
  }
  const out = { winners: state.winners, seconds: state.tick / SIM_HZ, think: think / state.tick, worst, ages, armies }
  done.push(out)
  return out
}

function trace(state: ReturnType<typeof createMatch>): void {
  const row = state.players.map((p) => {
    const mine = state.entities.filter((e) => e.owner === p.id)
    const n: Record<string, number> = {}
    for (const e of mine) n[e.kind] = (n[e.kind] ?? 0) + 1
    const idle = mine.filter((e) => e.kind === 'villager' && e.act === 'idle').length
    const tc = mine.find((e) => e.kind === 'townCenter')?.hp ?? 0
    return `[${p.age} ${p.techs.length}] ${Object.entries(n).map(([k, c]) => `${k.slice(0, 5)}${c}`).join(' ')} idle${idle} tc${Math.round(tc)} ${['food', 'wood', 'gold', 'stone'].map((r) => Math.floor(p[r as 'food'])).join('/')}`
  })
  console.log(`  ${state.tick / SIM_HZ / 60}min | ${row.join(' | ')}`)
}

export function setup(i: number, who: Who[], civs: string[]): MatchSettings {
  const mapType = TYPES[i % TYPES.length]
  const size = Math.max(SIZES[Math.floor(i / TYPES.length) % SIZES.length], minSize(mapType, who.length)) as MapSize
  const players = who.map((w, k) => ({ name: `${w} ${k + 1}`, civ: civs[k], color: k, bot: w === 'human' ? null : w }))
  return { seed: 1000 + (i + SHIFT) * 7919, mapType, size, players }
}

type Game = Omit<Outcome, 'think' | 'worst'> & { civs: string[] }

/** Každý národ s každým, oba hrají za těžkého. */
function civs(maps: number, k: number, of: number): void {
  const all: Game[] = []
  let i = 0
  for (let a = 0; a < NAMES.length; a++) {
    for (let b = a + 1; b < NAMES.length; b++) {
      if (ONLY && !ONLY.includes(NAMES[a]) && !ONLY.includes(NAMES[b])) continue
      for (let m = 0; m < maps * 2; m++, i++) {
        if (i % of !== k - 1) continue
        const pair = (m % 2 ? [b, a] : [a, b]).map((p) => NAMES[p])
        const { winners, seconds, ages, armies } = play(setup(a * 10 + b + (m >> 1) * 5, ['hard', 'hard'], pair))
        const r = { civs: pair, winners, seconds, ages, armies }
        all.push(r)
        if (process.env.OUT) appendFileSync(process.env.OUT, JSON.stringify(r) + '\n')
        else console.log(`${pair.join(' × ')} → ${winners.map((w) => pair[w]).join('+') || '-'} za ${min(seconds)} min`)
      }
    }
  }
  if (!process.env.OUT) summary(all)
}

const pct = (part: number, all: number): string => `${Math.round((100 * part) / Math.max(1, all))} %`

/** Úspěšnost národů s 95% nejistotou, délky a co se cvičilo. */
function summary(all: readonly Game[]): void {
  for (const n of NAMES) {
    const games = all.filter((r) => r.civs.includes(n))
    if (!games.length) continue
    const wins = games.filter((r) => r.winners.some((w) => r.civs[w] === n)).length
    const p = wins / games.length
    const own = games.map((r) => r.armies[r.civs.indexOf(n)])
    const late = games.filter((r) => r.ages[r.civs.indexOf(n)].castle).length
    console.log(`${n.padEnd(11)} ${wins}/${games.length} = ${pct(wins, games.length)} ± ${Math.round(196 * Math.sqrt((p * (1 - p)) / games.length))}, v hradním ${pct(late, games.length)}, ${mix(own, 5)}`)
  }
  console.log(`celkem: ${mix(all.flatMap((r) => r.armies), 40)}`)
  lengths(all)
}

/** Podíly linií ve vojsku podle počtu kusů. */
function mix(armies: readonly Record<string, number>[], most: number): string {
  const n = new Map<string, number>()
  for (const a of armies) for (const [k, c] of Object.entries(a)) n.set(k, (n.get(k) ?? 0) + c)
  const sum = [...n.values()].reduce((x, y) => x + y, 0)
  const unused = most < 10 ? '' : `, nikdy ${UNIT_KINDS.filter((u) => isFighter(u) && !UNITS[u].upgradeFrom && !n.has(u)).join(' ') || 'nic'}`
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, most).map(([k, c]) => `${k} ${((100 * c) / sum).toFixed(1)}`).join(', ') + unused
}

function lengths(all: readonly Pick<Outcome, 'seconds' | 'ages' | 'winners'>[]): void {
  const s = all.map((r) => r.seconds).sort((a, b) => a - b)
  const at = (q: number): string => min(s[Math.min(s.length - 1, Math.floor(s.length * q))])
  const got = (age: string, who: 'some' | 'every'): string => pct(all.filter((r) => r.ages[who]((a) => a[age])).length, all.length)
  console.log(`zápasů ${all.length}, nerozhodných ${all.filter((r) => !r.winners.length).length}, délka 10 % ${at(0.1)}, medián ${at(0.5)}, 90 % ${at(0.9)}, nejdelší ${min(s[s.length - 1])} min`)
  console.log(`v hradním věku aspoň jeden ${got('castle', 'some')}, oba ${got('castle', 'every')}, v imperiálním aspoň jeden ${got('imperial', 'some')}`)
}

function main(): void {
  const args = process.argv.slice(2)
  if (args[0] === 'civs') {
    const [k, of] = (args[2] ?? '1/1').split('/').map(Number)
    return civs(Number(args[1] ?? 1), k, of)
  }
  if (args[0] === 'souhrn') return summary(args.slice(1).flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Game)))
  const many = args[0].includes(',')
  const who = (many ? args[0].split(/[,+]/) : args.slice(0, 2)) as Who[]
  // hard+easy,hard+easy: plus spojuje do týmu
  const teams = args[0].includes('+') ? args[0].split(',').flatMap((t, k) => t.split('+').map(() => k + 1)) : undefined
  const [count = '20', part = '1/1'] = args.slice(many ? 1 : 2)
  const [k, of] = part.split('/').map(Number)
  const wins = who.map(() => 0)
  let stuck = 0
  let think = 0
  let worst = 0
  for (let i = k - 1; i < Number(count); i += of) {
    // každý zápas začíná jiný hráč na prvním místě
    const turn = i % who.length
    const order = who.map((_, p) => (p + turn) % who.length)
    const settings = setup(i, order.map((p) => who[p]), order.map((p) => NAMES[(i + Math.floor(i / NAMES.length) + p * 3) % NAMES.length]))
    if (teams) settings.teams = order.map((p) => teams[p])
    const r = play(settings)
    if (!r.winners.length) stuck++
    for (const w of r.winners) wins[order[w]]++
    think += r.think
    worst = Math.max(worst, r.worst)
    const name = r.winners.map((w) => who[order[w]]).join('+') || 'nerozhodně'
    console.log(`${i} ${settings.mapType} ${settings.size} strana ${turn} → ${name} za ${(r.seconds / 60).toFixed(1)} min, ${r.think.toFixed(3)} ms/krok, věky ${r.ages.map((a) => Object.entries(a).slice(1).map(([, t]) => min(t)).join(' ') || '-').join(' | ')}`)
  }
  console.log(`\nzápasů ${done.length}: ${who.map((w, p) => `${w} ${wins[p]}`).join(', ')}, zaseknutých ${stuck}`)
  lengths(done)
  console.log(`přemýšlení ${(think / done.length).toFixed(3)} ms na krok v průměru, nejdražší krok ${worst.toFixed(1)} ms`)
  console.log(`vycvičeno: ${mix(done.flatMap((r) => r.armies), 40)}`)
}

main()
