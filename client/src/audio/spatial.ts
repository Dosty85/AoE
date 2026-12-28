import { GameMap, tileAt } from '@shared/types'

/** Výřez světa, který hráč vidí: střed a poloviční rozměry ve world px. */
export interface Ear {
  x: number
  y: number
  halfW: number
  halfH: number
  zoom: number
}

/** Jak zvuk z místa doléhá k hráči. */
export interface Place {
  gain: number
  pan: number
  dull: number // 0–1, kolik výšek se cestou ztratí
}

const FADE = 0.6 // o kolik obrazovek za okrajem zvuk úplně zmizí

/** Hlasitost, strana a zastření zvuku v bodě (world px). Co je za okrajem, ztrácí výšky. */
export function hear(ear: Ear, x: number, y: number): Place {
  const dx = (x - ear.x) / ear.halfW
  const d = Math.max(Math.abs(dx), Math.abs(y - ear.y) / ear.halfH)
  const near = d <= 1 ? 1 - 0.35 * d * d : 0.65 * Math.max(0, 1 - (d - 1) / FADE) ** 2
  const height = Math.max(0.6, Math.min(1.15, ear.zoom ** 0.4))
  return { gain: near * height, pan: Math.max(-0.8, Math.min(0.8, dx * 0.7)), dull: Math.max(0, Math.min(1, (d - 1) / FADE)) }
}

/** Kolik vody je kolem dlaždice: 0 = žádná, 1 = aspoň čtvrtina okolí. */
export function waterNear(map: GameMap, gx: number, gy: number): number {
  let [water, all] = [0, 0]
  for (let dy = -8; dy <= 8; dy += 2) {
    for (let dx = -8; dx <= 8; dx += 2) {
      all++
      if (tileAt(map, Math.round(gx) + dx, Math.round(gy) + dy)?.terrain === 'water') water++
    }
  }
  return Math.min(1, (4 * water) / all)
}
