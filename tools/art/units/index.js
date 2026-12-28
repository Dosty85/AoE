import { VILLAGERS } from './villager.js'
import { INFANTRY } from './infantry.js'
import { ARCHERS } from './archers.js'
import { CAVALRY } from './cavalry.js'

/** Všechny jednotky: jméno z dat → animace, výřez a stavba modelu. */
export const UNITS = { ...VILLAGERS, ...INFANTRY, ...ARCHERS, ...CAVALRY }
