import { SIM_DT } from '@shared/constants'

export const FLIGHT = 0.8 // s, jak dlouho letí, koho odhodí tornádo
const ARC = 150 // px, jak vysoko

/** Dokresluje pohyb mezi kroky simulace (20 Hz) stejnou rychlostí při jakémkoli FPS. */
export class Motion {
  private fromX: number
  private fromY: number
  private age = SIM_DT
  private span = SIM_DT // za jak dlouho dojde nebo doletí

  constructor(
    private x: number,
    private y: number,
  ) {
    this.fromX = x
    this.fromY = y
  }

  to(x: number, y: number): void {
    if (x === this.x && y === this.y) return
    if (!this.flying) this.start(SIM_DT) // v letu se posune jen místo dopadu
    this.x = x
    this.y = y
  }

  /** Doletí tam obloukem. */
  fly(x: number, y: number): void {
    this.start(FLIGHT)
    this.x = x
    this.y = y
  }

  /** Kolik sekund ještě poletí, 0 = je na zemi. */
  get flying(): number {
    return this.span === FLIGHT ? Math.max(0, FLIGHT - this.age) : 0
  }

  private start(span: number): void {
    const now = this.at()
    this.fromX = now.x
    this.fromY = now.y
    this.age = 0
    this.span = span
  }

  advance(dt: number): { x: number; y: number } {
    this.age += dt
    return this.at()
  }

  private at(): { x: number; y: number } {
    const t = Math.min(1, this.age / this.span)
    const high = this.flying ? ARC * 4 * t * (1 - t) : 0
    return { x: this.fromX + (this.x - this.fromX) * t, y: this.fromY + (this.y - this.fromY) * t - high }
  }
}
