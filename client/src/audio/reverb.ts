/** Dozvuk sálu pro hudbu: doznívající šum, pro každé ucho jiný, výšky mizí dřív. */
export function hall(rate: number, sec: number, random: () => number): [Float32Array, Float32Array] {
  const side = (): Float32Array => {
    const out = new Float32Array(Math.round(rate * sec))
    let y = 0
    let sum = 0
    for (let i = 0; i < out.length; i++) {
      const u = i / out.length
      y += (random() * 2 - 1 - y) * (0.55 * (1 - u) ** 2 + 0.04)
      out[i] = y * Math.exp(-6 * u) * Math.min(1, i / (0.012 * rate))
      sum += out[i] ** 2
    }
    return out.map((v) => v / Math.sqrt(sum)) // stejná hlasitost při každé délce
  }
  return [side(), side()]
}
