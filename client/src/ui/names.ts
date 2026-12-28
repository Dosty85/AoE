import { EntityKind } from '@shared/sim/state'
import { ResourceKind } from '@shared/types'

/** Jméno a krátké vysvětlení každé jednotky a budovy. */
export const KIND_TEXT: Record<EntityKind, { name: string; hint: string }> = {
  villager: { name: 'Vesničan', hint: 'Těží suroviny, staví a opravuje.' },
  soldier: { name: 'Voják', hint: 'Bojuje zblízka a sám napadne nepřítele v dohledu.' },
  townCenter: { name: 'Town Center', hint: 'Cvičí vesničany a přijímá suroviny. Kdo o něj přijde, prohrál.' },
  house: { name: 'Dům', hint: 'Zvyšuje strop populace.' },
  barracks: { name: 'Kasárna', hint: 'Cvičí pěchotu.' },
  lumberCamp: { name: 'Sklad dřeva', hint: 'Přijímá dřevo. Postav ho u lesa.' },
  miningCamp: { name: 'Důl', hint: 'Přijímá zlato a kámen. Postav ho u ložiska.' },
  mill: { name: 'Mlýn', hint: 'Přijímá jídlo. Postav ho u keřů.' },
}

export const RESOURCE_TEXT: Record<ResourceKind, string> = { wood: 'Dřevo', food: 'Jídlo', gold: 'Zlato', stone: 'Kámen' }
