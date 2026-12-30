import { ANIMALS, AnimalKind } from '../../data/animals'
import { Entity, Vec, footprintDist, isAnimal, isDropoff } from '../state'
import { RUN, natureOf } from '../wildlife'
import { guards } from './army'
import { beached, manned } from './gifts'
import { findSite, stirs, unsafe } from './ground'
import { campsFor } from './roles'
import { View, dist, isFree, once } from './view'
import { Wish, allowed, raise } from './wish'

const PASTURE = 9 // dál od skladu se na zvěř nechodí
const TRAIL = 20 // dál od domova se mlýn ke stádu nestaví
const HERD = 5 // co je takhle blízko u sebe, to je jedno stádo
const WORTH = 280 // kolik masa se vyplatí kvůli mlýnu
const PARTY = 5 // kolik vojáků jde na kance

const near = (v: View, e: Vec): boolean => once(v, 'larders', () => v.built.filter((b) => isDropoff(b.kind, 'food'))).some((b) => footprintDist(b, e.x, e.y) < PASTURE)
const wild = (v: View, nature: string): Entity[] => v.seen.filter((e) => isAnimal(e.kind) && e.hp > 0 && natureOf(e) === nature)

/** Co si vesničan u skladu sám zabije: ovce, a kdo umí lovit, ten i srnu. */
export const isGame = (v: View, e: Entity): boolean =>
  near(v, e) && (e.hp <= 0 || (natureOf(e) === 'tame' && (e.owner === v.me || e.owner < 0)) || (v.profile.hunt && natureOf(e) === 'shy'))

/** Jak daleko může zvíře odběhnout lovci. Ovce neutíká. */
export const flight = (e: Entity): number => (e.hp > 0 && natureOf(e) !== 'tame' ? RUN : 0)

/** Zapamatuje si nejbližší stádo srn, na které od skladů nedosáhne. */
function noteHerd(v: View): Vec | null {
  const { mem } = v
  const deer = wild(v, 'shy')
  const meat = (at: Vec): number => deer.filter((d) => dist(d, at) < HERD).reduce((n, d) => n + ANIMALS[d.kind as AnimalKind].meat, 0)
  if (mem.herd && near(v, mem.herd)) mem.herd = null
  const best = deer.filter((d) => !near(v, d) && dist(d, v.home) < TRAIL && meat(d) >= WORTH).sort((a, b) => dist(a, v.home) - dist(b, v.home) || a.id - b.id)[0]
  if (best) mem.herd = { x: best.x, y: best.y }
  return mem.herd
}

/** Mlýn u velryby, a kdo loví, tak i u stáda, když jsou od skladů daleko. */
export function lodge(v: View): Wish | null {
  const at = beached(v).find((w) => !near(v, w)) ?? (v.profile.hunt ? noteHerd(v) : null)
  const kind = campsFor('food').find((k) => allowed(v, k))
  if (!at || !kind || !manned(v) || v.sites.some((b) => b.kind === kind) || unsafe(v, at)) return null
  return raise(v, kind, 2, () => findSite(v, kind, at, HERD), { calm: true })
}

/** Kanec by vesničana zabil, tak ho u skladu složí vojáci, kteří zrovna stojí doma. */
export function huntBoar(v: View): void {
  if (!v.profile.hunt || !v.army.length) return
  const boar = wild(v, 'fierce').find((e) => near(v, e) && !stirs(v, e, 0, flight(e)))
  if (!boar || v.army.some((e) => e.target === boar.id)) return
  const men = guards(v).filter(isFree)
  if (men.length < PARTY) return
  men.sort((a, b) => dist(a, boar) - dist(b, boar) || a.id - b.id)
  v.send({ type: 'attack', ids: men.slice(0, PARTY).map((e) => e.id), targetId: boar.id })
}
