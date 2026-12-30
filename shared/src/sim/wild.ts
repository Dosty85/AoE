import { UNITS } from '../data/units'
import { WILD_UNITS, WildKind } from '../data/wild'
import { Entity, EntityKind, GameState, entityById, isAnimal, isUnit } from './state'

// Postavy bez hráče. Nepřítel (nájezdník, obr, vzbuzená saň) bojuje s každým, neutrála nechá každý být.

export const isWild = (k: EntityKind): k is WildKind => k in WILD_UNITS

/** Zvíře nebo neutrál: nikdo se do něj nepustí sám od sebe. */
export const leaveAlone = (e: Entity): boolean => e.neutral || isAnimal(e.kind)

/** Leží, protože ji něco odhodilo, a chvíli nic nedělá. Golem ochromený mnichem stojí. */
export const isDown = (e: Entity): boolean => e.stun > 0 && isUnit(e.kind) && !UNITS[e.kind].stunSeconds

/** Neutrál, na kterého hráč smí zaútočit rozkazem: trojský kůň a spící saň. */
export const mayStrike = (e: Entity): boolean => e.neutral && (e.kind === 'trojanHorse' || e.kind === 'san')

/** Blíží se obr, nebo je ještě na mapě? Klient to pozná jen u jeskyně, na kterou vidí. */
export function giantAbout(state: GameState): boolean {
  const { nature } = state
  if (!nature) return state.seenSites.some((s) => s.numb)
  return nature.events.some((ev) => ev.kind === 'giant') || (nature.giant !== null && !!entityById(state, nature.giant.unit))
}

/** Dokud je obr na cestě nebo na mapě, saň spí tak tvrdě, že ji nic nevzbudí ani nezraní. */
export const isNumb = (state: GameState, e: Entity): boolean => e.kind === 'san' && e.neutral && giantAbout(state)

/** Neutrál, na kterého neplatí ani rozkaz. */
export const isSpared = (state: GameState, e: Entity): boolean => e.neutral && (!mayStrike(e) || isNumb(state, e))

/** Kupec na cestě: neútočí se na něj, ale jde doprovázet a rozkaz k útoku ho okrade. */
export const isMerchant = (e: Entity): boolean => e.neutral && e.kind === 'merchant'

/** Jde za krysařem: neposlouchá, nedá se přetáhnout a do ničeho se nepustí. */
export const isLured = (e: Entity): boolean => e.task === 'lured'

/** Koho odvedl krysař, toho zvířata nechají být, i cestou zpátky. */
export const beastSpares = (beast: Entity, o: Entity): boolean => !!o.led && isAnimal(beast.kind)

/** Postava, která drží své místo: stojící neutrál, kdo vůbec nechodí, obr, nebo loď v chapadlech. Nikdo ji neodstrčí. */
export const staysPut = (e: Entity): boolean =>
  e.heldBy !== null || (e.owner < 0 && isUnit(e.kind) && (UNITS[e.kind].speed === 0 || e.kind === 'giant' || (e.neutral && !e.path.length)))
