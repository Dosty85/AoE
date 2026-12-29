import { SIM_HZ } from '@shared/constants'
import type { SeenEvent } from '@shared/sim/nature'

// Jak se třese zem pod obrem. Čisté funkce bez PixiJS, obrazem hýbe game/giant.ts.

/** Kdy během varování zem zaduní, v sekundách. Ve stejnou chvíli zní i zvuk, viz audio/events.ts. */
export const ROLL = { first: 4, every: 5 }
const FADES = 1.6 // s, než jedno zadunění odezní
const AFAR = 0.45 // kdo neví, odkud jde, cítí ho slaběji
const SETTLES = 0.45 // s, než odezní krok
const FELT = 16 // dlaždic, dál už krok cítit není

const fade = (since: number, time: number): number => (since < 0 ? 0 : Math.max(0, 1 - since / time) ** 2)

/** Otřes před příchodem obra, 0–1. */
export function omenShake(events: readonly SeenEvent[], tick: number): number {
  const ev = events.find((e) => e.kind === 'giant')
  if (!ev || tick >= ev.on) return 0
  const since = (tick - ev.start) / SIM_HZ - ROLL.first
  return since < 0 ? 0 : fade(since % ROLL.every, FADES) * (ev.at ? 1 : AFAR)
}

/** Otřes `since` sekund po kroku nebo ráně, `far` dlaždic od středu obrazu. */
export const thud = (since: number, far: number): number => fade(since, SETTLES) * Math.max(0, 1 - far / FELT)

/** Bod na zemi `by` px před postavou natočenou do `face` (0 = dolů po obrazovce, dál po směru hodin). */
export function ahead(face: number, by: number): { x: number; y: number } {
  const a = (face * Math.PI) / 4
  return { x: -Math.sin(a) * by, y: (Math.cos(a) * by) / 2 }
}
