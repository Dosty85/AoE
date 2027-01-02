import { AGES, AGE_NAME, Age } from '@shared/data/ages'
import { BUILDINGS } from '@shared/data/buildings'
import { CIV_DEFS } from '@shared/data/civs'
import { ClassTag, Cost } from '@shared/data/defs'
import { Effect, Kind, Source, Stat } from '@shared/data/effects'
import { TECHS, TechId, raisesOf } from '@shared/data/techs'
import { UNITS } from '@shared/data/units'
import { WONDER_SECONDS } from '@shared/sim/wonder'
import { CIVS } from '@shared/civs'
import { RESOURCE_TEXT, itemName } from './names'

// Věty o účincích se skládají z tabulek, čísla se sem nikdy neopisují.

export const CLASS_TEXT: Record<ClassTag, string> = {
  villager: 'vesničané',
  infantry: 'pěchota',
  shockInfantry: 'orlí válečníci',
  spearman: 'kopiníci',
  archer: 'střelci',
  skirmisher: 'harcovníci',
  mountedArcher: 'jízdní střelci',
  cavalry: 'jízda',
  camel: 'velbloudi',
  mameluke: 'mamlúci',
  monk: 'mniši',
  gunpowder: 'střelné zbraně',
  siege: 'obléhací stroje',
  heavySiege: 'beranidla',
  heavySiege2: 'husitské vozy',
  uniqueUnit: 'zvláštní jednotky',
  ship: 'lodě',
  longRangeShip: 'galéry',
  fireShip: 'ohnivé lodě',
  building: 'budovy',
  standardBuilding: 'běžné budovy',
  stoneDefense: 'kamenné opevnění',
  wall: 'hradby',
  castle: 'hrady',
}

const GROUP_TEXT: Record<string, string> = {
  archerLine: 'lučištníci a kušníci',
  spearmanLine: 'kopiníci',
  skirmisherLine: 'harcovníci',
  scoutLine: 'lehká jízda',
  camelLine: 'velbloudi',
  mamelukeLine: 'mamlúci',
  eagleLine: 'orlí válečníci',
  mangonelLine: 'mangonely',
  infantry: 'pěchota',
  cavalry: 'jízda',
  footArcher: 'pěší lučištníci',
  mountedArcher: 'jízdní lučištníci',
  ranged: 'střelci',
  rangedArmor: 'střelci',
  mounted: 'všichni jezdci',
  siege: 'obléhací stroje',
  rangedSiege: 'střílející stroje',
  siegeWorkshopUnits: 'stroje z dílny',
  gunpowder: 'střelné zbraně',
  tower: 'věže',
  defense: 'věže a hrady',
  galleyLine: 'galéry',
  fireLine: 'ohnivé lodě',
  demolitionLine: 'zápalné lodě',
  warship: 'válečné lodě',
}

const SOURCE_TEXT: Record<Source, string> = {
  wood: 'těžba dřeva',
  gold: 'těžba zlata',
  stone: 'těžba kamene',
  berries: 'sběr bobulí',
  farm: 'práce na farmě',
  sheep: 'jídlo z ovcí',
  hunt: 'jídlo z lovu',
  shoreFish: 'rybolov od břehu',
  shipFish: 'rybolov lodí',
}

const STAT_TEXT: Record<Exclude<Stat, 'gatherRate' | 'leadTarget' | 'age' | 'cost.wood'>, string> = {
  hp: 'zdraví',
  attack: 'útok',
  attackSpeed: 'rychlost útoku',
  bonusDamage: 'bonusy k útoku',
  damageVsClass: 'poškození proti cíli',
  classArmor: 'odolnost proti bonusům',
  meleeArmor: 'obrana zblízka',
  pierceArmor: 'obrana proti střelám',
  range: 'dosah',
  speed: 'rychlost',
  cost: 'cena',
  popProvided: 'místa pro populaci',
  trainSpeed: 'rychlost výcviku',
  carryCapacity: 'nosnost',
  farmCarryCapacity: 'nosnost na farmě',
  farmFood: 'jídlo na farmě',
  income: 'příjem z turistů',
  resourceAmount: 'suroviny na mapě',
  startVillagers: 'vesničané na začátku',
  garrison: 'místa uvnitř',
  startFood: 'jídlo na začátku',
}

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
export const num = (n: number): string => (Math.round(n * 100) / 100).toLocaleString('cs').replace('-', '−')
export const signed = (n: number): string => (n > 0 ? `+${num(n)}` : num(n))
// mezi číslem a značkou je pevná mezera, ať se nerozdělí na dva řádky
export const percent = (times: number): string => `${signed(Math.round((times - 1) * 100))} %`
/** `od hradního věku` */
export const since = (a: Age): string =>
  `od ${AGE_NAME[a].toLowerCase().replace(/ý věk$/, 'ého věku').replace(/í věk$/, 'ího věku')}`
/** Slovo podle počtu: 1 vesničan, 2 vesničané, 5 vesničanů. */
export const plural = (n: number, one: string, few: string, many: string): string => `${num(n)} ${n === 1 ? one : n > 1 && n < 5 ? few : many}`
/** Vzdálenost v dlaždicích. */
export const fields = (n: number): string => plural(n, 'pole', 'pole', 'polí')
const duration = (s: number): string => (s % 60 || s < 60 ? `${num(s)} s` : `${num(s / 60)} min`)

export const costText = (c: Cost): string =>
  Object.entries(c).map(([k, v]) => `${RESOURCE_TEXT[k as keyof Cost].toLowerCase()} ${num(v)}`).join(', ') || 'zdarma'

const nameOf = (k: string): string => itemName(k as Kind | TechId)
const names = (kinds: readonly string[]): string => kinds.map(nameOf).join(', ')

/** Koho se účinek týká, prázdné u hospodářství. */
function targetText(e: Effect): string {
  const groups = (e.groups ?? []).map((g) => GROUP_TEXT[g] ?? g)
  const kinds = [...(e.units ?? []), ...(e.buildings ?? []), ...(e.techs ?? [])]
  return [...groups, ...kinds.map((k) => (k === '*' ? 'všechny budovy' : nameOf(k)))].join(', ')
}

function amount(op: Effect['op'], v: number): string {
  return op === 'mul' ? percent(v) : signed(v)
}

function changeText(e: Effect): string {
  if (e.stat === 'leadTarget') return 'míří před pohybující se cíl'
  if (e.stat === 'age') return `dostupné už ${since(e.value as Age)}`
  let what: string
  if (e.stat === 'gatherRate') what = e.resource ? SOURCE_TEXT[e.resource] : 'těžba'
  else if (e.stat === 'cost.wood') what = 'dřevo v ceně'
  else if (e.stat === 'damageVsClass') what = `poškození (${CLASS_TEXT[e.targetClass!]})`
  else if (e.stat === 'classArmor') what = `odolnost proti bonusům (${CLASS_TEXT[e.targetClass!]})`
  else what = STAT_TEXT[e.stat]
  if (e.byAge) {
    const steps = AGES.filter((a) => e.byAge![a] !== undefined).map((a) => `${amount(e.op, e.byAge![a]!)} ${since(a)}`)
    return `${what} ${steps.join(', ')}`
  }
  if (e.op === 'mul' && e.value === 0) return e.stat === 'cost' ? 'zdarma' : `${what} žádné`
  return `${what} ${amount(e.op, e.value as number)}${e.fromAge ? ` ${since(e.fromAge)}` : ''}`
}

/** Jedna věta na každý okruh cílů: „Pěchota: obrana zblízka +1, obrana proti střelám +1“. */
export function effectLines(effects: readonly Effect[]): string[] {
  const by = new Map<string, string[]>()
  for (const e of effects) {
    const who = targetText(e)
    by.set(who, [...(by.get(who) ?? []), changeText(e)])
  }
  return [...by].flatMap(([who, what]) => (who ? [`${capital(who)}: ${what.join(', ')}`] : what.map(capital)))
}

/** Co udělá technologie. */
export function techLines(id: TechId): string[] {
  const { effects, advances, slows } = TECHS[id]
  const out = effectLines(effects ?? [])
  for (const [from, to] of raisesOf(TECHS[id])) out.push(`${nameOf(from)} se změní na: ${nameOf(to)}, i ty, co už stojí`)
  if (advances) out.push(`Přechod do dalšího věku: ${AGE_NAME[advances]}`)
  if (slows) out.push(`Nepřátelé do ${num(slows.radius)} polí od budov ${names(slows.around)}: rychlost ${percent(slows.factor)}`)
  const opens = [...Object.entries(UNITS), ...Object.entries(BUILDINGS)].filter(([, d]) => d.requiresTech === id && !d.upgradeFrom)
  if (opens.length) out.push(`Zpřístupní: ${names(opens.map(([k]) => k))}`)
  return out
}

/** Čím se národ liší od ostatních, bez zvláštních jednotek a technologií. */
export function civBonuses(civ: string): string[] {
  const { effects, bells, income, migrants, rival } = CIV_DEFS[civ]
  const out = effectLines(effects)
  if (bells) out.push(`Zvony: každých ${duration(bells.every)} pracují vesničané ${duration(bells.lasts)} rychleji (${percent(bells.work)})`)
  if (income) {
    out.push(`Turisté: ${names(income.from)} vydělávají po ${plural(income.gold, 'zlatém', 'zlatých', 'zlatých')} za ${duration(income.every)}, nejvýš ${plural(income.max, 'budova', 'budovy', 'budov')}`)
  }
  if (migrants) out.push(`Náplava: v každém novém věku ${plural(migrants, 'vesničan', 'vesničané', 'vesničanů')} zdarma`)
  if (rival) out.push(`Odvěký soupeř (${CIVS[rival.civ].name}): útok jednotek proti němu ${signed(rival.attack)}`)
  return out
}

/** Zvláštní vlastnosti jednotky nebo budovy, které nejsou vidět v číslech. */
export function traitLines(kind: Kind): string[] {
  const out: string[] = []
  const def = kind in UNITS ? UNITS[kind as keyof typeof UNITS] : BUILDINGS[kind as keyof typeof BUILDINGS]
  const a = def.attack
  if (def.maxCount) out.push(`Nejvýš ${num(def.maxCount)} najednou`)
  if (def.garrison) out.push(`Dovnitř se schová ${plural(def.garrison, 'jednotka', 'jednotky', 'jednotek')}`)
  if (a?.minRange) out.push(`Nestřílí na cíl blíž než ${fields(a.minRange)}`)
  if (a?.blast) out.push(`Zasáhne i okolí cíle (${fields(a.blast)})${a.friendlyFire ? ', i vlastní jednotky' : ''}`)
  if (a?.through) out.push('Střela projde celou řadou')
  if (a?.accuracy) out.push(`Přesnost ${num(a.accuracy * 100)} %`)
  if (def.classArmor) {
    const less = Object.entries(def.classArmor).map(([c, v]) => `${CLASS_TEXT[c as ClassTag]} −${num(v)}`)
    out.push(`Tlumí bonusy proti: ${less.join(', ')}`)
  }
  if (kind in UNITS) {
    const u = UNITS[kind as keyof typeof UNITS]
    if (u.worker) out.push('Těží, staví a opravuje')
    if (u.reach) out.push('Léčí vlastní zraněné', `Přetahuje cizí jednotky na dálku ${fields(u.reach)}, stroje, budovy a mnichy ne`)
    if (u.regen) out.push(`Mimo boj se léčí: ${num(u.regen)} zdraví za sekundu`)
    if (u.ejects) out.push(`Z budovy vyhodí schovaného každé ${duration(u.ejects.every)}, ten ztratí ${num(u.ejects.damage)} zdraví`)
    if (u.repair) out.push(`Opravují ho vesničané, oprava z nuly stojí: ${costText(u.repair)}`)
    if (u.stunSeconds) out.push(`Mnich ho nepřevede, jen zastaví na ${duration(u.stunSeconds)}`)
    if (u.unpacked) out.push(`Střílí jen rozložený, rozkládá se ${duration(u.unpacked.time)}`)
    return out
  }
  const b = BUILDINGS[kind as keyof typeof BUILDINGS]
  if (b.drops.length) out.push(`Přijímá: ${b.drops.map((r) => RESOURCE_TEXT[r].toLowerCase()).join(', ')}`)
  if (b.farm) out.push('Pole, na kterém vesničan sklízí jídlo')
  if (kind === 'wonder') out.push(`Když se hraje i na div světa, vyhraje, kdo ho ubrání ${duration(WONDER_SECONDS)}`)
  if (b.gate) out.push('Projde majitel a spojenci, zamčenou nikdo')
  if (b.maxArrows > 1) out.push(`Střel najednou: ${num(b.arrows)}, s posádkou až ${num(b.maxArrows)}`)
  if (b.marble) out.push(`Každých ${duration(b.marble.every)} vydá kuličku za ${num(b.marble.gold)} zlata, sebere ji první vesničan, i cizí`)
  if (b.apostles) {
    const { every, lasts, radius, factor } = b.apostles
    out.push(`Každých ${duration(every)} nepřátelé do ${num(radius)} polí na ${duration(lasts)} zpomalí (${percent(factor)})`)
  }
  if (b.bounty) out.push(`Odvěký soupeř za zboření dostane ${num(b.bounty)} zlata`)
  return out
}
