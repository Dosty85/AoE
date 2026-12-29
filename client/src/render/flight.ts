import { Shot } from '@shared/sim/state'
import { tileToWorld } from './iso'

const CHEST = 30 // px nad zemí, kam šíp míří
const ARC = 0.16 // výška oblouku vůči délce letu

export interface Flying {
  x: number
  y: number
  angle: number
}

/** Kde je šíp v čase `tick` (i mezi kroky simulace). `height` = z jaké výšky vyletěl. Null = neletí. */
export function arrowAt(shot: Shot, tick: number, height: number): Flying | null {
  const t = (tick - shot.start) / (shot.land - shot.start)
  if (t < 0 || t > 1) return null
  const [a, b] = [tileToWorld(shot.from.x, shot.from.y), tileToWorld(shot.to.x, shot.to.y)]
  const [dx, dy] = [b.x - a.x, b.y - a.y - Math.min(CHEST, height) + height]
  const arc = Math.hypot(dx, dy) * ARC
  return {
    x: a.x + dx * t,
    y: a.y - height + dy * t - arc * 4 * t * (1 - t),
    angle: Math.atan2(dy - arc * 4 * (1 - 2 * t), dx),
  }
}
