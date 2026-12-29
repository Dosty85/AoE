// Rozmístění legendárních míst na všech mapách: ověří pravidla a vypíše, kolik se jich vešlo a jak spravedlivě.
//   npx tsx tools/mista.ts [semínek]   výchozí 5, pro dva až osm hráčů, trvá pár minut
import { pathToFileURL } from 'node:url'
import { DRAWN, SITE } from '../shared/src/data/nature'
import { defaultSettings, MAPS, MAP_SIZES, MapSize, MapType, minSize, Mood } from '../shared/src/match'
import { placeSites, Site } from '../shared/src/sim/legends/sites'
import { MIDDLE_ISLE } from '../shared/src/sim/mapgen'
import { startNature } from '../shared/src/sim/nature'
import { waysFrom } from '../shared/src/sim/relicSpots'
import { createMatch } from '../shared/src/sim/setup'
import { footprintDist, GameState } from '../shared/src/sim/state'

export const TYPES = Object.keys(MAPS) as MapType[]
export const SIZES = Object.keys(MAP_SIZES).map(Number) as MapSize[]
const [someone] = defaultSettings().players

export const settingsFor = (mapType: MapType, size: MapSize, players: number, seed: number) =>
  defaultSettings({ mapType, size, seed, players: Array.from({ length: players }, () => someone) })

/** Hotová mapa, na které jde místa rozložit znovu a znovu. Vzdálenosti se počítají jen jednou. */
export interface Field {
  name: string
  type: MapType
  state: GameState
  ways: Float64Array[]
}

export function fieldOf(type: MapType, size: MapSize, players: number, seed: number): Field {
  const state = createMatch(settingsFor(type, size, players, seed))
  return { name: `${type} ${size} pro ${players}, semínko ${seed}`, type, state, ways: waysFrom(state.map) }
}

export function lay({ state, type, ways }: Field, mood: Mood, secret: number): Site[] {
  const { size, starts } = state.map
  startNature(state, { ...settingsFor(type, size as MapSize, starts.length, 1), legends: true, mood }, secret)
  placeSites(state, ways)
  return state.nature!.sites
}

/** Musí na mapě být, i když to nejde spravedlivě. */
export const isMust = (kind: Site['kind'], type: MapType, mood: Mood): boolean => type === 'islands' || (mood === 'harsh' && kind === 'altar')

/** Kolikrát dál to má nejvzdálenější hráč než nejbližší: vzdušnou čarou, nebo pěšky. Infinity = někdo tam nedojde. */
const airAt = ({ state: { map } }: Field, x: number, y: number): number => {
  const far = map.starts.map((s) => Math.sqrt((s.x - x) ** 2 + (s.y - y) ** 2))
  return Math.max(...far) / Math.min(...far)
}
/** Kolik hráčů tam na začátku dojde pěšky. */
export const reachAt = ({ state, ways }: Field, x: number, y: number): number => ways.filter((cost) => cost[y * state.map.size + x] < Infinity).length
export function ratioAt(field: Field, x: number, y: number): number {
  if (field.type === 'islands') return airAt(field, x, y)
  const far = field.ways.map((cost) => cost[y * field.state.map.size + x])
  return Math.max(...far) < Infinity ? Math.max(...far) / Math.min(...far) : Infinity
}

/** Smí místo na dlaždici, když už leží `others`? Spravedlnost se neřeší. `tight` = stačí volná zem bez relikvie. */
function open({ state, type }: Field, radius: number, x: number, y: number, others: readonly Site[], tight = false): boolean {
  const { size, tiles, starts } = state.map
  const mid = (size - 1) / 2
  if (x < 2 || y < 2 || x >= size - 2 || y >= size - 2) return false
  if (type === 'islands' && (x - mid) ** 2 + (y - mid) ** 2 > MIDDLE_ISLE) return false
  if (starts.some((s) => Math.hypot(s.x - x, s.y - y) < 14) || others.some((o) => Math.hypot(o.x - x, o.y - y) < SITE.apart)) return false
  for (let b = -radius; b <= radius; b++) {
    for (let a = -radius; a <= radius; a++) {
      if (a * a + b * b > radius * radius) continue
      const t = tiles[(y + b) * size + x + a]
      if (!t || t.blocked || t.resource || t.terrain === 'shallow') return false
    }
  }
  if (tight) return !state.relics.some((r) => Math.hypot(r.x - x, r.y - y) <= radius)
  return !state.relics.some((r) => Math.hypot(r.x - x, r.y - y) < radius + 1.5) && !state.entities.some((e) => footprintDist(e, x, y) < radius + 1.5)
}

/** Který stupeň spravedlnosti místo má: pořadí ve STEPS, poslední = jen protože tu být musí. */
export const STEPS = [1.25, 1.5, 2.2, Infinity]
const LAST = STEPS.length - 1
export const stepOf = (ratio: number): number => STEPS.findIndex((most) => ratio <= most)

/** Co je na rozložení špatně. Prázdné = nic. */
export function faults(field: Field, sites: readonly Site[], mood: Mood): string[] {
  const { size } = field.state.map
  const out: string[] = []
  sites.forEach((site, i) => {
    const { kind, x, y, radius } = site
    const say = (why: string): number => out.push(`${field.name}, ${mood}, ${kind}: ${why}`)
    const before = sites.slice(0, i)
    const must = isMust(kind, field.type, mood)
    const roomy = open(field, radius, x, y, before)
    if (!roomy && !(must && open(field, radius, x, y, before, true))) say('leží, kde nesmí')
    const ratio = ratioAt(field, x, y)
    const step = stepOf(ratio)
    if (step === LAST && !must) say(`moc nespravedlivé, ${ratio.toFixed(2)}`)
    if (roomy && !step) return
    // nešlo by to líp? natěsno se smí, jen když se jinak nevejde
    const [fairest, tightest] = [false, true].map((tight) => {
      let best = Infinity
      for (let b = 2; b < size - 2; b++) {
        for (let a = 2; a < size - 2; a++) {
          const r = ratioAt(field, a, b)
          if (r < best && open(field, radius, a, b, before, tight)) best = r
        }
      }
      return best
    })
    const better = roomy && step < LAST ? stepOf(fairest) < step : stepOf(fairest) < LAST || tightest < ratio
    if (ratio === Infinity) {
      // pěšky se tam nedostanou všichni: napřed co nejvíc hráčů, pak vzdušná čára
      const [come, air] = [reachAt(field, x, y), airAt(field, x, y)]
      for (let b = 2; b < size - 2; b++) {
        for (let a = 2; a < size - 2; a++) {
          const more = reachAt(field, a, b) - come
          if (more < 0 || (!more && airAt(field, a, b) >= air - 1e-9) || !open(field, radius, a, b, before, true)) continue
          return say(more ? `dojde jich tam ${come}, jinam by jich došlo ${come + more}` : 'vzdušnou čarou by to šlo spravedlivěji')
        }
      }
    }
    if (better) say(`šlo by spravedlivěji, ${Math.min(fairest, tightest).toFixed(2)} místo ${ratio.toFixed(2)}`)
  })
  const wanted = field.type === 'islands' ? !sites.length : mood === 'harsh' && !sites.some((s) => s.kind === 'altar')
  if (wanted) out.push(`${field.name}, ${mood}: chybí místo, které tu být musí`)
  return out
}

export const wantedOn = (type: MapType, size: MapSize): number => (type === 'islands' ? 1 : DRAWN[size])

function main(seeds: number): void {
  const wrong: string[] = []
  console.log('mapa | hráčů | velikost | položeno/chtěno | do 1,25 | do 1,5 | do 2,2 | víc || obětiště v Drsném: do 1,25 | do 1,5 | do 2,2 | víc | nejhorší')
  for (const type of TYPES) {
    for (let players = 2; players <= 8; players++) {
      for (const size of SIZES) {
        if (size < minSize(type, players)) continue
        const [both, altar] = [[0, 0, 0, 0], [0, 0, 0, 0]]
        let worst = 0
        for (let seed = 1; seed <= seeds; seed++) {
          const field = fieldOf(type, size, players, seed)
          for (const mood of ['both', 'harsh'] as const) {
            const sites = lay(field, mood, seed)
            wrong.push(...faults(field, sites, mood))
            for (const s of sites) {
              const ratio = ratioAt(field, s.x, s.y)
              if (mood === 'both') both[stepOf(ratio)]++
              else if (s.kind === 'altar') altar[stepOf(ratio)]++
              if (mood === 'harsh' && s.kind === 'altar') worst = Math.max(worst, ratio)
            }
          }
        }
        const all = both.reduce((a, b) => a + b)
        console.log([type, players, size, `${all}/${seeds * wantedOn(type, size)}`, ...both].join(' | '), '||', [...altar, worst.toFixed(2)].join(' | '))
      }
    }
  }
  console.log(wrong.length ? wrong.join('\n') : 'pravidla sedí všude')
  if (wrong.length) process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(Number(process.argv[2] ?? 5))
