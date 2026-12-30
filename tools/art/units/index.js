import { VILLAGERS } from './villager.js'
import { INFANTRY } from './infantry.js'
import { ARCHERS } from './archers.js'
import { CAVALRY } from './cavalry.js'
import { MACHINES } from './machines.js'
import { SHIPS } from './ships.js'
import { ANIMALS } from './animals.js'
import { WILD } from './wild.js'
import { GIANTS } from './giants.js'
import { PLACES } from '../sites.js'

export { PROJECTILES } from './projectiles.js'
export { SIGHTS } from './sights.js'

/** Všechny jednotky a místa: jméno z dat → animace, výřez a stavba modelu. */
export const UNITS = { ...VILLAGERS, ...INFANTRY, ...ARCHERS, ...CAVALRY, ...MACHINES, ...SHIPS, ...ANIMALS, ...WILD, ...GIANTS, ...PLACES }
