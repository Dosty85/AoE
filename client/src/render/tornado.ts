import { SIM_HZ } from '@shared/constants'
import { TORNADO } from '@shared/data/nature'
import type { SeenEvent } from '@shared/sim/nature'
import { closest, funnelAt } from '@shared/sim/nature/tornado'
import type { Vec } from '@shared/sim/state'

// Tornádo z událostí přírody. Čisté funkce bez PixiJS, kreslí je game/tornado.ts.

export type Twister = SeenEvent & Required<Pick<SeenEvent, 'at' | 'path'>>

/** Tornádo, u kterého hráč zná dráhu. */
export const isTwister = (e: SeenEvent): e is Twister => e.kind === 'tornado' && !!e.at && !!e.path

const FORMS = 3 * SIM_HZ // tak dlouho před začátkem se spouští z mraků
const FADES = 2.5 * SIM_HZ // a tak dlouho se na konci trhá

/** Jak je trychtýř právě celý, 0–1. */
export const formed = ({ on, until }: SeenEvent, tick: number): number => Math.max(0, Math.min(1, (tick - on) / FORMS + 1, (until - tick) / FADES))

const HEARD = { full: 2, none: 18 } // na kolik dlaždic je vichr naplno a kde už není slyšet

/** Jak silně je u kamery slyšet vichr tornáda, 0–1. */
export function galeAt(events: readonly SeenEvent[], tick: number, eye: Vec): number {
  let most = 0
  for (const e of events) {
    if (!isTwister(e)) continue
    const at = funnelAt(e, tick)
    const near = (HEARD.none - Math.hypot(at.x - eye.x, at.y - eye.y)) / (HEARD.none - HEARD.full)
    most = Math.max(most, formed(e, tick) * Math.max(0, Math.min(1, near)))
  }
  return most
}

/** Kolik dlaždic už ušlo, i když mezitím skončilo. */
const gone = ({ on, until }: SeenEvent, tick: number): number => (Math.max(0, Math.min(tick, until) - on) / SIM_HZ) * TORNADO.speed

export const TRAIL = 12 // s, za jak dlouho stopa zmizí

/** Rozrytá zem po dlaždicích od nejstarší, `left` 1 = čerstvá, 0 = pryč. */
export function scars(e: Twister, tick: number): { i: number; at: Vec; left: number }[] {
  const out: { i: number; at: Vec; left: number }[] = []
  const far = gone(e, tick)
  const second = SIM_HZ / TORNADO.speed // kroků na dlaždici
  for (let i = Math.max(0, Math.ceil(((tick - e.on) / SIM_HZ - TRAIL) * TORNADO.speed)); i <= far && tick > e.on; i++) {
    const left = 1 - (tick - e.on - i * second) / (TRAIL * SIM_HZ)
    if (left > 0) out.push({ i, at: funnelAt(e, e.on + i * second), left })
  }
  return out
}

/** Kus pruhu na zemi, kudy tornádo půjde: rohy v dlaždicích, střed a kolik dlaždic od začátku je. */
export interface Strip {
  far: number
  left: [Vec, Vec]
  right: [Vec, Vec]
  mid: Vec
  way: Vec // jednotkový směr
}

const PIECE = 2 // dlaždic

/** Pruh po kouskách, ať jde schovat to, co už tornádo prošlo. Sousední kousky mají společný okraj. */
export function strips({ path }: Pick<Twister, 'path'>, half = TORNADO.reach): Strip[] {
  const long = closest(path, path[path.length - 1]).far
  const at = (far: number): Vec => funnelAt({ path, on: 0 }, (far / TORNADO.speed) * SIM_HZ)
  const n = Math.max(1, Math.round(long / PIECE))
  const spots = Array.from({ length: n + 1 }, (_, i) => at((long * i) / n))
  const ways = spots.map((_, i) => {
    const [a, b] = [spots[Math.max(0, i - 1)], spots[Math.min(n, i + 1)]]
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1
    return { x: (b.x - a.x) / d, y: (b.y - a.y) / d }
  })
  const side = (i: number, s: number): Vec => ({ x: spots[i].x - ways[i].y * half * s, y: spots[i].y + ways[i].x * half * s })
  return ways.slice(1).map((way, i) => ({
    far: (long * (i + 1)) / n,
    left: [side(i, 1), side(i + 1, 1)],
    right: [side(i, -1), side(i + 1, -1)],
    mid: { x: (spots[i].x + spots[i + 1].x) / 2, y: (spots[i].y + spots[i + 1].y) / 2 },
    way,
  }))
}
