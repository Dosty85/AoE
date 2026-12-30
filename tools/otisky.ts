// Otisky zápasů dvou těžkých počítačů. Hlídají, že se bez nových voleb hraje do puntíku stejně jako dřív.
//   npx tsx tools/otisky.ts          zahraje semínka 1–20 a otisky uloží
//   npx tsx tools/otisky.ts --over   zahraje je znovu a porovná s uloženými
// Přepisovat uložené otisky jen tehdy, když se pravidla bez voleb mění schválně.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { CIVS } from '../shared/src/civs'
import { SIM_DT, SIM_HZ } from '../shared/src/constants'
import { defaultSettings, MAPS, MapType, MatchSettings } from '../shared/src/match'
import { runBots } from '../shared/src/sim/ai'
import { createMatch } from '../shared/src/sim/setup'
import { GameState } from '../shared/src/sim/state'
import { step } from '../shared/src/sim/step'

export const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1)
export const EARLY = 3 * 60 // s
const LIMIT = 60 * 60 // s, delší zápas se utne
const PARALLEL = 6
const FIXTURE = new URL('../tests/fixtures/otisky.json', import.meta.url)

export type Prints = { early: string; whole: string }

/** Jen vyjmenovaná pole, ať pozdější nová otisk nezmění. */
export function fingerprint(state: GameState): string {
  const seen = [
    state.tick,
    state.rng,
    state.players.map((p) => [p.food, p.wood, p.gold, p.stone]),
    state.entities.map((e) => [e.id, e.owner, e.kind, e.x, e.y, e.hp]),
  ]
  return createHash('sha256').update(JSON.stringify(seen)).digest('hex')
}

export function settingsFor(seed: number): MatchSettings {
  const maps = Object.keys(MAPS) as MapType[]
  const civs = Object.keys(CIVS)
  const players = [0, 1].map((k) => ({ name: `Počítač ${k + 1}`, civ: civs[(seed + k * 3) % civs.length], color: k, bot: 'hard' as const }))
  return defaultSettings({ seed, mapType: maps[(seed - 1) % maps.length], players })
}

/** Zahraje zápas do konce, nejdéle `seconds`. */
export function playTo(settings: MatchSettings, seconds = LIMIT, state = createMatch(settings)): GameState {
  while (!state.over && state.tick < seconds * SIM_HZ) {
    runBots(state, settings)
    step(state, SIM_DT)
  }
  return state
}

function prints(seed: number): Prints {
  const settings = settingsFor(seed)
  const state = playTo(settings, EARLY)
  const early = fingerprint(state)
  return { early, whole: fingerprint(playTo(settings, LIMIT, state)) }
}

/** Každé semínko ve vlastním procesu, několik naráz. */
async function all(): Promise<Record<number, Prints>> {
  const out: Record<number, Prints> = {}
  const queue = [...SEEDS]
  const worker = async (): Promise<void> => {
    for (let seed = queue.shift(); seed !== undefined; seed = queue.shift()) {
      const args = [...process.execArgv, fileURLToPath(import.meta.url), '--seminko', String(seed)]
      out[seed] = JSON.parse((await promisify(execFile)(process.execPath, args)).stdout) as Prints
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker))
  return out
}

async function main(): Promise<void> {
  const [flag, value] = process.argv.slice(2)
  if (flag === '--seminko') return void process.stdout.write(JSON.stringify(prints(Number(value))))
  if (flag !== undefined && flag !== '--over') throw new Error(`neznámý přepínač ${flag}`)
  const got = await all()
  if (!flag) {
    mkdirSync(dirname(fileURLToPath(FIXTURE)), { recursive: true })
    writeFileSync(FIXTURE, JSON.stringify(got, null, 2) + '\n')
    return console.log(`uloženo ${SEEDS.length} otisků`)
  }
  const saved = JSON.parse(readFileSync(FIXTURE, 'utf8')) as Record<number, Prints>
  const wrong = SEEDS.filter((s) => got[s].early !== saved[s]?.early || got[s].whole !== saved[s]?.whole)
  if (!wrong.length) return console.log(`všech ${SEEDS.length} otisků sedí`)
  console.error(`otisky nesedí u semínek: ${wrong.join(', ')}`)
  process.exitCode = 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) void main()
