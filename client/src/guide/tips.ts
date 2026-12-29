import { Entity, GameState, defOf, popCap, popUsed } from '@shared/sim/state'
import { buildingDef } from '@shared/sim/stats'
import { idleIds } from '../input/selection'
import { RESOURCE_OF } from '../ui/names'
import { GoalId, price } from './goals'

// Rady k tomu, co se zrovna děje. Každá zazní jen párkrát, ať neotravují.

const MAX_TIMES = 2
export const TIP_SHOWN = 12 // s
export const TIP_GAP = 40 // s ticha mezi radami
const AGAIN = 120 // s, než se smí vrátit stejná rada
const HOARD = 800 // tolik suroviny už leží ladem
const BOAR_NEAR = 6 // dlaždic
/** S tolika vesničany kanec nikoho nezabije. */
export const BOAR_CREW = 8

interface Scene {
  state: GameState
  me: number
  goal: GoalId | null
  attacked: boolean // právě teď začal útok soupeře
}

interface Tip {
  after: number // s, jak dlouho to musí trvat
  urgent?: boolean // nečeká na jinou radu
  applies(s: Scene): boolean
  text(s: Scene): string
}

const hoarded = ({ state, me }: Scene) => (['wood', 'food', 'gold'] as const).find((k) => state.players[me][k] >= HOARD)

/** Vlastní staveniště, na kterém nikdo nedělá. */
export const abandoned = (state: GameState, me: number): Entity | undefined =>
  state.entities.find((b) => b.owner === me && b.buildLeft > 0 && !state.entities.some((e) => e.owner === me && e.goal?.type === 'assist' && e.goal.buildingId === b.id))

const TIPS = {
  attacked: {
    after: 0,
    urgent: true,
    applies: (s) => s.attacked,
    text: () => 'Útočí na tebe. Mezerník tě tam přenese. Vyber vojáky a klikni pravým tlačítkem na útočníka.',
  },
  boar: {
    after: 0,
    urgent: true,
    applies: ({ state, me }) => {
      const boars = state.entities.filter((e) => e.kind === 'boar' && e.hp > 0)
      return state.entities.some((e) => e.owner === me && e.kind === 'villager' && boars.some((b) => Math.hypot(b.x - e.x, b.y - e.y) <= BOAR_NEAR))
    },
    text: () => `Pozor na kance, jednoho vesničana zabije. Pošli jich na něj aspoň ${BOAR_CREW} najednou, nebo ho nech být.`,
  },
  full: {
    after: 20,
    applies: ({ state, me, goal }) =>
      goal !== 'house' && popUsed(state, me) >= popCap(state, me) && !state.entities.some((e) => e.owner === me && e.kind === 'house' && e.buildLeft > 0),
    text: ({ state, me }) => `Pro další lidi není místo. Postav dům, stojí ${price(buildingDef(state.players[me], 'house').cost)}.`,
  },
  site: {
    after: 15,
    applies: ({ state, me }) => !!abandoned(state, me),
    text: ({ state, me }) => `Rozestavěná budova bez stavitele: ${defOf(abandoned(state, me)!.kind).name}. Vyber vesničana a klikni na stavbu pravým tlačítkem. Když se k ní nedá dojít, zbourej ji klávesou Delete.`,
  },
  idle: {
    after: 20,
    // první cíl říká totéž
    applies: ({ state, me, goal }) => goal !== 'sheep' && idleIds(state, me, 'villager').length > 0,
    text: () => 'Některý vesničan nic nedělá. Vybereš ho klávesou s tečkou, pak ho pravým tlačítkem pošli na strom nebo na jídlo.',
  },
  rich: {
    after: 30,
    applies: (s) => !!hoarded(s),
    text: (s) => `Máš hodně ${RESOURCE_OF[hoarded(s)!]} a leží ladem. Cvič víc lidí, stav, nebo pošli část vesničanů na něco jiného.`,
  },
} satisfies Record<string, Tip>

type TipId = keyof typeof TIPS
const ORDER = Object.keys(TIPS) as TipId[]

export class Tips {
  private since = new Map<TipId, number>() // odkdy situace trvá
  private told = new Map<TipId, { times: number; at: number }>()
  private now: { id: TipId; from: number; text: string } | null = null

  /** Která rada má být právě vidět. Čas je v sekundách hry. */
  update(state: GameState, me: number, goal: GoalId | null, attacked: boolean, time: number): string | null {
    const scene = { state, me, goal, attacked }
    for (const id of ORDER) {
      if (!TIPS[id].applies(scene)) this.since.delete(id)
      else if (!this.since.has(id)) this.since.set(id, time)
    }
    const { now } = this
    // útok je okamžik, ostatní rady zmizí, jakmile přestanou platit
    if (now && (time >= now.from + TIP_SHOWN || (now.id !== 'attacked' && !this.since.has(now.id)))) this.now = null
    const next = ORDER.find((id) => this.isDue(id, time))
    if (next) {
      this.now = { id: next, from: time, text: TIPS[next].text(scene) }
      this.told.set(next, { times: (this.told.get(next)?.times ?? 0) + 1, at: time })
    }
    return this.now?.text ?? null
  }

  private isDue(id: TipId, time: number): boolean {
    const tip: Tip = TIPS[id]
    const since = this.since.get(id)
    if (since === undefined || time - since < tip.after || this.now?.id === id) return false
    const { times, at } = this.told.get(id) ?? { times: 0, at: -Infinity }
    if (times >= MAX_TIMES || time - at < AGAIN) return false
    const last = Math.max(-Infinity, ...[...this.told.values()].map((t) => t.at))
    return !!tip.urgent || (!this.now && time - last > TIP_GAP)
  }
}
