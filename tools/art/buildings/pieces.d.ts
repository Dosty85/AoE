export type Dir = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'
export const DIRS: Record<Dir, [number, number]>
export function wallPieces(joins: (dx: number, dy: number) => boolean): (Dir | 'post')[]
