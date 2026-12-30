/** THREE.Group s jedním až dvěma meshi, barva je ve vrcholech. */
export interface Model {
  children: { geometry: { attributes: Record<'position' | 'normal' | 'color', { array: Float32Array }> } }[]
}
export interface Anim {
  frames: number
  time: number // délka cyklu v sekundách
  once?: boolean // zůstane na posledním snímku
  faces?: number[] // ve kterých směrech se fotí, chybí = jako celá jednotka
  hit?: number // v kolikátině cyklu dopadne úder nebo vyletí střela
}
export interface UnitModel {
  anims: Record<string, Anim>
  box: { x0: number; x1: number; y0: number; y1: number } // výřez pro shoot(), px při zoomu 1
  res?: number // kolik px obrázku na px hry, chybí = podle velikosti výřezu
  reach: number // dosah stínu pro shoot()
  faces?: number[] // ve kterých směrech se fotí, chybí = ve všech osmi
  looks?: string[] // podoby s vlastním portrétem: `altar` a `perun` dá `portrait_altarPerun`
  ground?: boolean // false = bez stínu na zemi
  /** `t` 0–1 v animaci, `dir` 0 = dolů po obrazovce, dál po směru hodin. */
  build(team: number, anim: string, t: number, dir: number, opts?: object): Model
}
export const UNITS: Record<string, UnitModel>
export const PROJECTILES: Record<string, UnitModel>
/** Výjevy jen na pohled, portrét nemají. */
export const SIGHTS: Record<string, UnitModel>
