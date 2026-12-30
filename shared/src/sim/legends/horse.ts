import { SIM_HZ } from '../../constants'
import { HORSE } from '../../data/nature'
import { tell } from '../customs'
import { allied } from '../diplomacy'
import { chance } from '../nature/luck'
import { dropGold, release } from '../nature/places'
import { dist } from '../shots'
import { Entity, GameState, isAnimal, isUnit, spawn } from '../state'

// Trojský kůň: opuštěná dřevěná socha. Kdo ji nechá být, tomu nic neudělá.

const nextKnock = (state: GameState): number => {
  const { every, sway } = HORSE.knock
  return state.tick + Math.round(every * SIM_HZ * (1 - sway + 2 * sway * chance(state)))
}

/** Postaví koně na jeho místo a rozhodne, co v něm je. */
export function placeHorse(state: GameState): void {
  const { nature } = state
  const site = nature?.sites.find((s) => s.kind === 'horse')
  if (!nature || !site) return
  const horse = spawn(state, -1, 'trojanHorse', site.x, site.y)
  Object.assign(horse, { neutral: true, face: HORSE.face })
  site.unit = horse.id
  const { mood } = nature
  const soldiers = mood === 'harsh' || (mood === 'both' && chance(state) < 0.5)
  site.inside = soldiers ? 'soldiers' : 'gold'
  if (soldiers) site.knockAt = nextKnock(state)
}

/** Vojáci uvnitř občas zaťukají. Dozví se to jen ten, kdo má někoho poblízku, takže dlouhé ticho znamená zlato. */
export function horseSystem(state: GameState): void {
  for (const site of state.nature!.sites) {
    if (site.knockAt === undefined || state.tick < site.knockAt) continue
    site.knockAt = nextKnock(state)
    const near = state.entities.filter((e) => e.owner >= 0 && isUnit(e.kind) && !isAnimal(e.kind) && dist(e, site) <= HORSE.knock.near)
    const to = state.players.map((p) => p.id).filter((id) => near.some((e) => e.owner === id))
    if (to.length) tell(state, 'knock', -1, site, { legend: 'horse', to })
  }
}

/** Rozbitý kůň vydá, co v něm je, a jeho místo z mapy zmizí. */
export function openHorse(state: GameState, horse: Entity): void {
  const { nature } = state
  const site = nature?.sites.find((s) => s.unit === horse.id)
  if (!nature || !site) return
  nature.sites = nature.sites.filter((s) => s !== site)
  const breaker = state.players[horse.hurtBy]
  if (breaker) {
    const to = state.players.map((p) => p.id).filter((id) => allied(state, id, breaker.id))
    tell(state, site.inside === 'gold' ? 'prize' : 'lost', breaker.id, site, { legend: 'horse', to })
  }
  if (site.inside === 'gold') return dropGold(state, horse, 1, HORSE.gold)
  const age = breaker?.age ?? 'dark'
  // obranný postoj je drží u koně; napřed ale vyrazí na toho, kdo ho rozbil
  const ambush = breaker && { of: breaker.id, within: HORSE.chase }
  for (const man of release(state, HORSE.troop[age], horse, HORSE.soldiers)) Object.assign(man, { stance: 'defensive', post: { x: site.x, y: site.y }, ...(ambush && { ambush }) })
  dropGold(state, horse, 1, HORSE.under)
}
