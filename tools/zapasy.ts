// Zápasy počítačů proti sobě bez obrazovky. Vypíše úspěšnost, délky a cenu přemýšlení.
//   npx tsx tools/zapasy.ts medium easy 100        soupeři a počet zápasů, každý druhý zápas si vymění strany
//   npx tsx tools/zapasy.ts easy human 14          proti hráči, který nic nedělá
//   npx tsx tools/zapasy.ts medium easy 100 1/2    první polovina, ať jde pustit víc procesů
//   npx tsx tools/zapasy.ts hard,easy,medium,easy  víc hráčů v jednom zápase
//   npx tsx tools/zapasy.ts hard+easy,medium+medium 8  dva proti dvěma
//   npx tsx tools/zapasy.ts civs 2                 těžký proti těžkému, každý národ s každým, 2 mapy s výměnou stran
//   OUT=a.jsonl npx tsx tools/zapasy.ts civs 2 3/9  třetí devítina, výsledky přidá do souboru
//   npx tsx tools/zapasy.ts souhrn a.jsonl         úspěšnost, složení vojsk a délky ze souborů, ligy i obyčejných zápasů
//   PRIRODA=high LEGENDY=1 RAZ=both STEJNY=1 OUT=a.jsonl npx tsx tools/zapasy.ts hard hard 200 1/10   desetina měření přírody
// Národy se střídají. SEED=1000 posune semínka map, ať se neladí a neověřuje na stejných. TRACE=1 vypisuje stav po minutách,
// MAPA=islands hraje jen na jedné mapě, NAROD=franks,mayans pustí z ligy jen zápasy těchto národů, STEJNY=1 dá mimo ligu oběma stejný.
// PRIRODA=low|medium|high, LEGENDY=1 a RAZ=both|good|harsh|show zapnou přírodu. Vypíše se pak první škodlivá událost a na koho šla,
// návštěva obra a kolik vesničanů kdo ztratil. Zápas, který do hodiny neskončil, je označený ZASEKNUTÝ.
import { appendFileSync, readFileSync, realpathSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { SIM_DT, SIM_HZ } from '../shared/src/constants'
import { Difficulty, MAPS, MOODS, MapSize, MapType, MatchSettings, Mood, NATURES, NatureLevel, minSize } from '../shared/src/match'
import { CIVS } from '../shared/src/civs'
import { baseOf } from '../shared/src/data/effects'
import { NATURE, NatureKind } from '../shared/src/data/nature'
import { UNITS, UNIT_KINDS, UnitKind } from '../shared/src/data/units'
import { runBots } from '../shared/src/sim/ai'
import { isFighter } from '../shared/src/sim/ai/roles'
import { BY_NATURE } from '../shared/src/sim/nature/harm'
import { createMatch } from '../shared/src/sim/setup'
import { dist } from '../shared/src/sim/shots'
import { Entity, GameState, isWorker } from '../shared/src/sim/state'
import { step } from '../shared/src/sim/step'

const LIMIT = 60 * 60 // s, delší zápas se počítá jako zaseknutý
const TYPES = process.env.MAPA ? [process.env.MAPA as MapType] : (Object.keys(MAPS) as MapType[])
const SIZES: MapSize[] = [60, 90, 120] // větší minSize vybere sám, když je hráčů víc

const min = (s: number): string => (s / 60).toFixed(1)

type Who = Difficulty | 'human'

export interface Outcome {
  winners: number[]
  seconds: number
  think: number // ms přemýšlení na krok
  worst: number // ms nejdražší krok
  ages: Record<string, number>[] // kdy který hráč došel do věku, s
  armies: Record<string, number>[] // kolik vojáků které linie kdo vycvičil
  stuck: boolean // do limitu neskončil
  nature?: Wild
}

type Cause = 'raid' | 'giant' | 'other'

/** Co v zápase udělala příroda. Časy jsou v sekundách. */
interface Wild {
  first: { kind: NatureKind; of: number; at: number } | null // první škodlivá událost, která na někoho mířila
  aimed: number[] // kolik jich na koho šlo, bez ohně, který patří k bouřce
  giant: { at: number; of: number; angered: boolean; units: number; buildings: number; by: number[] | null } | null // `by` = kdo ho skolil, od největšího podílu
  lost: Record<Cause, number>[] // vesničani, které hráči zabila příroda
}

const NAMES = Object.keys(CIVS)
const ONLY = process.env.NAROD?.split(',')
const SHIFT = Number(process.env.SEED ?? 0)
const done: Outcome[] = []

/** Volba z prostředí, překlep se nesmí tiše měřit jako vypnutá příroda. */
function choice<T extends string>(name: string, among: Record<T, unknown>): T | undefined {
  const v = process.env[name]
  if (v !== undefined && !(v in among)) throw new Error(`${name}=${v} není, jde ${Object.keys(among).join(', ')}`)
  return v as T | undefined
}
const nature = choice<NatureLevel>('PRIRODA', NATURES)
const mood = choice<Mood>('RAZ', MOODS)
const SWITCH = { 0: false, 1: true }
const legends = choice<'0' | '1'>('LEGENDY', SWITCH) === '1'
const mirror = choice<'0' | '1'>('STEJNY', SWITCH) === '1'
if (Number.isNaN(SHIFT)) throw new Error(`SEED=${process.env.SEED} není číslo`)

/** Zapisuje, co dělá příroda. Volá se po každém kroku, do stavu nesahá. */
export function watcher(state: GameState): { wild: Wild; look: () => void } {
  const wild: Wild = { first: null, aimed: state.players.map(() => 0), giant: null, lost: state.players.map(() => ({ raid: 0, giant: 0, other: 0 })) }
  const folk = new Map<number, { e: Entity; spoiled: number }>()
  let known = 0 // poslední událost, o které už se ví
  let nextId = 0
  let shares: Record<number, number> = {}
  let ogre: Entity | undefined // drží se i padlý, ze seznamu ho simulace vyndá hned
  const look = (): void => {
    const { events, bands, giant, damage, wrath } = state.nature!
    for (const ev of events) {
      const [of] = ev.targets
      if (ev.kind === 'giant' && ev.id > known) wild.giant = { at: ev.on / SIM_HZ, of, angered: wrath?.player != null, units: 0, buildings: 0, by: null }
      if (ev.kind === 'giant') Object.assign(wild.giant!, { at: ev.on / SIM_HZ, ...ev.toll[of] })
      if (ev.id <= known || ev.show || ev.kind === 'fire' || !NATURE[ev.kind].harm || of === undefined) continue
      wild.aimed[of]++
      wild.first ??= { kind: ev.kind, of, at: ev.start / SIM_HZ }
    }
    known = Math.max(known, ...events.map((ev) => ev.id))
    if (state.nextId !== nextId) for (const e of state.entities) if (e.owner >= 0 && isWorker(e) && !folk.has(e.id)) folk.set(e.id, { e, spoiled: e.spoiled })
    nextId = state.nextId
    const now = giant ? state.entities.find((e) => e.id === giant.unit) : undefined
    ogre = now ?? (ogre && ogre.hp <= 0 && !wild.giant!.by ? ogre : undefined) // padl v tomhle kroku, nebo odešel
    if (ogre) shares = damage[ogre.id] ?? shares
    if (ogre && ogre.hp <= 0) {
      const by = Object.keys(shares).map(Number).sort((a, b) => shares[b] - shares[a])
      wild.giant!.by = by.length || ogre.hurtBy < 0 ? by : [ogre.hurtBy]
    }
    for (const [id, { e, spoiled }] of folk) {
      if (e.hp > 0) {
        folk.get(id)!.spoiled = e.spoiled
        continue
      }
      folk.delete(id)
      if (e.hurtBy !== BY_NATURE) continue
      // blesk, oheň a tornádo píšou do `spoiled`, rány od obra a nájezdníků ne
      const struck = e.spoiled > spoiled
      const raid = bands.some((b) => b.ids.some((i) => state.entities.some((o) => o.id === i && dist(o, e) < 9)))
      wild.lost[e.owner][struck ? 'other' : ogre && dist(ogre, e) < 4 ? 'giant' : raid ? 'raid' : 'other']++
    }
  }
  return { wild, look }
}

export function play(settings: MatchSettings, limit = LIMIT): Outcome {
  const state = createMatch(settings)
  let think = 0
  let worst = 0
  const ages: Outcome['ages'] = state.players.map(() => ({}))
  const armies: Outcome['armies'] = state.players.map(() => ({}))
  let last = state.nextId
  const watch = state.nature && watcher(state)
  while (!state.over && state.tick < limit * SIM_HZ) {
    const t = performance.now()
    runBots(state, settings)
    const ms = performance.now() - t
    think += ms
    worst = Math.max(worst, ms)
    step(state, SIM_DT)
    watch?.look()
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
  const out = { winners: state.winners, seconds: state.tick / SIM_HZ, think: think / state.tick, worst, ages, armies, stuck: !state.over, ...(watch && { nature: watch.wild }) }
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
  return { seed: 1000 + (i + SHIFT) * 7919, mapType, size, players, ...(nature && { nature }), ...(legends && { legends }), ...(mood && { mood }) }
}

type Game = Omit<Outcome, 'think' | 'worst'> & { civs: string[]; who?: string[] } // `who` má jen zápas mimo ligu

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
        const { think: _, worst: __, ...result } = play(setup(a * 10 + b + (m >> 1) * 5, ['hard', 'hard'], pair))
        const r = { civs: pair, ...result }
        all.push(r)
        if (process.env.OUT) appendFileSync(process.env.OUT, JSON.stringify(r) + '\n')
        else console.log(`${pair.join(' × ')} → ${r.stuck ? 'ZASEKNUTÝ' : r.winners.map((w) => pair[w]).join('+') || '-'} za ${min(r.seconds)} min${wildLine(r.nature)}`)
      }
    }
  }
  if (!process.env.OUT) summary(all)
}

const pct = (part: number, all: number): string => `${Math.round((100 * part) / Math.max(1, all))} %`

/** Úspěšnost národů s 95% nejistotou, délky a co se cvičilo. */
function summary(all: readonly Game[]): void {
  sides(all.filter((r) => r.who))
  for (const n of NAMES) {
    const games = all.filter((r) => r.civs.includes(n))
    if (!games.length) continue
    const fair = games.filter((r) => r.civs.indexOf(n) === r.civs.lastIndexOf(n)) // proti sobě samému vyhraje vždycky
    const wins = fair.filter((r) => r.winners.some((w) => r.civs[w] === n)).length
    const own = games.flatMap((r) => r.civs.flatMap((c, p) => (c === n ? [{ army: r.armies[p], ages: r.ages[p] }] : [])))
    const late = own.filter((o) => o.ages.castle).length
    console.log(`${n.padEnd(11)} ${fair.length ? rate(wins, fair.length) : 'jen sám proti sobě'}, v hradním ${pct(late, own.length)}, ${mix(own.map((o) => o.army), 5)}`)
  }
  console.log(`celkem: ${mix(all.flatMap((r) => r.armies), 40)}`)
  lengths(all)
  wildlife(all)
}

/** Kolikrát kdo vyhrál mimo ligu. */
function sides(all: readonly Game[]): void {
  const names = [...new Set(all.flatMap((r) => r.who!))].sort()
  if (names.length) console.log(names.map((n) => `${n} ${rate(all.filter((r) => r.winners.some((w) => r.who![w] === n)).length, all.filter((r) => r.who!.includes(n)).length)}`).join(', '))
}

/** Podíl s 95% nejistotou. */
const rate = (part: number, all: number): string => `${part}/${all} = ${pct(part, all)} ± ${Math.round(196 * Math.sqrt(((part / all) * (1 - part / all)) / all) || 0)}`

/** Hráč do výpisu, v pořadí, v jakém v zápase hraje. */
const nth = (p: number): string => `${p + 1}.`

/** Co udělala příroda, na jeden řádek. */
function wildLine(w?: Wild): string {
  if (!w) return ''
  const first = w.first ? `první ${w.first.kind} na ${nth(w.first.of)} v ${min(w.first.at)}` : 'nic škodlivého'
  const g = w.giant
  const giant = g ? `, obr na ${nth(g.of)} v ${min(g.at)}${g.angered ? ' z hněvu' : ''}, padlo ${g.units}+${g.buildings} budov, ${g.by ? `skolil ${g.by.map(nth).join('+') || 'nikdo'}` : 'odešel'}` : ''
  return `, ${first}, celkem ${w.aimed.join(':')}${giant}, vesničanů padlo nájezdníkům ${w.lost.map((l) => l.raid).join(':')}, obrovi ${w.lost.map((l) => l.giant).join(':')}, jinak ${w.lost.map((l) => l.other).join(':')}`
}

const mean = (n: readonly number[]): string => (n.reduce((a, b) => a + b, 0) / Math.max(1, n.length)).toFixed(1)

/** Rozhodla příroda? Kdo dostal první škodlivou událost, má vyhrát skoro stejně často jako ostatní. */
function wildlife(all: readonly Pick<Game, 'winners' | 'nature'>[]): void {
  const games = all.filter((r) => r.nature)
  if (!games.length) return
  const hit = games.filter((r) => r.nature!.first && r.winners.length)
  const won = (list: typeof hit): string => rate(list.filter((r) => r.winners.includes(r.nature!.first!.of)).length, list.length)
  console.log(`první škodlivá událost: její cíl vyhrál ${won(hit)}`)
  for (const kind of [...new Set(hit.map((r) => r.nature!.first!.kind))].sort()) console.log(`  ${kind.padEnd(8)} ${won(hit.filter((r) => r.nature!.first!.kind === kind))}`)
  console.log(`mířených událostí na zápas ${mean(games.map((r) => r.nature!.aimed.reduce((a, b) => a + b, 0)))}, vesničanů na zápas padlo nájezdníkům ${mean(games.map((r) => r.nature!.lost.reduce((a, l) => a + l.raid, 0)))}, obrovi ${mean(games.map((r) => r.nature!.lost.reduce((a, l) => a + l.giant, 0)))}, jinak ${mean(games.map((r) => r.nature!.lost.reduce((a, l) => a + l.other, 0)))}`)
  const visits = games.filter((r) => r.nature!.giant && r.winners.length)
  if (!visits.length) return
  const giants = visits.map((r) => r.nature!.giant!)
  console.log(`obr přišel v ${visits.length} zápasech, z hněvu ${giants.filter((g) => g.angered).length}, skolený ${giants.filter((g) => g.by).length}, padlo mu průměrně ${mean(giants.map((g) => g.units))} jednotek a ${mean(giants.map((g) => g.buildings))} budov, jeho cíl vyhrál ${rate(visits.filter((r) => r.winners.includes(r.nature!.giant!.of)).length, visits.length)}`)
}

/** Podíly linií ve vojsku podle počtu kusů. */
function mix(armies: readonly Record<string, number>[], most: number): string {
  const n = new Map<string, number>()
  for (const a of armies) for (const [k, c] of Object.entries(a)) n.set(k, (n.get(k) ?? 0) + c)
  const sum = [...n.values()].reduce((x, y) => x + y, 0)
  const unused = most < 10 ? '' : `, nikdy ${UNIT_KINDS.filter((u) => isFighter(u) && !UNITS[u].upgradeFrom && !n.has(u)).join(' ') || 'nic'}`
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, most).map(([k, c]) => `${k} ${((100 * c) / sum).toFixed(1)}`).join(', ') + unused
}

function lengths(all: readonly Pick<Outcome, 'seconds' | 'ages' | 'winners' | 'stuck'>[]): void {
  const s = all.map((r) => r.seconds).sort((a, b) => a - b)
  const at = (q: number): string => min(s[Math.min(s.length - 1, Math.floor(s.length * q))])
  const got = (age: string, who: 'some' | 'every'): string => pct(all.filter((r) => r.ages[who]((a) => a[age])).length, all.length)
  console.log(`zápasů ${all.length}, nerozhodných ${all.filter((r) => !r.winners.length).length}, zaseknutých ${all.filter((r) => r.stuck).length}, délka 10 % ${at(0.1)}, medián ${at(0.5)}, 90 % ${at(0.9)}, nejdelší ${min(s[s.length - 1])} min`)
  console.log(`v hradním věku aspoň jeden ${got('castle', 'some')}, oba ${got('castle', 'every')}, v imperiálním aspoň jeden ${got('imperial', 'some')}`)
}

function main(): void {
  const args = process.argv.slice(2)
  if (args[0] !== 'souhrn') console.log(`volby: příroda ${nature ?? 'off'}, legendy ${legends ? 'ano' : 'ne'}, ráz ${mood ?? 'both'}, stejný národ ${mirror ? 'ano' : 'ne'}, semínka +${SHIFT}, mapy ${process.env.MAPA ?? 'všechny'}`)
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
  let think = 0
  let worst = 0
  for (let i = k - 1; i < Number(count); i += of) {
    // každý zápas začíná jiný hráč na prvním místě
    const turn = i % who.length
    const order = who.map((_, p) => (p + turn) % who.length)
    const settings = setup(i, order.map((p) => who[p]), order.map((p) => NAMES[(i + Math.floor(i / NAMES.length) + (mirror ? 0 : p * 3)) % NAMES.length]))
    if (teams) settings.teams = order.map((p) => teams[p])
    const r = play(settings)
    for (const w of r.winners) wins[order[w]]++
    think += r.think
    worst = Math.max(worst, r.worst)
    const name = r.stuck ? 'ZASEKNUTÝ' : r.winners.map((w) => who[order[w]]).join('+') || 'nerozhodně'
    const { think: _, worst: __, ...result } = r
    if (process.env.OUT) appendFileSync(process.env.OUT, JSON.stringify({ i, seed: settings.seed, map: settings.mapType, size: settings.size, who: order.map((p) => (who.indexOf(who[p]) === who.lastIndexOf(who[p]) ? who[p] : `${who[p]} ${p + 1}`)), civs: settings.players.map((p) => p.civ), ...result }) + '\n')
    console.log(`${i} ${settings.mapType} ${settings.size} strana ${turn} → ${name} za ${(r.seconds / 60).toFixed(1)} min, ${r.think.toFixed(3)} ms/krok, věky ${r.ages.map((a) => Object.entries(a).slice(1).map(([, t]) => min(t)).join(' ') || '-').join(' | ')}${wildLine(r.nature)}`)
  }
  console.log(`\nzápasů ${done.length}: ${who.map((w, p) => `${w} ${wins[p]}`).join(', ')}`)
  lengths(done)
  wildlife(done)
  console.log(`přemýšlení ${(think / done.length).toFixed(3)} ms na krok v průměru, nejdražší krok ${worst.toFixed(1)} ms`)
  console.log(`vycvičeno: ${mix(done.flatMap((r) => r.armies), 40)}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main() // i přes odkaz
