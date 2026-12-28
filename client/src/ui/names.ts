import { ANIMAL_KINDS } from '@shared/data/animals'
import { BUILDING_KINDS } from '@shared/data/buildings'
import { TECHS, TechId } from '@shared/data/techs'
import { UNIT_KINDS } from '@shared/data/units'
import { EntityKind, defOf } from '@shared/sim/state'
import { ResourceKind } from '@shared/types'

type Text = { name: string; hint: string }

const OWN: Partial<Record<EntityKind, Text>> = {
  villager: { name: 'Vesničan', hint: 'Těží suroviny, staví a opravuje.' },
  soldier: { name: 'Voják', hint: 'Bojuje zblízka a sám napadne nepřítele v dohledu.' },
  townCenter: { name: 'Town Center', hint: 'Cvičí vesničany a přijímá suroviny. Kdo o něj přijde, prohrál.' },
  house: { name: 'Dům', hint: 'Zvyšuje strop populace.' },
  barracks: { name: 'Kasárna', hint: 'Cvičí pěchotu.' },
  lumberCamp: { name: 'Sklad dřeva', hint: 'Přijímá dřevo. Postav ho u lesa.' },
  miningCamp: { name: 'Důl', hint: 'Přijímá zlato a kámen. Postav ho u ložiska.' },
  dock: { name: 'Přístav', hint: 'Staví se na břehu. Cvičí lodě a přijímá ryby.' },
  fishingShip: { name: 'Rybářská loď', hint: 'Loví ryby a vozí je do přístavu.' },
  transportShip: { name: 'Transportní loď', hint: 'Uveze dvacet jednotek. Klikni s nimi na loď, vyloží je klik na břeh.' },
  mill: { name: 'Mlýn', hint: 'Přijímá jídlo. Postav ho u keřů.' },
}

/** Jméno a krátké vysvětlení každé jednotky a budovy. */
export const KIND_TEXT = Object.fromEntries(
  [...UNIT_KINDS, ...BUILDING_KINDS, ...ANIMAL_KINDS].map((k) => [k, OWN[k] ?? { name: defOf(k).name, hint: '' }]),
) as Record<EntityKind, Text>

/** Jméno položky ve frontě budovy. */
export const itemName = (kind: EntityKind | TechId): string => (kind in KIND_TEXT ? KIND_TEXT[kind as EntityKind] : TECHS[kind as TechId]).name

export const RESOURCE_TEXT: Record<ResourceKind, string> = { wood: 'Dřevo', food: 'Jídlo', gold: 'Zlato', stone: 'Kámen' }
