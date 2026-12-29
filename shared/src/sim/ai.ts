import { MatchSettings } from '../match'
import { proposeTreaty } from './botDiplomacy'
import { applyCommand } from './commands'
import { GameState } from './state'
import type { Command } from './step'
import { defend, guards, help, launch, leadWaves, muster, threats } from './ai/army'
import { patrol, seaScout } from './ai/fleet'
import { fish } from './ai/harbor'
import { leadVoyage } from './ai/landing'
import { assignWorkers } from './ai/economy'
import { wishes } from './ai/plan'
import { barter, spend, tendBuildings } from './ai/production'
import { comeBack, dodge, mend, shoo } from './ai/nature'
import { fendOff } from './ai/giant'
import { fetchGifts } from './ai/gifts'
import { clearDen, seekLair, stepAside, tiptoe } from './ai/legends'
import { fetchRelics } from './ai/relics'
import { scout } from './ai/scout'
import { shelter } from './ai/shelter'
import { bless, noteAttack } from './ai/support'
import { huntBoar } from './ai/hunting'
import { protectWorkers } from './ai/villagers'
import { PROFILES, temperOf } from './ai/profile'
import { View, look } from './ai/view'

/** Rozhodnutí se dělí na tři díly, ať se práce rozloží do různých kroků. */
const PARTS: readonly ((v: View) => void)[] = [fight, build, work]

/**
 * Odehraje tah všech počítačových soupeřů. Volá se před každým krokem, lokálně i na serveru.
 * Hrají stejnými příkazy jako člověk, `send` jde vyměnit kvůli testům.
 */
export function runBots(state: GameState, settings: MatchSettings, send: (cmd: Command, player: number) => void = (c) => applyCommand(state, c)): void {
  if (state.over) return
  settings.players.forEach(({ bot }, me) => {
    if (!bot || !state.players[me] || state.players[me].out) return
    const { think } = PROFILES[bot]
    const at = (state.tick + me * 3) % think
    const part = PARTS.findIndex((_, i) => at === Math.floor((i * think) / PARTS.length))
    if (part < 0) return
    if (part === 0 && PROFILES[bot].help) proposeTreaty(state, settings, me, (c) => send(c, me))
    const nature = (settings.nature ?? 'off') !== 'off' || !!settings.legends
    const v = look(state, me, bot, (c) => send(c, me), temperOf(settings.seed, me, bot), settings.mapType, nature)
    if (settings.legends) v.send = tiptoe(v)
    comeBack(v)
    stepAside(v)
    PARTS[part](v)
  })
}

function fight(v: View): void {
  const foes = threats(v)
  scout(v)
  seaScout(v)
  dodge(v)
  fetchGifts(v, foes)
  shelter(v)
  protectWorkers(v, foes)
  noteAttack(v, foes)
  defend(v, foes)
  fendOff(v, foes)
  shoo(v)
  bless(v)
  fetchRelics(v)
  leadVoyage(v)
  leadWaves(v)
  patrol(v)
  // pár otravů u základny útok nezdrží, obr ano
  if (!foes.some((f) => f.kind === 'giant') && foes.length * 4 <= guards(v).length) launch(v)
  seekLair(v, foes)
  if (foes.length) return
  help(v)
  muster(v)
  huntBoar(v)
}

function build(v: View): void {
  mend(v)
  tendBuildings(v)
  barter(v)
  spend(v, wishes(v), threats(v).length > 0)
}

function work(v: View): void {
  clearDen(v)
  assignWorkers(v, wishes(v))
  fish(v)
}
