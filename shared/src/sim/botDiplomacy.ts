import { SIM_HZ } from '../constants'
import { MatchSettings } from '../match'
import { OFFER_LASTS, hostile, negotiate, pactOf, wouldEnd } from './diplomacy'
import { GameState, defOf } from './state'

// Jak počítač odpovídá na nabídky spojenectví. Je to schválně krátké a průhledné, ať hráč pozná proč.

const STRANGER = 180 // s od začátku, kdy ještě nikoho nezná
const WAIT = [2, 5] as const // s, než odpoví

/** Síla hráče: kolik stálo jeho vojsko, ostatní lidé a budovy za čtvrtinu. */
export function strengthOf(state: GameState, player: number): number {
  let sum = 0
  for (const e of state.entities.flatMap((o) => (o.garrison.length ? [o, ...o.garrison] : [o]))) {
    if (e.owner !== player || e.buildLeft > 0) continue
    const { cost, classes } = defOf(e.kind)
    const price = Object.values(cost).reduce((a, b) => a + b, 0)
    sum += classes.includes('villager') || classes.includes('building') ? price / 4 : price
  }
  return sum
}

/**
 * Přijme počítač `me` nabídku od `from`?
 * 1. První tři minuty nikoho nezná. 2. Kdo s ním spojenectví zrušil, má smůlu do konce zápasu.
 * 3. Smír jen když má pod polovinu soupeřovy síly. 4. Koho dvojnásobně převyšuje, s tím se nespojí.
 * 5. Dva počítače se nespojí proti jedinému člověku. 6. Jinak chce společného nepřítele, který je silnější než on sám.
 */
export function wantsTreaty(state: GameState, settings: MatchSettings, me: number, from: number): boolean {
  if (state.tick < STRANGER * SIM_HZ || pactOf(state, me, from)?.broke === from) return false
  const [mine, theirs] = [strengthOf(state, me), strengthOf(state, from)]
  if (wouldEnd(state, me, from)) return mine < theirs / 2
  if (mine > theirs * 2) return false
  const bot = (id: number): boolean => !!settings.players[id]?.bot
  const others = state.players.filter((p) => !p.out && p.id !== me && p.id !== from)
  if (bot(from) && others.filter((p) => !bot(p.id)).length === 1) return false
  return others.some((p) => hostile(state, me, p.id) && hostile(state, from, p.id) && strengthOf(state, p.id) >= mine)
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
