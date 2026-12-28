export const MARK_AT = 0.05 // kam značku klade tools/sound/bank.ts

/** O kolik sekund dekodér pás posunul. Prohlížeče se v tom u MP3 liší, proto je na začátku značka. */
export function tapeShift(data: Float32Array, rate: number): number {
  const at = data.subarray(0, Math.round(0.19 * rate)).findIndex((v) => Math.abs(v) > 0.3)
  return at < 0 ? 0 : at / rate - MARK_AT
}
