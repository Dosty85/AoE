import { SIM_HZ } from '@shared/constants'
import type { SeenEvent } from '@shared/sim/nature'
import type { Vec } from '@shared/sim/state'
import { GameMap, tileAt } from '@shared/types'

// Kdy a kde se kreslí meteorit, vrak a žoldákův oheň. Čisté funkce bez PixiJS, kreslí je game/gifts.ts.

type Times = Pick<SeenEvent, 'start' | 'on' | 'until'>

export const FALL = 1.6 // s, tak dlouho je meteorit vidět na obloze
const FROM = { x: -560, y: -1150 } // px, odkud na místo letí
const DUST = 2.4 * SIM_HZ // jak dlouho se po dopadu práší
const BREAKS = 8 * SIM_HZ // za jak dlouho se vrak rozpadne

/** Jaký díl varování zbývá do dopadu, 0 = už dopadl. */
export const meteorWarn = ({ start, on }: Times, tick: number): number => Math.max(0, Math.min(1, (on - tick) / (on - start)))

/** Kde je meteorit na obloze, v px od místa dopadu. Null = ještě, nebo už není vidět. */
export function meteorFall({ on }: Times, tick: number): Vec | null {
  const left = (on - tick) / (FALL * SIM_HZ)
  return left > 0 && left <= 1 ? { x: FROM.x * left, y: FROM.y * left } : null
}

/** Jak dlouho je po dopadu, 0–1. Null = ještě nedopadl, nebo už je po všem. */
export function impactOf({ on }: Times, tick: number): number | null {
  const age = (tick - on) / DUST
  return age >= 0 && age < 1 ? age : null
}

/** Jak celý vrak ještě je. Moře ho ke konci události rozebere, zlato na břehu zůstane. */
export const wreckShade = ({ until }: Times, tick: number): number => Math.max(0, Math.min(1, (until - tick) / BREAKS))

const LOOK = 2 // dlaždic kolem místa

/** Kterým směrem je od břehu voda, délka 1. Bez vody nula. */
export function seaward(map: GameMap, at: Vec): Vec {
  let [x, y] = [0, 0]
  for (let dy = -LOOK; dy <= LOOK; dy++) {
    for (let dx = -LOOK; dx <= LOOK; dx++) {
      if (tileAt(map, at.x + dx, at.y + dy)?.terrain !== 'water') continue
      x += dx
      y += dy
    }
  }
  const far = Math.hypot(x, y)
  return far ? { x: x / far, y: y / far } : { x: 0, y: 0 }
}

const AFLOAT = 0.75 // o kolik dlaždic leží trup od břehu ve vodě
const CLEAR = 1 // o kolik dál, když je voda blíž k hráči a trup by zakryl zlato

/** Kde leží trup vraku, když ho moře vyplavilo u břehu `at`. */
export function hullAt(map: GameMap, at: Vec): Vec {
  const to = seaward(map, at)
  const out = AFLOAT + CLEAR * Math.max(0, (to.x + to.y) * Math.SQRT1_2)
  return { x: at.x + to.x * out, y: at.y + to.y * out }
}

/** Kde hoří oheň žoldáka, který čeká na `at`: na obrazovce po jeho pravé ruce, ať jeden druhého nezakrývá. */
export const campAt = (at: Vec): Vec => ({ x: at.x + 0.75, y: at.y - 0.45 })
