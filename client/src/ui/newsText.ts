import { AGE_NAME } from '@shared/data/ages'
import { MatchSettings } from '@shared/match'
import { hostile } from '@shared/sim/diplomacy'
import { GameState, News, NewsKind } from '@shared/sim/state'
import { ResourceKind } from '@shared/types'
import { playerName } from './players'

export interface NewsLine {
  text: string
  alarm: boolean // týká se mě a nic příjemného
}

const GOODS: Record<ResourceKind, string> = { wood: 'dřeva', food: 'jídla', gold: 'zlata', stone: 'kamene' }
/** Události jednoho národa. Soupeře nezajímají a prozradily by mu, co kde stojí. */
const PRIVATE: readonly NewsKind[] = ['apostles', 'marble', 'marbleTaken', 'bounty', 'migrants', 'bells']

/** Věta o události očima hráče `me`, null = nemá o ní vědět. */
export function newsText(state: GameState, settings: MatchSettings | null, me: number, n: News): NewsLine | null {
  const mine = n.player === me
  const forMe = mine || n.other === me
  if (n.to ? !n.to.includes(me) : PRIVATE.includes(n.kind) && !mine) return null
  const who = playerName(settings, n.player)
  const other = n.other === undefined ? '' : playerName(settings, n.other)
  const say = (text: string, alarm = false): NewsLine => ({ text, alarm })
  switch (n.kind) {
    case 'offer':
      return say(mine ? `Nabízíš spojenectví: ${other}.` : `${who} ti nabízí spojenectví.`)
    case 'declined':
      return say(mine ? `Odmítáš nabídku: ${other}.` : `${who} spojenectví nechce.`)
    case 'expired':
      return say(`${who} na tvoji nabídku neodpovídá.`)
    case 'ally':
      return say(`${who} a ${other} jsou spojenci.`)
    case 'ending':
      return say(`${who} ruší spojenectví, druhá strana: ${other}. Válka za 45 s.`, forMe && !mine)
    case 'dissolved':
      return say(`Vyhrát může jen jeden. ${who} a ${other} budou za 45 s ve válce.`, forMe)
    case 'war':
      return say(`${who} a ${other} jsou ve válce.`, forMe)
    case 'out':
      return say(mine ? 'Tvoje město padlo.' : `${who} končí, město padlo.`, mine)
    case 'resigned':
      return say(mine ? 'Vzdáváš se.' : `${who} se vzdává.`)
    case 'gift':
      return say(mine ? `Posíláš ${n.amount} ${GOODS[n.goods!]}: ${other}.` : `${who} ti posílá ${n.amount} ${GOODS[n.goods!]}.`)
    case 'age':
      return say(`${who}: ${AGE_NAME[state.players[n.player].age]}.`)
    case 'wonder':
      return say(mine ? 'Tvůj div světa stojí. Teď ho ubraň.' : `${who} má div světa.`, hostile(state, me, n.player))
    case 'wonderLost':
      return say(mine ? 'Tvůj div světa padl.' : `${who} přichází o div světa.`, mine)
    case 'derby':
      return say('Derby. Hosté ať parkují na okraji.')
    case 'bells':
      return say('Zvony zvoní, práce jde rychleji.')
    case 'apostles':
      return say('Na orloji vyšli apoštolové.')
    case 'marble':
      return say('U orloje se kutálí zlatá kulička. Seber ji dřív než soupeř.')
    case 'marbleTaken':
      return say('Kulička je tvoje.')
    case 'bounty':
      return say('Odměna za zbořenou památku odvěkého soupeře.')
    case 'migrants':
      return say('Do města se přistěhovali noví vesničané.')
  }
}
