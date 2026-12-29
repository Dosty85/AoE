import { Cost } from '@shared/constants'
import { AGE_NEEDS, reached } from '@shared/data/ages'
import { TECHS, TechId } from '@shared/data/techs'
import { ageBuildingsLeft, costBlock } from '@shared/sim/availability'
import { hostile } from '@shared/sim/diplomacy'
import { BuildingKind, Entity, EntityKind, GameState, UnitKind, buildProgress, entityById, footprintDist, isAnimal, isUnit } from '@shared/sim/state'
import { buildingDef, currentKind, techDef, unitDef } from '@shared/sim/stats'
import { ResourceKind } from '@shared/types'
import { buildSlot, buildingSlots, OFFER } from '../input/cardSlots'
import type { CardItem } from '../input/commandCard'
import { crewOf, isFighter } from '../input/selection'
import { KIND_TEXT, RESOURCE_OF } from '../ui/names'
import { NOTHING, Hint, build, lead, nearFoe, nearResource, sheepNear, townOf, train } from './pointer'

// Cíle pro první zápas. Všechno se pozná ze stavu, který hráč zná, takže kdo je napřed, hotové přeskočí.
// Ceny, klávesy a jména se berou z tabulek, ať texty nikdy nelžou.

export interface GuideContext {
  state: GameState
  me: number
  /** Klávesa pole v panelu, prázdná když žádnou nemá. */
  key(slot: number): string
}

/** Co má hráč před sebou, podle toho se pozná, kam ukázat. */
export interface Look {
  state: GameState
  me: number
  selection: readonly Entity[]
  card: readonly (CardItem | null)[]
  active: string | null // příkaz, který čeká na klik do mapy
}

export interface Goal {
  title: string
  text(c: GuideContext): string
  done(state: GameState, me: number): boolean
  /** Jak daleko cíl je, třeba „4 z 10“. */
  progress?(state: GameState, me: number): string | null
  /** Na co musí být suroviny. Dokud nejsou, průvodce řekne, kolik chybí. */
  cost?(state: GameState, me: number): Cost | null
  /** Kdy už splněný cíl zase neplatí. Bez toho platí napořád. */
  lost?(state: GameState, me: number): boolean
  look(l: Look): Hint
}

const TRAIN_FIRST = 6
const WOODCUTTERS = 4
const VILLAGERS = 10
const MINERS = 3
const FIRST_ARMY = 5
const WORKERS = 20
const ARMY = 25
const FARMS = 8
const RAID = 10 // kolik vojáků u soupeře už je útok
const RAID_NEAR = 10 // dlaždic od jeho Town Center
const PAGE = OFFER + 3 // pole, které listuje stavbami

const mine = (state: GameState, me: number, kind: EntityKind): Entity[] => state.entities.filter((e) => e.owner === me && e.kind === kind)
const standing = (state: GameState, me: number, kind: BuildingKind): number => mine(state, me, kind).filter((e) => e.buildLeft <= 0).length
const queued = (state: GameState, me: number, fits: (k: EntityKind | TechId) => boolean): number =>
  state.entities.reduce((n, e) => n + (e.owner === me ? e.queue.filter((q) => fits(q.kind)).length : 0), 0)
const villagers = (state: GameState, me: number): number => mine(state, me, 'villager').length
const fighters = (state: GameState, me: number): Entity[] => state.entities.filter((e) => e.owner === me && isFighter(e.kind))
const foeBuildings = (state: GameState, me: number): Entity[] => state.entities.filter((e) => e.owner >= 0 && !isUnit(e.kind) && hostile(state, me, e.owner))

const outOf = (n: number, need: number): string => `${Math.min(n, need)} z ${need}`
/** „100 dřeva a 20 zlata“ */
export const price = (cost: Cost): string => (Object.entries(cost) as [ResourceKind, number][]).map(([k, n]) => `${n} ${RESOURCE_OF[k]}`).join(' a ')

const press = (key: string): string => (key ? ` (klávesa ${key})` : '')
const buildKey = (c: GuideContext, kind: BuildingKind): string => press(c.key(buildSlot(kind).at))
const unitKey = (c: GuideContext, at: BuildingKind, unit: UnitKind): string => press(c.key(buildingSlots(at, c.state.players[c.me].civ).units.get(unit)!))
const techKey = (c: GuideContext, at: BuildingKind, tech: TechId): string => press(c.key(buildingSlots(at, c.state.players[c.me].civ).techs.get(tech)!))
const buildPrice = ({ state, me }: GuideContext, kind: BuildingKind): string => price(buildingDef(state.players[me], kind).cost)
const unitPrice = ({ state, me }: GuideContext, unit: UnitKind): string => {
  const p = state.players[me]
  return price(unitDef(p, currentKind(p, unit)).cost)
}

/** Cíl „postav budovu“: cena, postup stavby i ukazování jsou u všech stejné. */
const site = (kind: BuildingKind, place: (l: Look) => Hint['mark'], have = 1): Pick<Goal, 'done' | 'progress' | 'cost' | 'look'> => ({
  done: (state, me) => standing(state, me, kind) >= have,
  progress: (state, me) => {
    const b = mine(state, me, kind).find((e) => e.buildLeft > 0)
    return b ? `hotovo ${Math.floor(buildProgress(b) * 100)} %` : null
  },
  cost: (state, me) => (mine(state, me, kind).some((e) => e.buildLeft > 0) ? null : buildingDef(state.players[me], kind).cost),
  look: (l) => build(l, kind, place(l)),
})

/** Cíl „pošli lidi těžit“. */
const crew = (kind: ResourceKind, need: number): Pick<Goal, 'done' | 'progress'> => ({
  done: (state, me) => crewOf(state, me)[kind] >= need,
  progress: (state, me) => outOf(crewOf(state, me)[kind], need),
})

/** Cíl „měj tolik vesničanů“. Kdo je ve frontě, na toho se jen čeká. */
const workers = (need: number): Pick<Goal, 'done' | 'progress' | 'cost' | 'look'> => {
  const coming = (state: GameState, me: number): number => villagers(state, me) + queued(state, me, (k) => k === 'villager')
  return {
    done: (state, me) => villagers(state, me) >= need,
    progress: (state, me) => outOf(villagers(state, me), need),
    cost: (state, me) => (coming(state, me) > villagers(state, me) ? null : unitDef(state.players[me], 'villager').cost),
    look: (l) => (coming(l.state, l.me) >= need ? NOTHING : train(l, 'townCenter', 'villager')),
  }
}

const isResearching = (state: GameState, me: number, tech: TechId): boolean => queued(state, me, (k) => k === tech) > 0

/** Má už hráč někoho na jídle, nebo je dávno dál? */
function fed(state: GameState, me: number): boolean {
  if (crewOf(state, me).food > 0 || standing(state, me, 'mill') > 0 || reached(state.players[me].age, 'feudal')) return true
  return state.entities.some((e) => {
    const prey = e.owner === me && e.kind === 'villager' && e.goal?.type === 'attack' ? entityById(state, e.goal.targetId) : undefined
    return !!prey && isAnimal(prey.kind) && prey.food > 0
  })
}

/** Vojsko padlo, s útokem se musí začít znovu. */
const routed = (state: GameState, me: number): boolean => fighters(state, me).length < RAID

const table = {
  sheep: {
    title: 'Pošli vesničana na ovci',
    text: () => 'Klikni na vesničana a pak pravým tlačítkem na ovci u Town Center. Bez jídla nevycvičíš nikoho dalšího.',
    done: fed,
    look: (l) => lead(l, 'villager', sheepNear(l) ?? nearResource(l, 'food')),
  },
  train: {
    title: 'Vycvič další vesničany',
    text: (c) => `Klikni na Town Center (klávesa H) a pak dole v panelu na vesničana${unitKey(c, 'townCenter', 'villager')}. Jeden stojí ${unitPrice(c, 'villager')}.`,
    done: (state, me) => villagers(state, me) + queued(state, me, (k) => k === 'villager') >= TRAIN_FIRST,
    progress: (state, me) => outOf(villagers(state, me) + queued(state, me, (k) => k === 'villager'), TRAIN_FIRST),
    cost: (state, me) => unitDef(state.players[me], 'villager').cost,
    look: (l) => train(l, 'townCenter', 'villager'),
  },
  house: {
    title: 'Postav dům',
    text: (c) =>
      `Vyber vesničana, v panelu klikni na Dům${buildKey(c, 'house')} a pak na volné místo. Stojí ${buildPrice(c, 'house')} a udělá místo pro ${buildingDef(c.state.players[c.me], 'house').pop} lidí.`,
    // jeden dům stojí od začátku
    ...site('house', () => null, 2),
  },
  lumber: {
    title: 'Postav sklad dřeva',
    text: (c) => `Vyber vesničana, klikni na Sklad dřeva${buildKey(c, 'lumberCamp')} a pak hned vedle stromů. Stojí ${buildPrice(c, 'lumberCamp')} a nikdo pak nemusí nosit dřevo daleko.`,
    ...site('lumberCamp', (l) => nearResource(l, 'wood')),
  },
  wood: {
    title: 'Čtyři lidi na dřevo',
    text: () => 'Vyber vesničany a klikni pravým tlačítkem na strom. Dál už kácí a nosí sami.',
    ...crew('wood', WOODCUTTERS),
    look: (l) => lead(l, 'villager', nearResource(l, 'wood'), 'wood'),
  },
  villagers: {
    title: 'Deset vesničanů',
    text: () => 'Cvič dál v Town Center, se Shiftem jich přidáš pět najednou. Když s vybraným Town Center klikneš pravým na strom nebo keř, noví tam půjdou sami.',
    ...workers(VILLAGERS),
  },
  mill: {
    title: 'Postav mlýn u keřů',
    text: (c) => `Vyber vesničana, klikni na Mlýn${buildKey(c, 'mill')} a pak hned vedle keřů s bobulemi. Stojí ${buildPrice(c, 'mill')}. Pošli tam pravým klikem i další lidi.`,
    ...site('mill', (l) => nearResource(l, 'food')),
  },
  feudal: {
    title: 'Postup do feudálního věku',
    text: (c) =>
      `Našetři ${price(techDef(c.state.players[c.me], 'feudalAge').cost)}, vyber Town Center (klávesa H) a klikni na postup${techKey(c, 'townCenter', 'feudalAge')}. Musí stát dvě z těchto budov: ${AGE_NEEDS.feudal.of.map((k) => KIND_TEXT[k].name).join(', ')}.`,
    done: (state, me) => reached(state.players[me].age, 'feudal'),
    progress: (state, me) => {
      const p = state.players[me]
      const now = state.entities.flatMap((e) => (e.owner === me ? e.queue : [])).find((q) => q.kind === 'feudalAge')
      if (now) return `hotovo ${Math.floor((1 - now.left / now.total) * 100)} %`
      const { food = 0 } = techDef(p, 'feudalAge').cost
      return `${outOf(Math.floor(p.food), food)} jídla`
    },
    look: (l) => {
      if (isResearching(l.state, l.me, 'feudalAge')) return NOTHING
      if (ageBuildingsLeft(l.state, l.me, 'feudal')) return build(l, 'mill', nearResource(l, 'food'))
      // dokud není našetřeno, není na co klikat
      return costBlock(l.state.players[l.me], techDef(l.state.players[l.me], 'feudalAge').cost) ? NOTHING : lead(l, TECHS.feudalAge.building, null, undefined, 'research:feudalAge')
    },
  },
  farm: {
    title: 'Založ farmu',
    text: (c) => `Vyber vesničana, klikni na Farma${buildKey(c, 'farm')} a pak vedle mlýna. Stojí ${buildPrice(c, 'farm')} a pracuje na ní jeden člověk. Ovce a keře dojdou, farma se za dřevo sama oseje znovu.`,
    ...site('farm', (l) => townOf(l, 'mill')),
  },
  gold: {
    title: 'Tři lidi na zlato',
    text: (c) => `Vojáci stojí zlato. Vyber vesničana, klikni na Důl${buildKey(c, 'miningCamp')} za ${buildPrice(c, 'miningCamp')} a polož ho k ložisku. Další tam pošli pravým klikem na zlato.`,
    ...crew('gold', MINERS),
    look: (l) => (standing(l.state, l.me, 'miningCamp') ? lead(l, 'villager', nearResource(l, 'gold'), 'gold') : build(l, 'miningCamp', nearResource(l, 'gold'))),
  },
  soldiers: {
    title: 'Prvních pět vojáků',
    text: (c) => `Kasárna máš od začátku. Vyber je a cvič domobranu${unitKey(c, 'barracks', 'soldier')}, jeden stojí ${unitPrice(c, 'soldier')}. Postaví se prvnímu útoku.`,
    done: (state, me) => fighters(state, me).length >= FIRST_ARMY,
    progress: (state, me) => outOf(fighters(state, me).length, FIRST_ARMY),
    cost: (state, me) => unitDef(state.players[me], currentKind(state.players[me], 'soldier')).cost,
    look: (l) => (armyComing(l) >= FIRST_ARMY ? NOTHING : train(l, 'barracks', 'soldier')),
  },
  farms: {
    title: 'Osm farem',
    text: (c) => `Bez jídla nebude vojsko. Stav další farmy${buildKey(c, 'farm')} kolem mlýna nebo Town Center, se Shiftem jich položíš víc za sebou. Na každou pošli jednoho vesničana.`,
    ...site('farm', (l) => townOf(l, 'mill'), FARMS),
    progress: (state, me) => outOf(standing(state, me, 'farm'), FARMS),
  },
  workers: {
    title: 'Dvacet vesničanů',
    text: () => 'Čím víc lidí pracuje, tím dřív máš vojsko. Zhruba polovinu dej na jídlo, zbytek na dřevo a zlato. A stavěj včas domy.',
    ...workers(WORKERS),
  },
  range: {
    title: 'Postav střelnici',
    text: (c) =>
      `Vyber vesničana, přepni panel na vojenské stavby${press(c.key(PAGE))} a klikni na budovu Střelnice${buildKey(c, 'archeryRange')}. Stojí ${buildPrice(c, 'archeryRange')} a cvičí lučištníky, jeden je za ${unitPrice(c, 'archer')}.`,
    ...site('archeryRange', () => null),
  },
  upgrade: {
    title: 'Vylepši pěšáky',
    text: (c) => `Vyber kasárna a zkoumej Zbrojnoše${techKey(c, 'barracks', 'up:manAtArms')} za ${price(techDef(c.state.players[c.me], 'up:manAtArms').cost)}. Líp bojují, líp bourají budovy a změní se na ně i ti, které už máš.`,
    done: (state, me) => state.players[me].techs.includes('up:manAtArms'),
    progress: (state, me) => (isResearching(state, me, 'up:manAtArms') ? 'zkoumá se' : null),
    cost: (state, me) => (isResearching(state, me, 'up:manAtArms') ? null : techDef(state.players[me], 'up:manAtArms').cost),
    look: (l) => (isResearching(l.state, l.me, 'up:manAtArms') ? NOTHING : lead(l, 'barracks', null, undefined, 'research:up:manAtArms')),
  },
  scout: {
    title: 'Najdi soupeře',
    text: () => 'Vyber jednoho vojáka a pošli ho pravým klikem do černé části mapy. Jde to i na mapce vpravo dole. Soupeř začíná na opačné straně.',
    done: (state, me) => foeBuildings(state, me).length > 0,
    look: (l) => lead(l, isFighter, null),
  },
  army: {
    title: 'Pětadvacet vojáků',
    text: () => 'Přidej hlavně pěšáky z kasáren, šípy budovám skoro nic neudělají. Se Shiftem cvičíš po pěti a druhá kasárna to zrychlí. S menším vojskem na soupeře nechoď.',
    done: (state, me) => fighters(state, me).length >= ARMY,
    lost: routed,
    progress: (state, me) => outOf(fighters(state, me).length, ARMY),
    look: (l) => (armyComing(l) >= ARMY ? NOTHING : train(l, 'barracks', 'soldier')),
  },
  attack: {
    title: 'Vyraz na soupeře',
    text: (c) => `Vyber vojáky tažením myši, klikni na Útok za pochodu${press(c.key(OFFER))} a pak na soupeřovo město. Cestou sami napadnou každého, koho potkají.`,
    done: (state, me) => {
      const halls = foeBuildings(state, me).filter((e) => e.kind === 'townCenter')
      return fighters(state, me).filter((e) => halls.some((b) => footprintDist(b, e.x, e.y) <= RAID_NEAR)).length >= RAID
    },
    lost: routed,
    look: (l) => lead(l, isFighter, nearFoe(l), undefined, 'attackMove'),
  },
  win: {
    title: 'Zboř jeho Town Center',
    text: () => 'Až padnou obránci, vyber celé vojsko a klikni pravým tlačítkem na soupeřovo Town Center. Doma zatím cvič další vojáky a posílej je za nimi.',
    done: (state, me) => state.over && state.winners.includes(me),
    look: (l) => lead(l, isFighter, nearFoe(l)),
  },
} satisfies Record<string, Goal>

const armyComing = ({ state, me }: Look): number => fighters(state, me).length + queued(state, me, (k) => isUnit(k) && isFighter(k))

export type GoalId = keyof typeof table
export const GOAL: Record<GoalId, Goal> = table
export const GOALS: readonly (Goal & { id: GoalId })[] = (Object.keys(table) as GoalId[]).map((id) => ({ id, ...GOAL[id] }))
