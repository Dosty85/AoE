import type { SoundName } from './bank'

export interface Rule {
  vol: number // hlasitost vůči ostatním, samotné nahrávky jsou srovnané
  prio: number // při plném počtu hlasů vyhraje vyšší
  max: number // kolik jich smí znít najednou
  gap: number // nejkratší odstup dvou stejných v sekundách
  late: number // o kolik se smí zpozdit, aby odstup dodržel; víc = vynechá se
}

const rule = (vol: number, prio: number, max: number, gap: number, late = 0): Rule => ({ vol, prio, max, gap, late })
const work = (vol: number, max: number): Rule => rule(vol, 2, max, 0.09, 0.2)
const reply = rule(0.6, 7, 2, 0.12)
const ui = rule(0.5, 8, 2, 0.05)
/** Smyčky a nástroje nejdou přes hlasy, hlasitost si řídí ambient a hudba. */
const own = rule(1, 1, 1, 0)

export const MIX: Record<SoundName, Rule> = {
  select_villager: reply,
  select_soldier: reply,
  order_move: reply,
  order_gather: reply,
  order_attack: reply,
  chop: work(0.45, 4),
  mine_stone: work(0.35, 3),
  mine_gold: work(0.3, 3),
  berries: work(0.2, 2),
  hammer: work(0.4, 3),
  tree_fall: rule(0.55, 4, 2, 0.4),
  deliver: rule(0.4, 4, 2, 0.15),
  place: rule(0.7, 6, 2, 0.1),
  built: rule(0.7, 6, 2, 0.2),
  trained_villager: rule(0.6, 6, 2, 0.2),
  trained_soldier: rule(0.6, 6, 2, 0.2),
  sword: rule(0.7, 3, 5, 0.075, 0.3),
  arrow_shot: rule(0.55, 3, 3, 0.08, 0.2),
  arrow_hit: rule(0.55, 3, 3, 0.08, 0.2),
  death: rule(0.7, 4, 4, 0.1, 0.3),
  collapse: rule(0.9, 5, 2, 0.4),
  horn: rule(0.8, 9, 1, 20),
  denied: rule(0.6, 8, 1, 0.15),
  click: ui,
  chat: ui,
  victory: rule(1, 10, 1, 5),
  defeat: rule(1, 10, 1, 5),
  bird: rule(0.25, 1, 2, 0.5),
  jungle_bird: rule(0.25, 1, 2, 0.5),
  lute_low: own,
  lute_mid: own,
  lute_high: own,
  flute_low: own,
  flute_high: own,
  tabor: own,
  wind: own,
  waves: own,
  crickets: own,
  jungle: own,
  drone: own,
}
