import { SIM_HZ } from '../../constants'
import { SWORD } from '../../data/nature'
import { tell } from '../customs'
import { allied } from '../diplomacy'
import { chance, pick } from '../nature/luck'
import { canSee } from '../sight'
import { Entity, GameState, defOf } from '../state'
import { defFor } from '../stats'
import type { Site } from './sites'

// Excalibur: meč v kameni. Každý pěší voják ho smí zkusit vytáhnout jednou, komu se to povede, je hrdina.

/** Pěší voják, zblízka i střelec. */
export function isFootman(e: Entity): boolean {
  const { classes } = defOf(e.kind)
  return (classes.includes('infantry') || classes.includes('archer')) && !classes.includes('cavalry') && !classes.includes('mountedArcher')
}

/** Kdo zrovna táhne a od kdy. Koho něco vyrušilo, ten už netáhne. */
export const pulling = (state: GameState, { pull }: Site): Site['pull'] => (pull && pull.last >= state.tick - 1 ? pull : undefined)

/** Další krok u kamene. Vrátí true, až je pokus u konce. */
export function pullOn(state: GameState, e: Entity, site: Site): boolean {
  const now = pulling(state, site)
  site.pull = { by: e.id, since: now?.by === e.id ? now.since : state.tick, last: state.tick }
  return state.tick - site.pull.since >= SWORD.takes * SIM_HZ
}

/** Kdo všechno o hrdinovi ví, a kdo ne. `at` = on sám, nebo loď, na které je. */
function witnesses(state: GameState, hero: Entity, at = hero): { near: number[]; far: number[] } {
  const near = state.players.map((p) => p.id).filter((id) => allied(state, id, hero.owner) || canSee(state, id, at))
  return { near, far: state.players.map((p) => p.id).filter((id) => !near.includes(id)) }
}

/** Meč je venku, nebo zase v kameni. Rozhlásí se to, tak si to všichni opraví i v paměti. */
function mark(state: GameState, site: Site, hero: Entity | null): void {
  if (hero) Object.assign(site, { taken: true, unit: hero.id })
  else {
    delete site.taken
    delete site.unit
  }
  for (const seen of state.nature!.known.flat()) {
    if (seen.id !== site.id) continue
    if (hero) seen.taken = true
    else delete seen.taken
  }
}

/** Konec pokusu: teď se teprve losuje. */
export function drawSword(state: GameState, e: Entity, site: Site): void {
  delete site.pull
  e.tried = true
  site.rest = { ...site.rest, [e.owner]: state.tick + SWORD.every * SIM_HZ }
  site.tries[e.owner] = (site.tries[e.owner] ?? 0) + 1
  if (chance(state) >= SWORD.chance) return tell(state, 'harmless', e.owner, site, { legend: 'sword', to: [e.owner] })
  const before = defFor(state, e).hp
  Object.assign(e, { hero: true, heroName: pick(state, SWORD.names) })
  e.maxHp = defFor(state, e).hp
  e.hp += e.maxHp - before
  mark(state, site, e)
  const { near, far } = witnesses(state, e)
  tell(state, 'prize', e.owner, site, { legend: 'sword', to: near })
  if (far.length) tell(state, 'omen', -1, undefined, { legend: 'sword', to: far })
}

/** Hrdina padl nebo ho rozpustili: meč je hned zpátky. Kdo se utopil, má polohu z místa, kde nastoupil, platí `at` lodi. */
export function returnSword(state: GameState, hero: Entity, at = hero): void {
  const site = state.nature?.sites.find((s) => s.unit === hero.id)
  if (!site) return
  mark(state, site, null)
  const { near, far } = witnesses(state, hero, at)
  tell(state, 'lost', hero.owner, at, { legend: 'sword', to: near })
  if (far.length) tell(state, 'harmless', -1, undefined, { legend: 'sword', to: far })
}
