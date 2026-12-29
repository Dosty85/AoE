import { SIM_HZ } from '../constants'
import { MatchSettings } from '../match'
import { UNITS } from '../data/units'
import { remembered, usualArmy } from './ai/recall'
import { FIGHTERS, isCenter, total } from './ai/roles'
import { OFFER_LASTS, hostile, negotiate, pactOf, wouldEnd } from './diplomacy'
import { knownTo } from './sight'
import { Entity, GameState, defOf } from './state'

// Jak počítač odpovídá na nabídky spojenectví. Je to schválně krátké a průhledné, ať hráč pozná proč.

const STRANGER = 180 // s od začátku, kdy ještě nikoho nezná
const WAIT = [2, 5] as const // s, než odpoví

interface Force {
  army: number // co stálo vojsko
  men: number
  rest: number // vesničané a budovy za čtvrtinu
  center: boolean
}

function weigh(all: readonly Entity[], player: number): Force {
  const out: Force = { army: 0, men: 0, rest: 0, center: false }
  for (const e of all.flatMap((o) => (o.garrison.length ? [o, ...o.garrison] : [o]))) {
    if (e.owner !== player || e.buildLeft > 0 || e.hp <= 0) continue
    const { cost, classes } = defOf(e.kind)
    const price = total(cost)
    if (classes.includes('villager') || classes.includes('building')) out.rest += price / 4
    else {
      out.army += price
      out.men++
    }
    out.center ||= isCenter(e.kind)
  }
  return out
}

/**
 * Síla hráče očima počítače `me`: kolik stálo jeho vojsko, ostatní lidé a budovy za čtvrtinu. Svoji zná celou. U cizího
 * počítá, co vidí a pamatuje si, a zbytek odhadne: vojsko obvyklé pro tu dobu a zázemí, které ještě neviděl, jako svoje.
 */
export function strengthOf(state: GameState, me: number, player: number): number {
  const own = weigh(state.entities, me)
  if (player === me) return own.army + own.rest
  const seen = knownTo(state, me)
  // schované v budovách zvenku vidět nejsou
  const known = weigh([...seen, ...remembered(state, me, seen)].map((e) => (e.garrison.length ? { ...e, garrison: [] } : e)), player)
  const missing = Math.max(0, usualArmy(state) - known.men)
  const hidden = usualArmy(state) > 0 && !known.center
  return known.army + missing * total(UNITS[FIGHTERS[0]].cost) + (hidden ? Math.max(known.rest, own.rest) : known.rest)
}

/**
 * Přijme počítač `me` nabídku od `from`?
 * 1. První tři minuty nikoho nezná. 2. Kdo s ním spojenectví zrušil, má smůlu do konce zápasu.
 * 3. Smír jen když má pod polovinu soupeřovy síly. 4. Koho dvojnásobně převyšuje, s tím se nespojí.
 * 5. Dva počítače se nespojí proti jedinému člověku. 6. Jinak chce společného nepřítele, který je silnější než on sám.
 */
export function wantsTreaty(state: GameState, settings: MatchSettings, me: number, from: number): boolean {
  if (state.tick < STRANGER * SIM_HZ || pactOf(state, me, from)?.broke === from) return false
  const [mine, theirs] = [strengthOf(state, me, me), strengthOf(state, me, from)]
  if (wouldEnd(state, me, from)) return mine < theirs / 2
  if (mine > theirs * 2) return false
  const bot = (id: number): boolean => !!settings.players[id]?.bot
  const others = state.players.filter((p) => !p.out && p.id !== me && p.id !== from)
  if (bot(from) && others.filter((p) => !bot(p.id)).length === 1) return false
  return others.some((p) => hostile(state, me, p.id) && hostile(state, from, p.id) && strengthOf(state, me, p.id) >= mine)
}

/** Vyřídí nabídky, které čekají na počítače. Volá se před každým krokem vedle `runBots`. */
export function answerOffers(state: GameState, settings: MatchSettings): void {
  for (const { from, to, until, refused } of [...state.offers]) {
    if (refused || !settings.players[to]?.bot) continue
    const made = until - OFFER_LASTS * SIM_HZ
    const wait = WAIT[0] * SIM_HZ + ((made * 7 + from * 13 + to * 29) % ((WAIT[1] - WAIT[0]) * SIM_HZ))
    if (state.tick !== made + wait) continue
    negotiate(state, { type: 'diplomacy', player: to, to: from, act: wantsTreaty(state, settings, to, from) ? 'accept' : 'decline' })
  }
}
