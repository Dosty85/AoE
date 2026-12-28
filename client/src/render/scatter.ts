/** Stabilní pseudonáhoda 0–1 pro dlaždici: stejná mapa vypadá vždy stejně. */
export function hash(gx: number, gy: number, salt = 0): number {
  let h = Math.imul(gx + 1, 374761393) ^ Math.imul(gy + 1, 668265263) ^ Math.imul(salt + 1, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const pick = (name: string, n: number, h: number): string => `${name}_${Math.floor(h * n)}`

/** Posun v rámci dlaždice, ať les a keře nestojí v řadách. */
export const jitter = (gx: number, gy: number, by: number): { x: number; y: number } => ({
  x: (hash(gx, gy, 1) - 0.5) * by * 2,
  y: (hash(gx, gy, 2) - 0.5) * by,
})

/** Druh stromu: borovice a listnáče drží pohromadě ve větších skupinách. */
export function treeFor(gx: number, gy: number): string {
  const grove = hash(Math.floor(gx / 6), Math.floor(gy / 6), 3)
  const stray = hash(gx, gy, 4) < 0.15
  return grove < 0.4 !== stray ? pick('pine', 3, hash(gx, gy, 5)) : pick('oak', 4, hash(gx, gy, 5))
}

export const variant = (name: string, n: number, gx: number, gy: number): string => pick(name, n, hash(gx, gy, 6))

/** Tráva, květiny a kamínky na volné dlaždici, nebo nic. */
export function decorFor(gx: number, gy: number): { name: string; x: number; y: number } | null {
  const h = hash(gx, gy, 7)
  const kind = h < 0.2 ? 'tuft' : h < 0.26 ? 'flowers' : h < 0.3 ? 'pebbles' : null
  return kind && { name: variant(kind, 3, gx, gy), ...jitter(gx, gy, 22) }
}
