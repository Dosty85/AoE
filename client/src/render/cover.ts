// Co na obrazovce zakrývá jednotky. Bez PixiJS, aby šel testovat mimo prohlížeč.

/** Obrázek na mapě: kde leží (world px) a kde je v atlasu. */
export interface Placed {
  x0: number
  y0: number
  x1: number
  y1: number
  u0: number
  v0: number
  u1: number
  v1: number
}

export interface Cover<T> extends Placed {
  order: number // pořadí kreslení, vyšší = blíž k divákovi
  item: T
}

const CELL = 128 // world px, zhruba šířka stromu
const ROW = 4096 // buněk na řádek, víc než má největší mapa

/** Stromy a budovy v mřížce, ať se u každé jednotky neprochází celá mapa. */
export class CoverGrid<T> {
  private cells = new Map<number, Cover<T>[]>()

  add(c: Cover<T>): void {
    this.each(c, (key) => {
      const cell = this.cells.get(key)
      if (cell) cell.push(c)
      else this.cells.set(key, [c])
    })
  }

  remove(c: Cover<T>): void {
    this.each(c, (key) => {
      const cell = this.cells.get(key)
      const at = cell?.indexOf(c) ?? -1
      if (at >= 0) cell!.splice(at, 1)
    })
  }

  /** Všechno, co se kryje s `b` a kreslí se až po `order`. Každá věc přijde jednou. */
  near(b: Placed, order: number, found: (c: Cover<T>) => void): void {
    this.each(b, (key, gx, gy) => {
      for (const c of this.cells.get(key) ?? []) {
        if (c.order <= order || c.x0 >= b.x1 || c.x1 <= b.x0 || c.y0 >= b.y1 || c.y1 <= b.y0) continue
        // platí jen v buňce s levým horním rohem průniku
        if (Math.floor(Math.max(c.x0, b.x0) / CELL) === gx && Math.floor(Math.max(c.y0, b.y0) / CELL) === gy) found(c)
      }
    })
  }

  private each(b: Placed, fn: (key: number, gx: number, gy: number) => void): void {
    const [gx1, gy1] = [Math.floor(b.x1 / CELL), Math.floor(b.y1 / CELL)]
    for (let gy = Math.floor(b.y0 / CELL); gy <= gy1; gy++) for (let gx = Math.floor(b.x0 / CELL); gx <= gx1; gx++) fn(gy * ROW + gx, gx, gy)
  }
}

/** Čísel na vrchol: poloha, místo v jednotce, místo v tom, co ji kryje, výřez jednotky v atlasu, barva. */
export const VERTEX = 11
export const QUAD = VERTEX * 4

/** Zapíše čtyřúhelník tam, kde se jednotka a to, co ji kryje, překrývají. */
export function writeOverlap(f32: Float32Array, u32: Uint32Array, at: number, unit: Placed, cover: Placed, color: number): void {
  const [x0, y0] = [Math.max(unit.x0, cover.x0), Math.max(unit.y0, cover.y0)]
  const [x1, y1] = [Math.min(unit.x1, cover.x1), Math.min(unit.y1, cover.y1)]
  for (let i = 0; i < 4; i++, at += VERTEX) {
    const x = i === 0 || i === 3 ? x0 : x1
    const y = i < 2 ? y0 : y1
    f32[at] = x
    f32[at + 1] = y
    place(f32, at + 2, unit, x, y)
    place(f32, at + 4, cover, x, y)
    f32[at + 6] = unit.u0
    f32[at + 7] = unit.v0
    f32[at + 8] = unit.u1
    f32[at + 9] = unit.v1
    u32[at + 10] = color
  }
}

function place(f32: Float32Array, at: number, p: Placed, x: number, y: number): void {
  f32[at] = p.u0 + ((x - p.x0) / (p.x1 - p.x0)) * (p.u1 - p.u0)
  f32[at + 1] = p.v0 + ((y - p.y0) / (p.y1 - p.y0)) * (p.v1 - p.v0)
}
