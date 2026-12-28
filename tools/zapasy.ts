// Zápasy počítačů proti sobě bez obrazovky. Vypíše úspěšnost, délky a cenu přemýšlení.
//   npx tsx tools/zapasy.ts medium easy 100        soupeři a počet zápasů, každý druhý zápas si vymění strany
//   npx tsx tools/zapasy.ts easy human 14          proti hráči, který nic nedělá
//   npx tsx tools/zapasy.ts medium easy 100 1/2    první polovina, ať jde pustit víc procesů
//   npx tsx tools/zapasy.ts hard,easy,medium,easy  víc hráčů v jednom zápase
//   npx tsx tools/zapasy.ts hard+easy,medium+medium 8  dva proti dvěma
//   npx tsx tools/zapasy.ts civs 2                 těžký proti těžkému, každý národ s každým, 2 mapy s výměnou stran
// Národy se střídají. TRACE=1 vypisuje stav po minutách, MAPA=islands hraje jen na jedné mapě.
import { SIM_DT, SIM_HZ } from '../shared/src/constants'
import { Difficulty, MAPS, MapSize, MapType, MatchSettings, minSize } from '../shared/src/match'
import { CIVS } from '../shared/src/civs'
import { UNITS, UNIT_KINDS } from '../shared/src/data/units'
import { runBots } from '../shared/src/sim/ai'
import { createMatch } from '../shared/src/sim/setup'
import { step } from '../shared/src/sim/step'

const LIMIT = 60 * 60 // s, delší zápas se počítá jako zaseknutý
const TYPES = process.env.MAPA ? [process.env.MAPA as MapType] : (Object.keys(MAPS) as MapType[])
const SIZES: MapSize[] = [48, 72, 96]

const min = (s: number): string => (s / 60).toFixed(1)

type Who = Difficulty | 'human'

export interface Outcome {
  winners: number[]
  seconds: number
  think: number // ms přemýšlení na krok
  worst: number // ms nejdražší krok
  ages: Record<string, number>[] // kdy který hráč došel do věku, s
}

const NAMES = Object.keys(CIVS)
const trained = new Map<string, number>() // kolik čeho všichni dohromady vycvičili

export function play(settings: MatchSettings, limit = LIMIT): Outcome {
  const state = createMatch(settings)
  let think = 0
  let worst = 0
  const ages: Outcome['ages'] = state.players.map(() => ({}))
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
      for (const e of state.entities) if (e.id >= last) trained.set(e.kind, (trained.get(e.kind) ?? 0) + 1)
      last = state.nextId
    }
    if (process.env.TRACE && state.tick % (60 * SIM_HZ) === 0) trace(state)
  }
  return { winners: state.winners, seconds: state.tick / SIM_HZ, think: think / state.tick, worst, ages }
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
  return { seed: 1000 + i * 7919, mapType, size, players }
}

/** Každý národ s každým, oba hrají za těžkého. */
function civs(maps: number, k: number, of: number): void {
  const wins = NAMES.map(() => 0)
  const games = NAMES.map(() => 0)
  let i = 0
  for (let a = 0; a < NAMES.length; a++) {
    for (let b = a + 1; b < NAMES.length; b++) {
      for (let m = 0; m < maps * 2; m++, i++) {
        if (i % of !== k - 1) continue
        const pair = m % 2 ? [b, a] : [a, b]
        const r = play(setup(a * 10 + b + (m >> 1) * 5, ['hard', 'hard'], pair.map((p) => NAMES[p])))
        pair.forEach((p) => games[p]++)
        for (const w of r.winners) wins[pair[w]]++
        const who = r.winners.map((w) => NAMES[pair[w]]).join('+') || '-'
        console.log(`${pair.map((p) => NAMES[p]).join(' × ')} → ${who} za ${(r.seconds / 60).toFixed(1)} min`)
      }
    }
  }
  console.log()
  NAMES.forEach((n, p) => console.log(`${n} ${wins[p]}/${games[p]}`))
  report()
}

/** Čeho se kolik vycvičilo. Vyšší stupně vznikají výzkumem, proto se vypisují jen první. */
function report(): void {
  const first = UNIT_KINDS.filter((u) => !UNITS[u].upgradeFrom && !UNITS[u].worker)
  const n = (u: string): number => UNIT_KINDS.filter((x) => x === u || line(x) === u).reduce((sum, x) => sum + (trained.get(x) ?? 0), 0)
  console.log(`vycvičeno: ${first.map((u) => `${u} ${n(u)}`).join(', ')}`)
}

const line = (k: (typeof UNIT_KINDS)[number]): string => (UNITS[k].upgradeFrom ? line(UNITS[k].upgradeFrom as typeof k) : k)

function main(): void {
  const args = process.argv.slice(2)
  if (args[0] === 'civs') {
    const [k, of] = (args[2] ?? '1/1').split('/').map(Number)
    return civs(Number(args[1] ?? 1), k, of)
  }
  const many = args[0].includes(',')
  const who = (many ? args[0].split(/[,+]/) : args.slice(0, 2)) as Who[]
  // hard+easy,hard+easy: plus spojuje do týmu
  const teams = args[0].includes('+') ? args[0].split(',').flatMap((t, k) => t.split('+').map(() => k + 1)) : undefined
  const [count = '20', part = '1/1'] = args.slice(many ? 1 : 2)
  const [k, of] = part.split('/').map(Number)
  const wins = who.map(() => 0)
  const lengths: number[] = []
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
    lengths.push(r.seconds)
    think += r.think
    worst = Math.max(worst, r.worst)
    const name = r.winners.map((w) => who[order[w]]).join('+') || 'nerozhodně'
    console.log(`${i} ${settings.mapType} ${settings.size} strana ${turn} → ${name} za ${(r.seconds / 60).toFixed(1)} min, ${r.think.toFixed(3)} ms/krok, věky ${r.ages.map((a) => Object.entries(a).slice(1).map(([, t]) => min(t)).join(' ') || '-').join(' | ')}`)
  }
  lengths.sort((a, b) => a - b)
  console.log(`\nzápasů ${lengths.length}: ${who.map((w, p) => `${w} ${wins[p]}`).join(', ')}, zaseknutých ${stuck}`)
  console.log(`délka min ${min(lengths[0])}, medián ${min(lengths[lengths.length >> 1])}, nejdelší ${min(lengths[lengths.length - 1])} min`)
  console.log(`přemýšlení ${(think / lengths.length).toFixed(3)} ms na krok v průměru, nejdražší krok ${worst.toFixed(1)} ms`)
  report()
}

main()
