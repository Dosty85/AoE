import { EVERYWHERE, NATURE } from '@shared/data/nature'
import { TECHS, TechId } from '@shared/data/techs'
import { hostile } from '@shared/sim/diplomacy'
import type { SeenEvent } from '@shared/sim/nature'
import { unspoiled } from '@shared/sim/nature/harm'
import { BuildingKind, Entity, EntityKind, GameState, News, Vec, defOf, isAnimal, isUnit, popCap, popUsed } from '@shared/sim/state'

export type Alert =
  | { kind: 'attack'; x: number; y: number; target: EntityKind; beast: boolean; raid?: true } // beast = jen zvíře, ne vojsko, raid = nájezdníci
  | { kind: 'fire'; x: number; y: number; building: BuildingKind } // zapálil ji blesk
  | { kind: 'built'; x: number; y: number; building: BuildingKind }
  | { kind: 'popFull' }
  | { kind: 'news'; news: News }
  | { kind: 'tech'; tech: TechId }

/** Je to po celé mapě? Pak není kam skákat ani co ukázat. */
const everywhere = ({ nature }: News): boolean => !!nature && nature !== 'kraken' && EVERYWHERE.has(nature)

/** Blikne zpráva na minimapě červeně? U přírody a míst jen kvůli škodě, jejich značky minimapa kreslí tak jako tak. */
export const pings = (n: News): boolean =>
  n.legend ? n.kind === 'lost' || n.kind === 'omen' : n.nature === 'kraken' ? n.kind !== 'prize' : !n.nature || (n.kind !== 'harmless' && NATURE[n.nature].harm && !everywhere(n))

/** Která událost se zprávou začala. Dvě naráz rozliší místo. */
function eventOf({ seenEvents }: GameState, { kind, nature, tick, x, y }: News): number | null {
  if (kind !== 'omen' && kind !== 'harmless') return null
  const away = ({ at }: SeenEvent): number => (at ? Math.hypot(at.x - x!, at.y - y!) : Infinity)
  const all = seenEvents.filter((e) => e.kind === nature && e.start === tick && e.at)
  return all.sort((a, b) => away(a) - away(b))[0]?.id ?? null
}

const QUIET = 10 // s; tak dlouho se stejný útok nehlásí znovu, voják po zvířeti ale ano
const NEAR = 12 // dlaždic; co je dál, je jiný útok
const BITE = 4 // na kolik dlaždic může za ránu zvíře

/** Co si pamatuje o budově nebo jednotce, `hp` bez škod od přírody: ty útok nejsou. */
interface Seen {
  hp: number
  building: boolean
  burning: boolean
}

/** Pozná události porovnáním po sobě jdoucích stavů, takže funguje stejně lokálně i ze snapshotů. */
export class Alerts {
  /** Místo poslední události. */
  last: { x: number; y: number } | null = null

  private seen = new Map<number, Seen>()
  private attacks: { x: number; y: number; time: number; beast: boolean }[] = []
  private full: boolean | null = null
  private lastNews = 0
  private event: number | null = null // o které události `last` mluví
  private techs: Set<TechId> | null = null

  constructor(private me: number) {}

  observe(state: GameState, time: number): Alert[] {
    const out: Alert[] = []
    const seen = new Map<number, Seen>()
    for (const e of state.entities) {
      if (e.owner !== this.me || isAnimal(e.kind)) continue
      const was = this.seen.get(e.id)
      if (was && unspoiled(e) < was.hp) {
        const beast = this.beast(state, e)
        if (this.newAttack(e.x, e.y, time, beast)) out.push({ kind: 'attack', x: e.x, y: e.y, target: e.kind, beast, ...(this.raided(state, e) && { raid: true as const }) })
      }
      const burning = e.burnUntil > state.tick
      if (was && burning && !was.burning && !isUnit(e.kind)) out.push({ kind: 'fire', x: e.x, y: e.y, building: e.kind })
      if (was?.building && e.buildLeft <= 0 && !isUnit(e.kind)) out.push({ kind: 'built', x: e.x, y: e.y, building: e.kind })
      seen.set(e.id, { hp: unspoiled(e), building: e.buildLeft > 0, burning })
    }
    this.seen = seen

    const cap = popCap(state, this.me)
    const full = cap < state.maxPop && popUsed(state, this.me) >= cap
    if (full && this.full === false) out.push({ kind: 'popFull' })
    this.full = full

    for (const a of out) if ('x' in a) this.goTo(a)
    out.push(...this.news(state), ...this.research(state))
    this.follow(state)
    return out
  }

  /** Zprávy ze simulace, každá jednou. Po síti přijde jen poslední várka, proto se pamatuje číslo. */
  private news(state: GameState): Alert[] {
    const fresh = state.news.filter((n) => n.id > this.lastNews)
    for (const n of fresh) {
      const { id, x, y } = n
      this.lastNews = id
      if (x !== undefined && y !== undefined && !everywhere(n)) this.goTo({ x, y }, eventOf(state, n))
    }
    return fresh.map((news) => ({ kind: 'news', news }))
  }

  private goTo({ x, y }: Vec, event: number | null = null): void {
    this.last = { x, y }
    this.event = event
  }

  /** Událost se může pohnout, třeba meteorit uhne stavbě. Kde je teď, jen když to hráč smí vědět. */
  private follow({ seenEvents }: GameState): void {
    const at = seenEvents.find((e) => e.id === this.event)?.at
    if (at) this.last = { x: at.x, y: at.y }
  }

  /** Dokončený výzkum. Nový věk se hlásí zprávou. */
  private research(state: GameState): Alert[] {
    const techs = state.players[this.me]?.techs ?? []
    const { techs: known } = this
    if (known && techs.length === known.size) return []
    this.techs = new Set(techs)
    return known ? techs.filter((t) => !known.has(t) && !TECHS[t].advances).map((tech) => ({ kind: 'tech', tech })) : []
  }

  /** Vedle je šelma nebo kanec a nikdo z nepřátel, takže nejde o útok soupeře. */
  private beast(state: GameState, hit: Entity): boolean {
    const near = (e: Entity, d: number): boolean => Math.hypot(e.x - hit.x, e.y - hit.y) < d
    return (
      state.entities.some((e) => isAnimal(e.kind) && !!defOf(e.kind).attack && near(e, BITE)) &&
      !state.entities.some((e) => !isAnimal(e.kind) && !!defOf(e.kind).attack && hostile(state, this.me, e.owner) && near(e, NEAR))
    )
  }

  /** Je z nepřátel se zbraní nejblíž nájezdník? */
  private raided(state: GameState, hit: Entity): boolean {
    let best: Entity | null = null
    let least = NEAR
    for (const e of state.entities) {
      const d = Math.hypot(e.x - hit.x, e.y - hit.y)
      if (d >= least || isAnimal(e.kind) || !defOf(e.kind).attack || !hostile(state, this.me, e.owner)) continue
      least = d
      best = e
    }
    return !!best?.raider
  }

  private newAttack(x: number, y: number, time: number, beast: boolean): boolean {
    this.attacks = this.attacks.filter((a) => time - a.time < QUIET)
    if (this.attacks.some((a) => (beast || !a.beast) && Math.hypot(a.x - x, a.y - y) < NEAR)) return false
    this.attacks.push({ x, y, time, beast })
    return true
  }
}
