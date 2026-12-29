import { UNITS } from '../data/units'
import { WILD_UNITS, WildKind } from '../data/wild'
import { Entity, EntityKind, isAnimal, isUnit } from './state'

// Postavy bez hráče. Nepřítel (nájezdník, obr, vzbuzená saň) bojuje s každým, neutrála nechá každý být.

export const isWild = (k: EntityKind): k is WildKind => k in WILD_UNITS

/** Zvíře nebo neutrál: nikdo se do něj nepustí sám od sebe. */
export const leaveAlone = (e: Entity): boolean => e.neutral || isAnimal(e.kind)

/** Neutrál, na kterého hráč smí zaútočit rozkazem: trojský kůň a spící saň. */
export const mayStrike = (e: Entity): boolean => e.neutral && (e.kind === 'trojanHorse' || e.kind === 'san')

/** Neutrál, na kterého neplatí ani rozkaz. */
export const isSpared = (e: Entity): boolean => e.neutral && !mayStrike(e)

/** Kupec na cestě: neútočí se na něj, ale jde doprovázet a rozkaz k útoku ho okrade. */
export const isMerchant = (e: Entity): boolean => e.neutral && e.kind === 'merchant'

/** Jde za krysařem: neposlouchá, nedá se přetáhnout a do ničeho se nepustí. */
export const isLured = (e: Entity): boolean => e.task === 'lured'

/** Koho odvedl krysař, toho zvířata nechají být, i cestou zpátky. */
export const beastSpares = (beast: Entity, o: Entity): boolean => !!o.led && isAnimal(beast.kind)

/** Postava, která drží své místo: stojící neutrál, kdo vůbec nechodí, nebo loď v chapadlech. Nikdo ji neodstrčí a stavět se na ní nedá. */
export const staysPut = (e: Entity): boolean =>
  e.heldBy !== null || (e.owner < 0 && isUnit(e.kind) && (UNITS[e.kind].speed === 0 || (e.neutral && !e.path.length)))
