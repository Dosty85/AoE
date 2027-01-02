import { Cost, SIM_HZ, TRAINS } from '@shared/constants'
import { AGE_NEEDS } from '@shared/data/ages'
import { baseOf } from '@shared/data/effects'
import { ALTAR, Gift, OFFERINGS } from '@shared/data/nature'
import { TECHS, TechId } from '@shared/data/techs'
import { Block, buildBlock, costBlock, offeredBuildings, offeredTechs, offeredUnits, researchBlock, trainBlock } from '@shared/sim/availability'
import { bellRings } from '@shared/sim/bell'
import type { SeenSite } from '@shared/sim/legends/sites'
import type { Mood } from '@shared/match'
import { LOT, quote, tradeBlock } from '@shared/sim/market'
import { canBombard } from '@shared/sim/bombard'
import { FORMATIONS, Formation, canForm } from '@shared/sim/formation'
import { STANCES, Stance, hasStance } from '@shared/sim/stance'
import { BuildingKind, Entity, GOODS, GameState, Goods, UnitKind, isGate, isUnit, isWorker } from '@shared/sim/state'
import { visitBlock } from '@shared/sim/visit'
import { buildingDef, techDef, unitDef } from '@shared/sim/stats'
import { ResourceKind } from '@shared/types'
import { describeBlock } from '../ui/blockText'
import { clock } from '../ui/newsText'
import { bonusFacts, mainFacts } from '../ui/facts'
import { AGE_INTO, KIND_TEXT, RESOURCE_OF, TECH_TEXT } from '../ui/names'
import { BUILD_PAGES, OFFER, buildSlot, buildingSlots } from './cardSlots'
import { canHideAnywhere } from './hiding'
import { isBearer } from './offering'
import { isFighter } from './selection'

// Panel příkazů je mřížka 3 × 5. Horní dvě řady patří nabídce (stavby, výcvik, výzkum), spodní rozkazům.
export const CARD_SIZE = 15

type OrderType = 'attackMove' | 'patrol' | 'guard' | 'stop' | 'garrison' | 'ungarrison' | 'demolish' | 'bell' | 'bellOff' | 'attackGround' | 'lock' | 'unlock'

export type CardAction =
  | { type: 'train'; unit: UnitKind }
  | { type: 'build'; kind: BuildingKind }
  | { type: 'research'; buildingId: number; tech: TechId }
  | { type: 'trade'; goods: Goods; buy: boolean }
  | { type: 'offer'; site: number; gift: Gift; by?: number }
  | { type: 'page'; page: number }
  | { type: 'stance'; stance: Stance }
  | { type: 'formation'; formation: Formation }
  | { type: OrderType }

export interface CardItem {
  id: string
  icon: string
  label: string
  short: string // když chybí obrázek, napíše se na tlačítko
  hint: string
  cost: Cost | null
  lack: readonly ResourceKind[] // čeho na to hráč nemá dost
  time: number | null // sekundy
  facts: readonly string[] // čísla do popisku
  badge: string // krátký text přímo na tlačítku
  blocked: string | null // proč to teď nejde
  held?: 'all' | 'some' // co už platí: pro všechny vybrané, nebo jen pro některé
  mouseOnly?: true
  action: CardAction
}

const COST: readonly ResourceKind[] = ['wood', 'food', 'gold', 'stone']
const NOTHING = { cost: null, lack: [], time: null, facts: [], badge: '', blocked: null }

const order = (type: OrderType, label: string, hint: string): CardItem => ({
  ...NOTHING,
  id: type,
  icon: type,
  label,
  short: label,
  hint,
  action: { type },
})

const ATTACK_MOVE = order('attackMove', 'Útok za pochodu', 'Pak klikni na cíl. Cestou napadnou každého nepřítele. Se Shiftem jde přidat další body.')
const PATROL = order('patrol', 'Hlídka', 'Pak klikni na cíl. Budou chodit tam a zpátky a napadnou každého nepřítele. Se Shiftem jde přidat další rozkazy.')
const GUARD = order('guard', 'Doprovod', 'Pak klikni na svou nebo spojencovu jednotku či budovu. Budou se jí držet a pustí se do každého, kdo na ni zaútočí.')
const ATTACK_GROUND = order('attackGround', 'Útok na zem', 'Pak klikni na místo. Stroje na něj budou střílet, dokud nedostanou jiný rozkaz. Kameny zraní i tvoje a spojence.')
const STOP = order('stop', 'Stop', 'Přestanou s tím, co dělají.')
const HIDE = order('garrison', 'Schovat se', 'Pak klikni na vlastní budovu, beranidlo nebo šalinu. Rychleji: Alt a pravý klik.')
const LET_OUT = order('ungarrison', 'Vypustit ven', 'Všichni schovaní vyjdou ven.')
const BELL = order('bell', 'Zvon: do úkrytu', 'Všichni vesničané utečou do Town Center, věží a hradů. Vojáků se netýká.')
const BELL_OFF = order('bellOff', 'Zvon: zpět do práce', 'Poplach skončil. Vesničané vyjdou ven a budou pokračovat, kde přestali.')
const LOCK: CardItem = { ...order('lock', 'Zamknout bránu', 'Neprojde jí nikdo, ani tvoji lidé a spojenci, dokud ji zase neodemkneš. Nepřítel nepozná, že je zamčená.'), mouseOnly: true }
const UNLOCK: CardItem = { ...order('unlock', 'Odemknout bránu', 'Tvoji lidé a spojenci jí zase projdou.'), mouseOnly: true }
const DISBAND = order('demolish', 'Rozpustit', 'Vybrané jednotky zmizí. Cena se nevrací.')
const DEMOLISH = order('demolish', 'Zbořit', 'Budova zmizí. Cena se nevrací, u nedostavěné se vrátí za to, co ještě nestojí.')

const STANCE_TEXT: Record<Stance, { label: string; hint: string }> = {
  aggressive: { label: 'Útočný postoj', hint: 'Vyběhnou za každým nepřítelem v dohledu a pronásledují ho.' },
  defensive: { label: 'Obranný postoj', hint: 'Napadnou, kdo přijde blízko, daleko za ním nejdou a pak se vrátí na své místo.' },
  stand: { label: 'Stát na místě', hint: 'Samy se nepohnou. Bijí jen toho, na koho dosáhnou.' },
  passive: { label: 'Neútočit', hint: 'Samy nezaútočí, ani když je někdo bije.' },
}

function stanceItem(able: Entity[], stance: Stance): CardItem {
  const n = able.filter((e) => e.stance === stance).length
  return {
    ...NOTHING,
    id: `stance:${stance}`,
    icon: `stance:${stance}`,
    ...STANCE_TEXT[stance],
    short: STANCE_TEXT[stance].label,
    facts: [n === able.length ? 'Teď platí.' : n ? `Teď ho má ${n} z ${able.length} vybraných.` : 'Tvůj rozkaz k útoku platí v každém postoji.'],
    ...(n && { held: n === able.length ? 'all' : 'some' }),
    action: { type: 'stance', stance },
  }
}

const FORMATION_TEXT: Record<Exclude<Formation, 'none'>, { label: string; hint: string }> = {
  line: { label: 'Řada', hint: 'Široké řady: odolní vpředu, střelci za nimi, stroje a mniši vzadu.' },
  box: { label: 'Čtverec', hint: 'Odolní po obvodu chrání slabší uvnitř.' },
  staggered: { label: 'Rozestup', hint: 'Řady s mezerami. Kámen z mangonelu jich zasáhne míň.' },
  flank: { label: 'Křídla', hint: 'Dvě stejně silné skupiny s mezerou uprostřed.' },
}

function formationItem(able: Entity[], formation: Exclude<Formation, 'none'>): CardItem {
  const n = able.filter((e) => e.formation === formation).length
  const all = n === able.length
  const loose = able.length > 1 && able.some((e) => e.loose)
  return {
    ...NOTHING,
    id: `formation:${formation}`,
    icon: `formation:${formation}`,
    ...FORMATION_TEXT[formation],
    short: FORMATION_TEXT[formation].label,
    facts: [all ? (loose ? 'Platí, ale jsou rozházení. Klik je srovná, kdo bojuje, přijde po boji.' : 'Teď platí. Dalším klikem ji zrušíš.') : n ? `Teď ji má ${n} z ${able.length} vybraných.` : 'Srovnají se hned a pak v cíli každé cesty.'],
    ...(n && { held: all ? 'all' : 'some' }),
    action: { type: 'formation', formation: all && !loose ? 'none' : formation },
  }
}

const why = (b: Block | null): string | null => b && describeBlock(b)

const priced = (state: GameState, me: number, cost: Cost): Pick<CardItem, 'cost' | 'lack'> => ({
  cost,
  lack: COST.filter((k) => state.players[me][k] < (cost[k] ?? 0)),
})

function buildItem(state: GameState, me: number, kind: BuildingKind): CardItem {
  const def = buildingDef(state.players[me], kind)
  return {
    id: `build:${kind}`,
    icon: kind,
    label: KIND_TEXT[kind].name,
    short: KIND_TEXT[kind].name,
    hint: KIND_TEXT[kind].hint,
    ...priced(state, me, def.cost),
    time: def.time,
    facts: [def.pop ? `Populace +${def.pop}` : mainFacts(def)],
    badge: '',
    blocked: why(buildBlock(state, me, kind)),
    action: { type: 'build', kind },
  }
}

function trainItem(state: GameState, trainer: Entity, unit: UnitKind): CardItem {
  const p = state.players[trainer.owner]
  const def = unitDef(p, unit)
  const bonus = bonusFacts(def)
  return {
    id: `train:${unit}`,
    icon: unit,
    label: KIND_TEXT[unit].name,
    short: KIND_TEXT[unit].name,
    hint: KIND_TEXT[unit].hint,
    ...priced(state, p.id, def.cost),
    time: def.time / buildingDef(p, trainer.kind as BuildingKind).trainSpeed,
    facts: bonus ? [mainFacts(def), bonus] : [mainFacts(def)],
    badge: '',
    blocked: why(trainBlock(state, trainer, unit)),
    action: { type: 'train', unit },
  }
}

/** Které budovy otevřou další věk. */
function ageNeeds(tech: TechId): string[] {
  const { advances } = TECHS[tech]
  if (!advances || advances === 'dark') return []
  const { count, of, instead } = AGE_NEEDS[advances]
  const names = of.map((k) => KIND_TEXT[k].name).join(', ')
  return [`Chce ${count === 2 ? 'dvě různé budovy' : `různých budov: ${count}`} z těchto: ${names}${instead ? `. Nebo stačí ${KIND_TEXT[instead].name}` : ''}.`]
}

function researchItem(state: GameState, lab: Entity, tech: TechId): CardItem {
  const p = state.players[lab.owner]
  const { cost, time, advances, replaces } = techDef(p, tech)
  const better = tech.startsWith('up:') // má obrázek jednotky, kterou dá
  const { name, hint } = TECH_TEXT[tech]
  return {
    id: `research:${tech}`,
    icon: better ? replaces![1] : tech,
    label: advances ? `Postup do ${AGE_INTO[advances]}` : better ? `Vylepšit: ${name}` : name,
    short: name,
    hint,
    ...priced(state, p.id, cost),
    time,
    facts: ageNeeds(tech),
    badge: better ? '▲' : '',
    blocked: why(researchBlock(state, lab, tech)),
    action: { type: 'research', buildingId: lab.id, tech },
  }
}

function tradeItem(state: GameState, me: number, goods: Goods, buy: boolean): CardItem {
  const gold = quote(state, goods, buy)
  return {
    ...NOTHING,
    id: `${buy ? 'buy' : 'sell'}:${goods}`,
    icon: goods,
    short: RESOURCE_OF[goods],
    label: `${buy ? 'Koupit' : 'Prodat'} ${LOT} ${RESOURCE_OF[goods]}`,
    hint: buy
      ? `Zaplatíš ${gold} zlata. Každý nákup cenu zvedne.`
      : `Dostaneš ${gold} zlata. Každý prodej cenu srazí.`,
    ...priced(state, me, buy ? { gold } : { [goods]: LOT }),
    badge: `${buy ? 'koupit' : 'prodat'} ${gold}`,
    blocked: why(tradeBlock(state, me, goods, buy)),
    action: { type: 'trade', goods, buy },
  }
}

const OFFER_TEXT: Record<Gift, { label: string; hint: string }> = {
  food: { label: 'Obětovat jídlo', hint: `Tvoji vesničané budou ${ALTAR.lasts} s těžit a stavět o ${Math.round((ALTAR.work - 1) * 100)}\u00a0% rychleji.` },
  wood: { label: 'Obětovat dřevo', hint: `Tvoje budovy se budou ${ALTAR.lasts} s samy opravovat, ${ALTAR.repair.part * 100}\u00a0% zdraví za ${ALTAR.repair.every} s.` },
  gold: { label: 'Obětovat zlato', hint: `Tvoji lidé a koně se budou ${ALTAR.lasts} s léčit, ${ALTAR.heal.hp} HP za sekundu.` },
}

/** Proč teď oběť nejde. Donese ji i ten, kdo zrovna pracuje. */
function offerBlock(state: GameState, me: number, site: SeenSite, gift: Gift): string | null {
  const block = visitBlock(state, me, site.id, gift)
  if (block === 'closed') return 'Když jsou události jen škodlivé, bůh žádné oběti nepřijímá'
  if (block === 'waiting') return `Další oběť bůh přijme za ${clock(Math.ceil((site.readyAt - state.tick) / SIM_HZ))}`
  if (block === 'poor') return why(costBlock(state.players[me], { [gift]: ALTAR.price[gift] }))
  return state.entities.some((e) => e.owner === me && isBearer(e)) ? null : 'Nemáš vesničana ani mnicha, který by oběť donesl'
}

/** Jak se bůh může tvářit, než hráč zaplatí. */
function wrathFacts({ wrath = 0, closed }: SeenSite, mood: Mood): string[] {
  if (closed) return []
  if (!wrath) return [mood === 'good' ? 'Bůh je tu laskavý, nikdy se nerozhněvá.' : 'Bůh se už nerozhněvá.']
  const grows = wrath < 1 ? [`S každou tvou obětí je o ${ALTAR.wrath.more * 100}\u00a0% vyšší.`] : []
  return [`Šance, že se bůh rozhněvá a pošle obra: ${Math.round(wrath * 100)}\u00a0%.`, ...grows]
}

/** Panel obětiště: co bohovi dát, co za to a jak moc se u toho riskuje. `by` = koho hráč s obětí posílá. */
export function altarCard(state: GameState, me: number, site: SeenSite, by: number | undefined, mood: Mood): (CardItem | null)[] {
  const card: (CardItem | null)[] = Array(CARD_SIZE).fill(null)
  OFFERINGS.forEach((gift, i) => {
    card[i] = {
      ...NOTHING,
      id: `offer:${gift}`,
      icon: gift,
      ...OFFER_TEXT[gift],
      short: OFFER_TEXT[gift].label,
      ...priced(state, me, { [gift]: ALTAR.price[gift] }),
      facts: wrathFacts(site, mood),
      badge: site.wrath ? `hněv ${Math.round(site.wrath * 100)} %` : '',
      blocked: offerBlock(state, me, site, gift),
      action: { type: 'offer', site: site.id, gift, by },
    }
  })
  return card
}

const byQueue = (all: Entity[]): Entity | null => [...all].sort((a, b) => a.queue.length - b.queue.length)[0] ?? null

/** Která z vybraných budov výcvik převezme: hotová s nejkratší frontou, jinak aspoň rozestavěná. */
export function pickTrainer(selection: Entity[], unit: UnitKind): Entity | null {
  const can = selection.filter((e) => !isUnit(e.kind) && TRAINS[e.kind].includes(baseOf(unit)))
  return byQueue(can.filter((e) => e.buildLeft <= 0)) ?? can[0] ?? null
}

/** Rozdělí `n` kusů mezi vybrané budovy tak, aby fronty byly vyrovnané. Vrací id budovy pro každý kus. */
export function trainPlan(selection: Entity[], unit: UnitKind, n: number): number[] {
  const first = pickTrainer(selection, unit)
  if (!first) return []
  const load = selection
    .filter((e) => !isUnit(e.kind) && TRAINS[e.kind].includes(baseOf(unit)) && e.buildLeft <= 0)
    .map((e) => ({ id: e.id, n: e.queue.length }))
  if (!load.length) load.push({ id: first.id, n: 0 })
  return Array.from({ length: n }, () => {
    const free = load.reduce((a, b) => (b.n < a.n ? b : a))
    free.n++
    return free.id
  })
}

export const gatesIn = (selection: Entity[]): Entity[] => selection.filter((e) => isGate(e) && e.buildLeft <= 0)

type Card = (CardItem | null)[]

/** Rozkazy mají ve spodní řadě pevná místa, ať je vybraný kdokoli. Postoje a doprovod mají vojáci v horní, formace a útok na zem v prostřední, tam jiní stavby nebo výcvik. Hlídka má místo listování stavbami, to potřebují jen vesničané. */
const AT = { stance: 0, guard: 4, formation: OFFER / 2, attackGround: OFFER - 1, attackMove: OFFER, bell: OFFER, lock: OFFER, stop: OFFER + 1, hide: OFFER + 2, page: OFFER + 3, patrol: OFFER + 3, demolish: OFFER + 4 }

function unitCard(state: GameState, me: number, selection: Entity[], page: number): Card {
  const card: Card = Array(CARD_SIZE).fill(null)
  const builds = selection.some(isWorker)
  if (builds) {
    const now = page % BUILD_PAGES.length
    for (const kind of offeredBuildings(state, me)) {
      const slot = buildSlot(baseOf(kind))
      if (slot.page === now) card[slot.at] = buildItem(state, me, kind)
    }
    const next = (now + 1) % BUILD_PAGES.length
    card[AT.page] = {
      ...NOTHING,
      id: 'page',
      icon: 'page',
      label: BUILD_PAGES[next].name,
      short: BUILD_PAGES[next].name,
      badge: BUILD_PAGES[next].short,
      hint: `Teď vidíš: ${BUILD_PAGES[now].name.toLowerCase()}.`,
      action: { type: 'page', page: next },
    }
  }
  if (selection.some((e) => isFighter(e.kind))) {
    card[AT.attackMove] = ATTACK_MOVE
    // horní řady patří stavbám, když je ve výběru i vesničan
    if (!builds) {
      card[AT.patrol] = PATROL
      const able = selection.filter((e) => hasStance(e.kind))
      STANCES.forEach((stance, i) => (card[AT.stance + i] = stanceItem(able, stance)))
      card[AT.guard] = GUARD
      const troops = selection.filter((e) => canForm(e.kind))
      if (troops.length) FORMATIONS.forEach((f, i) => f !== 'none' && (card[AT.formation + i - 1] = formationItem(troops, f)))
      if (selection.some((e) => canBombard(e.kind))) card[AT.attackGround] = ATTACK_GROUND
    }
  }
  card[AT.stop] = STOP
  if (selection.some((e) => e.garrison.length)) card[AT.hide] = LET_OUT
  else if (selection.some(canHideAnywhere)) card[AT.hide] = HIDE
  card[AT.demolish] = DISBAND
  return card
}

function buildingCard(state: GameState, me: number, selection: Entity[]): Card {
  const card: Card = Array(CARD_SIZE).fill(null)
  // panel patří druhu první budovy, ostatní druhy mají jiná pole
  const same = selection.filter((e) => e.kind === selection[0].kind)
  const lead = byQueue(same.filter((e) => e.buildLeft <= 0)) ?? same[0]
  const kind = lead.kind as BuildingKind
  const slots = buildingSlots(kind, state.players[me].civ)
  for (const u of offeredUnits(state, lead)) card[slots.units.get(baseOf(u))!] = trainItem(state, lead, u)
  for (const t of offeredTechs(state, lead)) card[slots.techs.get(t)!] = researchItem(state, lead, t)
  if (kind === 'market') {
    GOODS.forEach((g, i) => {
      card[i] = tradeItem(state, me, g, true)
      card[OFFER / 2 + i] = tradeItem(state, me, g, false)
    })
  }
  if (selection.some((e) => e.garrison.length)) card[AT.hide] = LET_OUT
  if (kind === 'townCenter' && lead.buildLeft <= 0) card[AT.bell] = bellRings(state, me) ? BELL_OFF : BELL
  if (isGate(lead) && lead.buildLeft <= 0) card[AT.lock] = gatesIn(selection).every((e) => e.locked) ? UNLOCK : LOCK
  card[AT.demolish] = DEMOLISH
  return card
}

/** Co jde s výběrem dělat. Co národ nemá, v panelu není, co teď jen nejde, má napsaný důvod. */
export function commandCard(state: GameState, me: number, selection: Entity[], page: number): Card {
  if (!selection.length) return Array(CARD_SIZE).fill(null)
  return isUnit(selection[0].kind) ? unitCard(state, me, selection, page) : buildingCard(state, me, selection)
}
