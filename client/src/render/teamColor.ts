// Přebarvení klíčové purpurové (KEY v tools/art/studio.js) na barvu hráče.
// Hra ho dělá v shaderu (teamBatcher.ts), portréty v panelech tady na plátně. Výpočet musí zůstat stejný.

/** Klíčová barva není v plném jasu, ať se na slunci nepřepálí. */
export const GAIN = 255 / 0xaa
/** Od jakého podílu purpurové se barví: pod prvním číslem vůbec, nad druhým naplno. */
export const EDGE = [0.02, 0.08] as const

export function recolor(rgba: Uint8ClampedArray, color: number): void {
  const team = [color >> 16, (color >> 8) & 0xff, color & 0xff].map((c) => (c / 255) * GAIN)
  for (let i = 0; i < rgba.length; i += 4) {
    const [r, g, b] = [rgba[i], rgba[i + 1], rgba[i + 2]]
    const over = Math.max(0, Math.min(r, b) - g)
    if (!over) continue
    const t = Math.max(0, Math.min(1, (over / Math.max(r, b) - EDGE[0]) / (EDGE[1] - EDGE[0])))
    const key = over * t * t * (3 - 2 * t)
    rgba[i] = r + key * (team[0] - 1)
    rgba[i + 1] = g + key * team[1]
    rgba[i + 2] = b + key * (team[2] - 1)
  }
}
