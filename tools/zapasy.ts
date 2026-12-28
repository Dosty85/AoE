// Zápasy počítačů proti sobě bez obrazovky. Vypíše úspěšnost, délky a cenu přemýšlení.
//   npx tsx tools/zapasy.ts medium easy 100        soupeři a počet zápasů, každý druhý zápas si vymění strany
//   npx tsx tools/zapasy.ts easy human 14          proti hráči, který nic nedělá
//   npx tsx tools/zapasy.ts medium easy 100 1/2    první polovina, ať jde pustit víc procesů
//   npx tsx tools/zapasy.ts hard,easy,medium,easy  víc hráčů v jednom zápase
import { SIM_DT, SIM_HZ } from '../shared/src/constants'
import { Difficulty, MAPS, MapSize, MapType, MatchSettings, minSize } from '../shared/src/match'
import { runBots } from '../shared/src/sim/ai'
import { createMatch } from '../shared/src/sim/setup'
import { step } from '../shared/src/sim/step'

const LIMIT = 60 * 60 // s, delší zápas se počítá jako zaseknutý
const TYPES = (Object.keys(MAPS) as MapType[]).filter((t) => t !== 'islands')
const SIZES: MapSize[] = [48, 72, 96]

type Who = Difficulty | 'human'

export interface Outcome {
  winner: number | null
  seconds: number
  think: number // ms přemýšlení na krok
  worst: number // ms nejdražší krok
}

export function play(settings: MatchSettings, limit = LIMIT): Outcome {
  const state = createMatch(settings)
  let think = 0
  let worst = 0
  while (!state.over && state.tick < limit * SIM_HZ) {
    const t = performance.now()
    runBots(state, settings)
    const ms = performance.now() - t
    think += ms
    worst = Math.max(worst, ms)
    step(state, SIM_DT)
    if (process.env.TRACE && state.tick % (60 * SIM_HZ) === 0) trace(state)
  }
  return { winner: state.winner, seconds: state.tick / SIM_HZ, think: think / state.tick, worst }
}

function trace(state: ReturnType<typeof createMatch>): void {
  const row = state.players.map((p) => {
    const mine = state.entities.filter((e) => e.owner === p.id)
    const n: Record<string, number> = {}
    for (const e of mine) n[e.kind] = (n[e.kind] ?? 0) + 1
    const idle = mine.filter((e) => e.kind === 'villager' && e.act === 'idle').length
    const tc = mine.find((e) => e.kind === 'townCenter')?.hp ?? 0
    return `${Object.entries(n).map(([k, c]) => `${k.slice(0, 5)}${c}`).join(' ')} idle${idle} tc${Math.round(tc)} ${['food', 'wood', 'gold', 'stone'].map((r) => Math.floor(p[r as 'food'])).join('/')}`
  })
  console.log(`  ${state.tick / SIM_HZ / 60}min | ${row.join(' | ')}`)
}

export function setup(i: number, who: Who[]): MatchSettings {
  const mapType = TYPES[i % TYPES.length]
  const size = Math.max(SIZES[Math.floor(i / TYPES.length) % SIZES.length], minSize(mapType, who.length)) as MapSize
  const players = who.map((w, k) => ({ name: `${w} ${k + 1}`, civ: 'britons', color: k, bot: w === 'human' ? null : w }))
  return { seed: 1000 + i * 7919, mapType, size, players }
}

function main(): void {
  const args = process.argv.slice(2)
  const many = args[0].includes(',')
  const who = (many ? args[0].split(',') : args.slice(0, 2)) as Who[]
  const [count = '20', part = '1/1'] = args.slice(many ? 1 : 2)
  const [k, of] = part.split('/').map(Number)
  const wins = who.map(() => 0)
  const lengths: number[] = []
  let stuck = 0
  let think = 0
  let worst = 0
  for (let i = k - 1; i < Number(count); i += of) {
    // každý zápas začíná jiný hráč na prvním místě
    const turn = Math.floor(i / of) % who.length
    const order = who.map((_, p) => (p + turn) % who.length)
    const settings = setup(i, order.map((p) => who[p]))
    const r = play(settings)
    if (r.winner === null) stuck++
    else wins[order[r.winner]]++
    lengths.push(r.seconds)
    think += r.think
    worst = Math.max(worst, r.worst)
    const name = r.winner === null ? 'nerozhodně' : who[order[r.winner]]
    console.log(`${i} ${settings.mapType} ${settings.size} strana ${turn} → ${name} za ${(r.seconds / 60).toFixed(1)} min, ${r.think.toFixed(3)} ms/krok`)
  }
  lengths.sort((a, b) => a - b)
  const min = (s: number): string => (s / 60).toFixed(1)
  console.log(`\nzápasů ${lengths.length}: ${who.map((w, p) => `${w} ${wins[p]}`).join(', ')}, zaseknutých ${stuck}`)
  console.log(`délka min ${min(lengths[0])}, medián ${min(lengths[lengths.length >> 1])}, nejdelší ${min(lengths[lengths.length - 1])} min`)
  console.log(`přemýšlení ${(think / lengths.length).toFixed(3)} ms na krok v průměru, nejdražší krok ${worst.toFixed(1)} ms`)
}

main()
