import { expect, it } from 'vitest'
import { PLAYER_COLORS } from '@shared/match'
import { paletteOf, WILD_COLOR } from '../client/src/palette'

type Rgb = [number, number, number]
// Jak barvu vidí barvoslepý člověk (Machado 2009, úplná vada), počítá se v lineárním světle.
const VISION: Record<string, number[][]> = {
  protan: [[0.152, 1.053, -0.205], [0.115, 0.786, 0.099], [-0.004, -0.048, 1.052]],
  deutan: [[0.367, 0.861, -0.228], [0.28, 0.673, 0.047], [-0.012, 0.043, 0.969]],
  tritan: [[1.256, -0.077, -0.179], [-0.078, 0.931, 0.148], [0.005, 0.691, 0.304]],
}
const linear = (c: number): Rgb =>
  [c >> 16, (c >> 8) & 255, c & 255].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as Rgb
const see = (m: number[][], c: Rgb): Rgb => m.map((r) => Math.max(0, Math.min(1, r[0] * c[0] + r[1] * c[1] + r[2] * c[2]))) as Rgb
/** Vnímaná barva (OKLab), vzdálenost v ní odpovídá rozdílu pro oko. */
function lab([r, g, b]: Rgb): Rgb {
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b)
  const m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b)
  const s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b)
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s]
}
function closest(colors: readonly number[], m: number[][]): number {
  const seen = colors.map((c) => lab(see(m, linear(c))))
  return Math.min(...seen.flatMap((a, i) => seen.slice(i + 1).map((b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]))))
}

it('náhradní barvy barvoslepý hráč rozezná líp než běžné', () => {
  const safe = paletteOf('safe')
  expect(safe).toHaveLength(PLAYER_COLORS.length)
  for (const kind of ['protan', 'deutan']) {
    expect(closest(safe, VISION[kind]), kind).toBeGreaterThan(0.09)
    expect(closest(safe, VISION[kind]), kind).toBeGreaterThan(1.5 * closest(PLAYER_COLORS, VISION[kind]))
  }
  expect(closest(safe, VISION.tritan)).toBeGreaterThan(0.06)
})

it('hnědá nájezdníků se od každé barvy obou palet liší aspoň tolik jako dvě nejbližší barvy hráčů, i pro barvoslepé', () => {
  const [r, g, b] = [WILD_COLOR >> 16, (WILD_COLOR >> 8) & 255, WILD_COLOR & 255]
  expect(r > g && g > b && r < 128, 'tmavě hnědá').toBe(true)
  const PLAIN = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
  const apart = (colors: readonly number[], m: number[][]): number => Math.min(...colors.map((c) => closest([c, WILD_COLOR], m)))
  const usual = closest(PLAYER_COLORS, PLAIN)
  for (const p of ['normal', 'safe'] as const) expect(apart(paletteOf(p), PLAIN), p).toBeGreaterThan(usual)
  for (const kind of ['protan', 'deutan', 'tritan']) expect(apart(paletteOf('safe'), VISION[kind]), kind).toBeGreaterThan(usual)
})
