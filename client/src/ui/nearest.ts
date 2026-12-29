export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

const MOVES: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const ASIDE = 4 // úhyb do strany se počítá víc než vzdálenost ve směru šipky

/** Které políčko je od `from` nejblíž ve směru šipky, -1 když tam nic není nebo to není šipka. */
export function nearest(boxes: readonly Box[], from: number, key: string): number {
  const move = MOVES[key]
  if (!move || !boxes[from]) return -1
  const mid = (b: Box): [number, number] => [(b.left + b.right) / 2, (b.top + b.bottom) / 2]
  const [x, y] = mid(boxes[from])
  let best = -1
  let cost = Infinity
  boxes.forEach((b, i) => {
    const [bx, by] = mid(b)
    const [dx, dy] = [bx - x, by - y]
    const along = dx * move[0] + dy * move[1]
    const aside = Math.abs(move[0] ? dy : dx)
    if (i === from || along < 2 || aside > along * ASIDE) return
    if (along + aside * ASIDE < cost) {
      cost = along + aside * ASIDE
      best = i
    }
  })
  return best
}
