import { Graphics, GraphicsContext } from 'pixi.js'

export const WARN = 0xffd21f
export const INK = 0x1d1209

/** Kruh s odpočtem: `ring` stojí, `timer` a jeho obrys `hand` se v něm stahují do středu. `rim` a `hand` patří nad předměty, které by kruh zakryly. */
export interface Countdown {
  ring: Graphics
  timer: Graphics
  rim: Graphics
  hand: Graphics
}

/** Společné tvary všech odpočtů jedné velikosti. `reach` = vodorovný poloměr v px, svislý je poloviční. */
export class CountdownShapes {
  private ring = new GraphicsContext()
  private timer = new GraphicsContext()
  private hand = new GraphicsContext()
  private zoom = 0

  constructor(private reach: number) {}

  make(): Countdown {
    const c = { ring: new Graphics(this.ring), timer: new Graphics(this.timer), rim: new Graphics(this.ring), hand: new Graphics(this.hand) }
    c.rim.alpha = 0.55
    return c
  }

  /** Čáry jsou na obrazovce stejně silné při každém přiblížení. */
  fit(zoom: number): void {
    if (zoom === this.zoom) return
    this.zoom = zoom
    const { reach } = this
    const w = Math.max(2.5, 3 / zoom)
    this.ring.clear().ellipse(0, 0, reach, reach / 2).fill({ color: WARN, alpha: 0.16 }).stroke({ width: w * 2.4, color: INK, alpha: 0.75 }).ellipse(0, 0, reach, reach / 2).stroke({ width: w, color: WARN })
    this.timer.clear().ellipse(0, 0, reach, reach / 2).fill({ color: 0xffffff, alpha: 0.22 }).stroke({ width: w, color: 0xffffff, alpha: 0.9 })
    this.hand.clear().ellipse(0, 0, reach, reach / 2).stroke({ width: w * 2, color: INK, alpha: 0.5 }).ellipse(0, 0, reach, reach / 2).stroke({ width: w, color: 0xffffff, alpha: 0.9 })
  }

  destroy(): void {
    for (const c of [this.ring, this.timer, this.hand]) c.destroy()
  }
}

/** `left` = kolik zbývá, 1 na začátku a 0 na konci. */
export function placeCountdown({ ring, timer, rim, hand }: Countdown, x: number, y: number, left: number): void {
  for (const g of [ring, timer, rim, hand]) g.position.set(x, y)
  timer.scale.set(left)
  hand.scale.set(left)
}
