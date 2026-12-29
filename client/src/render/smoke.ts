import type { Entity } from '@shared/sim/state'

// Oheň a kouř na budovách. Čistá funkce času, nic si nepamatuje, a bez PixiJS.

export interface Puff {
  sprite: string
  x: number // px vůči místu, odkud se kouří
  y: number
  scale: number
  alpha: number
  tint: number
}

/** Kolik z `places` ohňů už hoří: od tří čtvrtin zdraví dolů, pod čtvrtinou všechny. Zapálená (`lit`) hoří vždycky. */
export function burning(hp: number, maxHp: number, places: number, lit = false): number {
  const lost = 1 - hp / maxHp
  if (lost <= 0.25 || hp <= 0) return lit ? Math.min(places, 1) : 0
  return Math.min(places, Math.max(1, Math.ceil(((lost - 0.25) / 0.5) * places)))
}

type Spot = readonly [number, number]
const FOOT: readonly Spot[] = [[0, 0]]
const NONE: readonly Spot[] = [] // ptá se každá budova v každém snímku

/** Kde na budově hoří. Hradba a staveniště místa pro oheň nemají, od blesku (`lit`) chytnou u paty. */
export function firesOn(spots: readonly Spot[], { hp, maxHp, buildLeft }: Pick<Entity, 'hp' | 'maxHp' | 'buildLeft'>, lit: boolean): readonly Spot[] {
  if (buildLeft > 0 || !spots.length) return lit && hp > 0 ? FOOT : NONE
  const n = burning(hp, maxHp, spots.length, lit)
  return n ? spots.slice(0, n) : NONE
}

const FLAMES = 8
const PUFFS = 6

/** Plamen, který se s horším stavem zvětšuje. */
export const flame = (time: number, seed: number, size: number): Puff => ({
  sprite: `flame_${Math.floor(time * 11 + seed * 3) % FLAMES}`,
  x: 0,
  y: 3,
  scale: size,
  alpha: 1,
  tint: 0xffffff,
})

/** Obláčky stoupají, rozplývají se a vítr je nese doprava. Z ohně je kouř tmavý a hustší. */
export function puffs(time: number, seed: number, fire: boolean): Puff[] {
  const life = fire ? 2.6 : 4.2
  return Array.from({ length: PUFFS }, (_, i) => {
    const age = (time / life + i / PUFFS + seed * 0.37) % 1
    return {
      sprite: `smoke_${(i + seed) % 4}`,
      x: age * age * 26 + Math.sin(age * 5 + seed) * 3,
      y: -age * (fire ? 95 : 60) - (fire ? 14 : 2),
      scale: (fire ? 0.6 : 0.35) + age * (fire ? 1.3 : 0.85),
      alpha: Math.min(1, age * 7) * (1 - age * age) * (fire ? 0.95 : 0.8),
      tint: fire ? 0x5a544e : 0xe4e2de,
    }
  })
}
