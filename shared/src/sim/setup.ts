import { AGES, Age } from '../data/ages'
import { TECHS, TECH_IDS } from '../data/techs'
import { arenaGate, arenaRing, arenaWall } from '../data/maps'
import { CivId, Era, MatchSettings, STOCKS } from '../match'
import { GameMap, tileAt } from '../types'
import { populate } from './herds'
import { generateMap, rotate } from './mapgen'
import { Axis, EntityKind, GameState, Vec, addPlayer, createState, footprintTiles, spawn } from './state'
import { placeRelics, waysFrom } from './relicSpots'
import { rememberRelics } from './relics'
import { joinTeams } from './diplomacy'
import { gainTech } from './research'
import { startFog } from './sight'
import { placeHorse } from './legends/horse'
import { placeLair } from './legends/lair'
import { placeSites } from './legends/sites'
import { startNature } from './nature'
import { economyOf, hasTech, hasUnit } from './stats'

/** Krajina bez budov. Ty klient dostane od serveru. */
export function matchMap(s: MatchSettings): GameMap {
  const map = generateMap(s.seed, s.size, s.mapType, s.players.length)
  map.starts = seatTeams(map, s.teams ?? [])
  return map
}

/** Spojenci dostanou sousední základny po obvodu mapy. Bez týmů zůstane pořadí generátoru. */
function seatTeams({ starts, size }: GameMap, teams: readonly (number | null)[]): GameMap['starts'] {
  const group = starts.map((_, i) => (teams[i] == null ? i : teams.indexOf(teams[i])))
  if (group.every((g, i) => g === i)) return starts
  // místo na obvodu po směru hodin, 0 až 4 od levé strany: jen dělení, ať to všude vyjde stejně
  const c = (size - 1) / 2
  const along = ({ x, y }: { x: number; y: number }): number => {
    const t = (x - c) / (Math.abs(x - c) + Math.abs(y - c))
    return y < c ? 1 + t : 3 - t
  }
  const around = [...starts].sort((a, b) => along(a) - along(b))
  const order = starts.map((_, i) => i).sort((a, b) => group[a] - group[b] || a - b)
  const seats = [...starts]
  order.forEach((player, i) => (seats[player] = around[i]))
  return seats
}

/** Založí zápas. Jediné místo, kde vzniká stav hry, ať server i klient mají totéž. `secret` = tajné číslo pro přírodu, klient ho znát nesmí. */
export function createMatch(s: MatchSettings, secret = 0): GameState {
  const state = createState(matchMap(s), s.seed)
  state.wonders = !!s.wonders
  state.maxPop = s.pop ?? 200
  initMatch(
    state,
    s.players.map((p) => p.civ),
    s,
  )
  if (s.mapType === 'arena') wallIn(state)
  if (s.era) startIn(state, s.era)
  populate(state, s.seed, s.mapType)
  const ways = waysFrom(state.map)
  placeRelics(state, s.seed, s.mapType, ways)
  state.teams = [...(s.teams ?? [])]
  state.diplomacy = s.diplomacy ?? 'locked'
  state.victory = s.victory ?? 'shared'
  joinTeams(state)
  startFog(state, s.fog ?? 'hidden')
  rememberRelics(state)
  startNature(state, s, secret)
  placeSites(state, ways)
  placeHorse(state)
  placeLair(state)
  return state
}

/** Brány směrem do středu mapy a do boku. Bok bývá jen jeden, druhý zakrývá les. */
function gatesAt(wall: number): [number, number, Axis][] {
  return [[arenaGate(wall), arenaGate(wall), 'x'], [wall, 0, 'y'], [0, wall, 'x']]
}

/** Aréna: mezery v lesním prstenci kolem základny zavře hradba s branami. */
function wallIn(state: GameState): void {
  const { map } = state
  const { wall } = arenaRing(map)
  map.starts.forEach((s, owner) => {
    const at = (spot: [number, number]): Vec => {
      const [dx, dy] = rotate(spot, s.turn)
      return { x: s.x + dx, y: s.y + dy }
    }
    const free = ({ x, y }: Vec): boolean => tileAt(map, x, y)?.blocked === false
    const gates = gatesAt(wall).map(([gx, gy, along]) => ({ ...at([gx, gy]), axis: ((along === 'x') === (s.turn % 2 === 0) ? 'x' : 'y') as Axis }))
    const open = gates.filter((g) => footprintTiles({ ...g, radius: 2 }).every(free))
    for (const { x, y, axis } of open.slice(0, 2)) spawn(state, owner, 'gate', x, y, 0, axis)
    for (let dy = -wall; dy <= wall; dy++) {
      for (let dx = -wall; dx <= wall; dx++) {
        const tile = at([dx, dy])
        if (arenaWall(wall, dx, dy) && free(tile)) spawn(state, owner, 'stoneWall', tile.x, tile.y)
      }
    }
  })
}

/** Výchozí základna: co kde stojí vůči Town Center. Pootočí se podle rohu mapy. */
const CAMP: readonly [EntityKind, number, number][] = [
  ['townCenter', 0, 0],
  ['house', 3, -2],
  ['barracks', -1, 5],
  ['villager', 2, 0],
  ['villager', 2, 1],
  ['villager', 1, 2],
]

/** Vesničané navíc, když je národ dostane. */
const EXTRA: typeof CAMP = [['villager', 2, -1]]

/** Bez čeho se začíná v temném věku. Ve všech ostatních volbách dům a kasárna stojí. */
const BUILT: ReadonlySet<EntityKind> = new Set(['house', 'barracks'])

/** Rozmístí základny všech hráčů, pro které je mapa udělaná. */
export function initMatch(state: GameState, civs: CivId[] = [], { stock = 'standard', era, allTechs }: Pick<MatchSettings, 'stock' | 'era' | 'allTechs'> = {}): void {
  state.map.starts.forEach(({ x, y, turn }, owner) => {
    const p = addPlayer(state, civs[owner], STOCKS[stock].goods, allTechs)
    const scout: (typeof CAMP)[number] = [hasUnit(p, 'scoutCavalry') ? 'scoutCavalry' : 'eagleScout', 2, 2]
    for (const [kind, ox, oy] of [...CAMP, ...EXTRA.slice(0, economyOf(p).villagers), scout]) {
      if (era === 'dark' && BUILT.has(kind)) continue
      const [dx, dy] = rotate([ox, oy], turn)
      spawn(state, owner, kind, x + dx, y + dy)
    }
  })
}

const ERA_AGE: Record<Era, Age> = { standard: 'dark', dark: 'dark', feudal: 'feudal', castle: 'castle', imperial: 'imperial', postImperial: 'imperial' }

/** Posune všechny do doby, ve které se začíná. Post-Imperial k tomu přidá všechno, co národ umí vyzkoumat. */
function startIn(state: GameState, era: Era): void {
  const passed = AGES.slice(0, AGES.indexOf(ERA_AGE[era]) + 1)
  for (const p of state.players) {
    for (const t of TECH_IDS) if (TECHS[t].advances && passed.includes(TECHS[t].advances)) gainTech(state, p, t)
    if (era === 'postImperial') for (const t of TECH_IDS) if (hasTech(p, t)) gainTech(state, p, t)
  }
}
