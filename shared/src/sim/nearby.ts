import { Entity, GameState } from './state'

const CELL = 8 // dlaždic na stranu políčka mřížky

/** Kdo je kde, spočítané jednou za krok. Rozhlížet se po stovkách jednotek přes celou mapu by zabralo většinu kroku. */
export class Nearby {
  private side: number
  private cells: Entity[][]
  private widest = 0
  private known: readonly Entity[]
  private count: number
  private late: Entity[] = [] // kdo v tomhle kroku vylezl z budovy

  constructor(private state: GameState) {
    this.known = state.entities
    this.count = state.entities.length
    this.side = Math.ceil(state.map.size / CELL) + 1
    this.cells = Array.from({ length: this.side * this.side }, () => [])
    for (const e of state.entities) {
      this.widest = Math.max(this.widest, e.radius)
      this.cells[this.cell(e.y) * this.side + this.cell(e.x)].push(e)
    }
  }

  private cell(v: number): number {
    return Math.max(0, Math.min(this.side - 1, Math.floor(v / CELL)))
  }

  /** Kdo má v okolí nejnižší známku. Infinity = nehodí se, při shodě vyhrává starší. */
  best({ x, y }: { x: number; y: number }, reach: number, grade: (o: Entity) => number): Entity | null {
    this.catchUp()
    const far = reach + this.widest
    let best: Entity | null = null
    let low = Infinity
    const look = (o: Entity): void => {
      const g = grade(o)
      if (g < low || (best && g === low && o.id < best.id)) {
        low = g
        best = o
      }
    }
    for (let cy = this.cell(y - far); cy <= this.cell(y + far); cy++) {
      for (let cx = this.cell(x - far); cx <= this.cell(x + far); cx++) this.cells[cy * this.side + cx].forEach(look)
    }
    this.late.forEach(look)
    return best
  }

  /** Kdo vyjde z budovy, dostane se do nového pole (viz garrison.ts), kdo vznikne, přibude na konec. */
  private catchUp(): void {
    const { entities } = this.state
    if (entities === this.known && entities.length === this.count) return
    const old = new Set([...this.known.slice(0, this.count), ...this.late])
    this.late.push(...entities.filter((e) => !old.has(e)))
    this.known = entities
    this.count = entities.length
  }
}
