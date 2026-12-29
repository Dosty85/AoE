import { SIM_DT } from '@shared/constants'

/** Posun v px na obrazovce převedený na dlaždice. */
export const tilesOf = (dx: number, dy: number): number => Math.hypot(dx / 64 + dy / 32, dy / 32 - dx / 64) / 2

/** Dokresluje pohyb mezi kroky simulace (20 Hz) stejnou rychlostí při jakémkoli FPS. */
export class Motion {
  private fromX: number
  private fromY: number
  private age = SIM_DT

  constructor(
    private x: number,
    private y: number,
  ) {
    this.fromX = x
    this.fromY = y
  }

  to(x: number, y: number): void {
    if (x === this.x && y === this.y) return
    const now = this.at()
    this.fromX = now.x
    this.fromY = now.y
    this.x = x
    this.y = y
    this.age = 0
  }

  advance(dt: number): { x: number; y: number } {
    this.age += dt
    return this.at()
  }

  private at(): { x: number; y: number } {
    const t = Math.min(1, this.age / SIM_DT)
    return { x: this.fromX + (this.x - this.fromX) * t, y: this.fromY + (this.y - this.fromY) * t }
  }
}
