import { TILE_H, TILE_W } from '@shared/constants'
import { clampToMap } from '../render/camera'
import { tileToWorld, worldToTile } from '../render/iso'

// Minimapa je zmenšená mapa ve stejné projekci: kosočtverec `width` × `width / 2`.

/** px minimapy na jeden world px */
const ratio = (size: number, width: number): number => width / (size * TILE_W)

function worldToMini(wx: number, wy: number, size: number, width: number): { x: number; y: number } {
  const k = ratio(size, width)
  return { x: wx * k + width / 2, y: (wy + TILE_H / 2) * k }
}

export function tileToMini(gx: number, gy: number, size: number, width: number): { x: number; y: number } {
  const w = tileToWorld(gx, gy)
  return worldToMini(w.x, w.y, size, width)
}

/** Kruh o poloměru v dlaždicích je v projekci elipsa. I malé místo zůstane vidět. */
export function areaOnMini(at: { x: number; y: number }, radius: number, size: number, width: number): { x: number; y: number; rx: number; ry: number } {
  const rx = Math.max(width / 36, (radius * width) / (size * Math.SQRT2))
  return { ...tileToMini(at.x, at.y, size, width), rx, ry: rx / 2 }
}

/** Dlaždice pod bodem minimapy. Mimo kosočtverec vrátí nejbližší kraj mapy. */
export function miniToTile(x: number, y: number, size: number, width: number): { gx: number; gy: number } {
  const k = ratio(size, width)
  const w = clampToMap((x - width / 2) / k, y / k - TILE_H / 2, size)
  const t = worldToTile(w.x, w.y)
  const clamp = (v: number): number => Math.max(0, Math.min(size - 1, v))
  return { gx: clamp(t.gx), gy: clamp(t.gy) }
}

/** Obrys toho, co je právě na obrazovce, oříznutý na minimapu. */
export function viewOnMini(
  world: { x: number; y: number; scale: number },
  screen: { width: number; height: number },
  size: number,
  width: number,
): { x: number; y: number; w: number; h: number } {
  const p = worldToMini(-world.x / world.scale, -world.y / world.scale, size, width)
  const k = ratio(size, width) / world.scale
  const clamp = (v: number, max: number): number => Math.max(0, Math.min(max, v))
  const [x0, y0] = [clamp(p.x, width), clamp(p.y, width / 2)]
  const [x1, y1] = [clamp(p.x + screen.width * k, width), clamp(p.y + screen.height * k, width / 2)]
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}
