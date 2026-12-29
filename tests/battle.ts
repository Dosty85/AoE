import { reached } from '@shared/data/ages'
import { TECHS, TECH_IDS, TechId } from '@shared/data/techs'
import type { UnitKind } from '@shared/data/units'
import type { Age } from '@shared/data/ages'
import { GameState, spawn } from '@shared/sim/state'
import { hasTech, unitDef } from '@shared/sim/stats'
import { applyCommand } from '@shared/sim/step'
import { emptyGame, run } from './helpers'

// Bitva dvou stejně drahých oddílů bez zásahu hráče. Používají ji testy i tools/boj.ts.

/** Oddíl jednoho druhu, nebo přední řada a za ní druhá: 'pikeman+crossbowman'. Cena se dělí napůl. */
export type Troop = UnitKind | `${UnitKind}+${UnitKind}`

export interface Battle {
  budget: number // surovin na každé straně
  age: Age
  seed: number
  smith?: boolean // obě strany mají všechno z kovárny, co jejich věk nabízí
  gap?: number // dlaždic mezi předními řadami, jinak 8 až 14 podle semínka
  hold?: boolean // první oddíl stojí a čeká, útočí jen druhý
  civs?: readonly [string, string]
}

export interface Result {
  a: number // jaký díl zdraví prvnímu oddílu zbyl
  b: number
  seconds: number
}

const LIMIT = 120 // s, delší bitva je nerozhodná

const sumCost = (c: object): number => Object.values(c).reduce((n: number, v) => n + (v as number), 0)

/** Obě strany pokaždé stejně, podle semínka se střídá strana, odstup, šířka řady i to, jak moc se oddíly minou. */
export function battle(a: Troop, b: Troop, { budget, age, seed, smith = false, gap, hold = false, civs = ['', ''] }: Battle): Result {
  const s: GameState = emptyGame(48)
  s.rng = seed * 7919
  const flip = seed % 2
  const away = gap ?? 8 + (seed * 5) % 7
  const wide = 6 + ((seed * 3) % 5)
  const aside = ((seed * 11) % 7) - 3
  const troops = flip ? [b, a] : [a, b]
  const men = troops.map((troop, p) => {
    const player = s.players[p]
    player.civ = civs[flip ? 1 - p : p]
    player.age = age
    if (smith) player.techs = TECH_IDS.filter((t) => TECHS[t].building === 'blacksmith' && reached(age, TECHS[t].age) && hasTech(player, t)) as TechId[]
    spawn(s, p, 'townCenter', p ? 45 : 2, 2)
    const kinds = troop.split('+') as UnitKind[]
    let row = 0
    return kinds.flatMap((k) => {
      const n = Math.round(budget / kinds.length / sumCost(unitDef(player, k).cost))
      const out = Array.from({ length: n }, (_, i) => {
        const back = (row + Math.floor(i / wide)) * 0.7 + ((seed * 7 + i * 13) % 10) / 50
        const y = 26 + (p ? aside : 0) + ((i % wide) - (Math.min(wide, n) - 1) / 2) * 0.7
        return spawn(s, p, k, p ? 24 + away / 2 + back : 24 - away / 2 - back, y)
      })
      row += Math.ceil(n / wide)
      return out
    })
  })
  men.forEach((side, p) => {
    if (hold && p === flip) return
    applyCommand(s, { type: 'attackMove', ids: side.map((e) => e.id), tx: p ? 14 : 34, ty: 26 })
  })
  const left = (p: number): number => men[p].reduce((n, e) => n + Math.max(0, e.hp) / e.maxHp, 0) / men[p].length
  let seconds = 0
  while (seconds < LIMIT && left(0) > 0 && left(1) > 0) {
    run(s, 0.5)
    seconds += 0.5
  }
  return { a: left(flip), b: left(1 - flip), seconds }
}

export interface Series {
  wins: number // díl vyhraných bitev. Když čas vyprší, vyhrává ten, komu zbylo aspoň dvakrát tolik, jinak je to půl
  left: number // jaký díl zdraví prvnímu v průměru zbyl
  theirs: number
  seconds: number
}

export function series(a: Troop, b: Troop, set: Omit<Battle, 'seed'>, count: number, from = 1): Series {
  const all = Array.from({ length: count }, (_, i) => battle(a, b, { ...set, seed: from + i }))
  const mean = (f: (r: Result) => number): number => all.reduce((n, r) => n + f(r), 0) / count
  return { wins: mean((r) => (r.a > r.b * 2 ? 1 : r.b > r.a * 2 ? 0 : 0.5)), left: mean((r) => r.a), theirs: mean((r) => r.b), seconds: mean((r) => r.seconds) }
}
