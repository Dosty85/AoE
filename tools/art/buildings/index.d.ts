// Typy jen pro testy, zbytek tools/art je čistý JavaScript.

type Point = { x: number; y: number; z: number }
/** Model z three.js, jen to, co čtou testy. */
export interface Group {
  children: { count: number; instanceColor: { array: Float32Array } }[]
}

export interface Building {
  radius: number | [number, number]
  frames?: Record<string, object>
  shared?: boolean
  civs?: string[]
  overlay?: boolean
  fires: [number, number][]
  smoke: [number, number][]
  build(team: number, civ: string, opts?: object): Group
}
export type Dir = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'

export const BUILDINGS: Record<string, Building>
export const STYLES: Record<string, object>
export const DIRS: Record<Dir, [number, number]>
export function wallPieces(joins: (dx: number, dy: number) => boolean): (Dir | 'post')[]
export function framesOf(id: string): [string, object][]
export function buildingsOf(civ?: string): string[]
export function frameName(name: string, civ?: string): string
export function bounds(group: Group): { min: Point; max: Point }
export function spots(group: Group, places: [number, number][], opts?: object): [number, number][]
