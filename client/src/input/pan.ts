import { PanKey, panDirection } from '../render/camera'
import { Settings } from '../settings'

const NONE: ReadonlySet<PanKey> = new Set()

/** Kam a kolikrát rychleji než běžně jede kamera. Klávesy mají přednost před krajem okna. */
export function panVelocity(
  keys: ReadonlySet<PanKey>,
  pointer: { x: number; y: number } | null,
  width: number,
  height: number,
  overUi: boolean,
  s: Pick<Settings, 'cameraSpeed' | 'edgeScroll' | 'edgeSpeed'>,
): { x: number; y: number } {
  const key = panDirection(keys, null, width, height)
  const edge = panDirection(NONE, s.edgeScroll ? pointer : null, width, height, overUi)
  const mix = (k: number, e: number): number => (k ? k * s.cameraSpeed : e * s.edgeSpeed)
  return { x: mix(key.x, edge.x), y: mix(key.y, edge.y) }
}
