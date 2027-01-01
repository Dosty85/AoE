import type { SoundName } from './bank'

/** Skupina má vlastní strop hlasů, aby jedna činnost nepřehlušila ostatní. */
export type Group = 'step' | 'work' | 'fight' | 'shot' | 'big' | 'place' | 'ui' | 'alert'

export interface Rule {
  vol: number // hlasitost vůči ostatním, samotné nahrávky jsou srovnané
  prio: number // při plném počtu hlasů vyhraje vyšší
  max: number // kolik jich smí znít najednou
  gap: number // nejkratší odstup dvou stejných v sekundách
  late: number // o kolik se smí zpozdit, aby odstup dodržel; víc = vynechá se
  group: Group
}

export const GROUP_MAX: Record<Group, number> = { step: 5, work: 7, fight: 9, shot: 8, big: 5, place: 4, ui: 4, alert: 3 }

const rule = (group: Group, vol: number, prio: number, max: number, gap: number, late = 0): Rule => ({ group, vol, prio, max, gap, late })
const step = (vol: number, max = 3): Rule => rule('step', vol, 1, max, 0.13, 0.15)
const work = (vol: number, max: number): Rule => rule('work', vol, 2, max, 0.09, 0.2)
const blow = (vol: number, max = 4): Rule => rule('fight', vol, 3, max, 0.085, 0.3)
const shot = (vol: number, max = 3): Rule => rule('shot', vol, 3, max, 0.085, 0.2)
const heavy = (vol: number, max = 3): Rule => rule('big', vol, 5, max, 0.16, 0.3)
const fall = (vol: number): Rule => rule('big', vol, 5, 2, 0.35)
const reply = rule('ui', 0.6, 7, 2, 0.12)
const house = rule('ui', 0.5, 7, 1, 0.12)
const ui = rule('ui', 0.5, 8, 2, 0.05)
const own = rule('place', 0.6, 6, 2, 0.2)
const call = rule('work', 0.35, 1, 1, 2) // zvíře samo od sebe
const hurt = rule('fight', 0.45, 3, 2, 0.6)
const fallen = rule('fight', 0.6, 4, 2, 0.25, 0.3)
const warn = rule('fight', 0.8, 6, 1, 2.5) // smečka zavrčí jednou
const news = (vol: number): Rule => rule('alert', vol, 9, 1, 3)
const age = rule('alert', 0.9, 10, 1, 3)
/** Smyčky a nástroje nejdou přes hlasy, hlasitost si řídí krajina a hudba. */
const apart = rule('ui', 1, 1, 1, 0)

export const MIX: Record<SoundName, Rule> = {
  click: ui,
  chat: rule('alert', 1, 11, 1, 0.3),
  denied: rule('ui', 0.6, 8, 1, 0.15),
  horn: rule('alert', 0.8, 9, 1, 20),
  victory: rule('alert', 1, 10, 1, 5),
  defeat: rule('alert', 1, 10, 1, 5),

  select_villager: reply,
  select_soldier: reply,
  select_archer: reply,
  select_horse: reply,
  select_camel: reply,
  select_siege: reply,
  select_gun: reply,
  select_monk: reply,
  select_ship: reply,
  order_move: reply,
  order_gather: reply,
  order_attack: reply,
  order_ride: reply,
  order_roll: reply,
  order_monk: reply,
  order_sail: reply,

  order_stance: reply,
  select_sheep: reply,
  select_turkey: reply,

  select_hall: house,
  select_farm: house,
  select_mill: house,
  select_wood: house,
  select_mine: house,
  select_barracks: house,
  select_range: house,
  select_stable: house,
  select_smith: house,
  select_market: house,
  select_tower: house,
  select_wall: house,
  select_palisade: house,
  select_castle: house,
  select_church: house,
  select_school: house,
  select_workshop: house,
  select_dock: house,
  select_clock: house,
  select_wonder: house,

  hooves: step(0.3, 4),
  wheels: step(0.3),
  tram_roll: step(0.3),
  golem_step: step(0.5),

  chop: work(0.45, 4),
  mine_stone: work(0.35, 3),
  mine_gold: work(0.3, 3),
  berries: work(0.2, 2),
  farm: work(0.25, 3),
  hammer: work(0.4, 3),
  repair: work(0.35, 3),
  fish_cast: work(0.3, 2),
  fish_haul: work(0.25, 2),
  tree_fall: rule('work', 0.55, 4, 2, 0.4),
  deliver: rule('work', 0.4, 4, 2, 0.15),

  place: rule('place', 0.7, 6, 2, 0.1),
  built: rule('place', 0.7, 6, 2, 0.2),
  door: rule('place', 0.45, 4, 2, 0.25),
  gate_open: rule('place', 0.45, 4, 2, 0.6),
  gate_close: rule('place', 0.45, 4, 2, 0.6),
  coins: rule('place', 0.5, 6, 2, 0.1),
  trained_villager: own,
  trained_soldier: own,
  trained_archer: own,
  trained_horse: own,
  trained_siege: own,
  trained_monk: own,
  golem_wake: own,
  research: rule('place', 0.7, 7, 1, 0.5),
  trdelnik: rule('place', 0.7, 7, 1, 3),

  sword: blow(0.7),
  sword_shield: blow(0.65),
  sword_flesh: blow(0.6),
  spear: blow(0.6),
  punch: blow(0.5),
  hit_wood: blow(0.6),
  hit_stone: blow(0.45),
  fire: blow(0.5, 2),
  dragon_bite: blow(0.8, 2),
  dragon_growl: rule('fight', 0.7, 6, 1, 1),
  dragon_roar: rule('big', 0.9, 7, 1, 1),
  golem_hit: heavy(0.8),
  tram_hit: heavy(0.7),
  tram_bell: rule('fight', 0.65, 6, 2, 0.5),
  chant_heal: rule('fight', 0.4, 4, 2, 3.5),
  chant_convert: rule('fight', 0.7, 6, 1, 3.2),
  converted: rule('big', 0.8, 7, 1, 0.5),
  converted_lost: rule('big', 0.8, 8, 1, 0.5),

  sheep: call,
  turkey: call,
  deer: call,
  boar: call,
  wolf: call,
  sheep_hurt: hurt,
  turkey_hurt: hurt,
  deer_hurt: hurt,
  boar_hurt: hurt,
  wolf_hurt: hurt,
  sheep_die: fallen,
  turkey_die: fallen,
  deer_die: fallen,
  boar_die: fallen,
  wolf_die: fallen,
  boar_attack: warn,
  wolf_attack: warn,

  arrow_shot: shot(0.55, 4),
  crossbow: shot(0.55),
  javelin: shot(0.5),
  axe_throw: shot(0.5),
  bolt_shot: shot(0.65),
  gun: shot(0.8, 4),
  arrow_hit: shot(0.5),
  arrow_flesh: shot(0.5),
  arrow_stone: shot(0.35),
  arrow_ground: shot(0.35, 2),
  axe_hit: shot(0.55),
  mangonel: heavy(0.75),
  trebuchet: heavy(0.85, 2),
  cannon: heavy(0.95),
  stone_hit: heavy(0.75),
  boulder_hit: heavy(0.9, 2),
  cannon_hit: heavy(0.8),
  splash: heavy(0.5, 2),
  ram_wood: heavy(0.75),
  ram_gate: heavy(0.85, 2),
  ram_stone: heavy(0.75),

  death: rule('fight', 0.7, 4, 3, 0.1, 0.3),
  death_horse: rule('fight', 0.7, 4, 2, 0.25, 0.3),
  death_siege: rule('big', 0.8, 5, 2, 0.25, 0.3),
  death_tram: rule('big', 0.8, 6, 1, 0.3),
  ship_sink: fall(0.8),
  collapse_small: fall(0.75),
  collapse: fall(0.9),
  collapse_stone: fall(0.85),
  collapse_big: rule('big', 1, 8, 1, 0.5),

  age_feudal: age,
  age_castle: age,
  age_imperial: age,
  age_foe: news(0.6),
  town_bell: news(0.85),
  town_bell_clear: news(0.65),
  relic_pickup: rule('place', 0.6, 7, 1, 0.5),
  relic_placed: rule('place', 0.75, 7, 1, 0.5),
  bells_brno: news(0.8),
  orloj: news(0.75),
  marble: news(0.6),
  marble_taken: news(0.7),
  bounty: news(0.75),
  migrants: news(0.65),
  derby: news(0.8),
  wonder: news(0.95),
  wonder_lost: news(0.95),
  ally_offer: news(0.8),
  ally: news(0.8),
  ally_declined: news(0.7),
  ally_ending: news(0.85),
  war: news(1),
  player_out: news(0.7),
  knock: news(0.7),

  omen: news(0.8),
  howl: news(0.75),
  snore: rule('place', 0.6, 2, 1, 2),
  pipe: rule('place', 0.6, 2, 1, 2),
  thunder: rule('big', 0.95, 7, 2, 0.4),
  rumble: rule('big', 0.4, 5, 1, 2),

  bird: rule('work', 0.25, 1, 2, 0.5),
  jungle_bird: rule('work', 0.25, 1, 2, 0.5),
  wind: apart,
  waves: apart,
  crickets: apart,
  jungle: apart,
  din: apart,
  rain: apart,
  lute_bass: apart,
  lute_low: apart,
  lute_mid: apart,
  lute_high: apart,
  flute_low: apart,
  flute_high: apart,
  strings_low: apart,
  strings_mid: apart,
  strings_high: apart,
  fiddle_low: apart,
  fiddle_high: apart,
  shawm_low: apart,
  shawm_high: apart,
  brass: apart,
  tabor: apart,
  war_drum: apart,
  shaker: apart,
}

/** Rozhraní zní vždycky stejně, svět se s každým zvukem trochu mění. */
export const steady = (name: SoundName): boolean => MIX[name].group === 'ui' || MIX[name].group === 'alert'

/** Poplach a vzkazy mají vlastní posuvník v nastavení. Znělky věků a konec zápasu patří ke hře. */
export const isAlert = (name: SoundName): boolean => name === 'chat' || (MIX[name].group === 'alert' && MIX[name].prio < 10)
