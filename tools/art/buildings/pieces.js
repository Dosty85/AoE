// Zdi se skládají z dílků: sloup uprostřed dlaždice a rameno ke každému sousedovi.
// Snímek se jmenuje `<druh>_<dílek>`, třeba stoneWall_post nebo stoneWall_ne.
// Směry jsou v mřížce hry: e = gx + 1, s = gy + 1.

export const DIRS = { n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0], nw: [-1, -1] }

const OPPOSITE = { n: 's', ne: 'sw', e: 'w', se: 'nw' }

/**
 * Dílky jedné dlaždice v pořadí kreslení odzadu dopředu. `joins(dx, dy)` říká, jestli na sousední dlaždici
 * stojí zeď nebo konec brány. Šikmo se zeď napojí, jen když ji nespojuje roh přes pravoúhlého souseda.
 * Rovný úsek je bez sloupu.
 */
export function wallPieces(joins) {
  const depth = (d) => DIRS[d][0] + DIRS[d][1]
  const arms = Object.entries(DIRS)
    .filter(([, [x, y]]) => joins(x, y) && (!x || !y || (!joins(x, 0) && !joins(0, y))))
    .map(([d]) => d)
  const straight = arms.length === 2 && OPPOSITE[arms[0]] === arms[1]
  const across = (d) => DIRS[d][0] - DIRS[d][1] // stín padá doprava, proto levé rameno dřív než pravé
  arms.sort((a, b) => depth(a) - depth(b) || across(a) - across(b))
  if (straight) return arms
  const at = arms.findIndex((d) => depth(d) > 0)
  arms.splice(at < 0 ? arms.length : at, 0, 'post')
  return arms
}
