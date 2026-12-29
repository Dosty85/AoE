import { UNITS } from '../data/units'
import { WILD_UNITS, WildKind } from '../data/wild'
import { Entity, EntityKind, isAnimal, isUnit } from './state'

// Postavy bez hráče. Nepřítel (nájezdník, obr, vzbuzená saň) bojuje s každým, neutrála nechá každý být.

export const isWild = (k: EntityKind): k is WildKind => k in WILD_UNITS

/** Zvíře nebo neutrál: nikdo se do něj nepustí sám od sebe. */
export const leaveAlone = (e: Entity): boolean => e.neutral || isAnimal(e.kind)

/** Leží, protože ji něco odhodilo, a chvíli nic nedělá. Golem ochromený mnichem stojí. */
export const isDown = (e: Entity): boolean => e.stun > 0 && isUnit(e.kind) && !UNITS[e.kind].stunSeconds

/** Neutrál, na kterého hráč smí zaútočit rozkazem: trojský kůň a spící saň. */
export const mayStrike = (e: Entity): boolean => e.neutral && (e.kind === 'trojanHorse' || e.kind === 'san')

/** Neutrál, na kterého neplatí ani rozkaz. */
export const isSpared = (e: Entity): boolean => e.neutral && !mayStrike(e)

/** Kupec na cestě: neútočí se na něj, ale jde doprovázet a rozkaz k útoku ho okrade. */
export const isMerchant = (e: Entity): boolean => e.neutral && e.kind === 'merchant'

/** Postava, která drží své místo: stojící neutrál, kdo vůbec nechodí, nebo loď v chapadlech. Nikdo ji neodstrčí a stavět se na ní nedá. */
export const staysPut = (e: Entity): boolean =>
  e.heldBy !== null || (e.owner < 0 && isUnit(e.kind) && (UNITS[e.kind].speed === 0 || (e.neutral && !e.path.length)))
