import { AGES, Age } from '@shared/data/ages'
import { ALTAR, Gift, KRAKEN, LAIR, MERCENARY, MERCHANT, NATURE, NatureKind, RAID, SWORD, SiteKind } from '@shared/data/nature'
import { TECHS, TechId } from '@shared/data/techs'
import { SIM_HZ } from '@shared/constants'
import { MapType, MatchSettings } from '@shared/match'
import { hostile } from '@shared/sim/diplomacy'
import { blessing, godOf } from '@shared/sim/legends/altar'
import type { SeenSite } from '@shared/sim/legends/sites'
import { FogLook, fogLook } from '@shared/sim/nature/fog'
import { BuildingKind, Entity, EntityKind, GameState, News, NewsKind } from '@shared/sim/state'
import type { ResourceKind } from '@shared/types'
import type { CardItem } from '../input/commandCard'
import { AGE_TEXT, GOD_TEXT, KIND_TEXT, SITE_TEXT, TECH_TEXT } from './names'
import { playerName } from './players'

export interface Told {
  title: string
  text: string
  big: boolean // přes půl obrazovky, jinak jen řádek nahoře
  bad: boolean
  quiet?: boolean // stačí v rozhovoru
}

const line = (title: string, text = '', bad = false): Told => ({ title, text, big: false, bad })
/** Jednání mezi hráči. */
const talk = (title: string, bad = false): Told => ({ title, text: '', big: false, bad, quiet: true })

const GOODS: Record<ResourceKind, string> = { wood: 'dřeva', food: 'jídla', gold: 'zlata', stone: 'kamene' }

interface NatureText {
  name: string
  here: string
  far: string
  hint: string
}

/** Jak se události říká, co hlásí s místem a bez něj a co s ní. */
const NATURE_TEXT: Record<NatureKind, NatureText> = {
  storm: { name: 'bouřka', here: 'Stahuje se bouřka.', far: 'Někde se stahuje bouřka.', hint: 'Uhni z kruhu blesku a opravuj, co hoří.' },
  fire: { name: 'požár', here: 'Hoří les.', far: 'Někde hoří les.', hint: 'Odveď lidi od stromů.' },
  fog: { name: 'mlha', here: 'Houstne mlha.', far: 'Někde houstne mlha.', hint: 'Všichni uvidí na kratší kus.' },
  pack: { name: 'vlčí smečka', here: 'Vyjí vlci.', far: 'Někde vyjí vlci.', hint: 'Měj po ruce vojáky, nebo zazvoň.' },
  raid: { name: 'nájezdníci', here: 'Blíží se nájezdníci.', far: 'Někde troubí nájezdníci.', hint: 'Pošli vojáky k vesničanům. Za poražené je zlato.' },
  tornado: { name: 'tornádo', here: 'Blíží se tornádo.', far: 'Někde se zvedá tornádo.', hint: 'Uhni z jeho dráhy.' },
  rainbow: { name: 'duha', here: 'Duha a vláha.', far: 'Někde je duha.', hint: 'Pole teď nesou rychleji.' },
  herd: { name: 'tah zvěře', here: 'Táhne zvěř.', far: 'Někde táhne zvěř.', hint: 'Kdo ji uloví, má maso.' },
  pilgrims: { name: 'poutníci', here: 'U cesty čekají poutníci.', far: 'Někde čekají poutníci.', hint: 'Přidají se k tomu, kdo k nim dojde první.' },
  merchant: { name: 'kupec', here: 'Přijel kupec.', far: 'Někde jede kupec.', hint: 'Hlídej ho vojákem a bude ti platit.' },
  mercenary: { name: 'žoldák', here: 'U ohně sedí žoldák.', far: 'Někde čeká žoldák.', hint: `Za ${MERCENARY.price} zlata je tvůj.` },
  meteor: { name: 'meteorit', here: 'Padá meteorit.', far: 'Někde padá meteorit.', hint: 'Zůstane po něm zlato.' },
  wreck: { name: 'vrak lodi', here: 'Na břehu leží vrak.', far: 'Někde ztroskotala loď.', hint: 'Zlato z něj sebere první vesničan.' },
  whale: { name: 'velryba', here: 'Na břehu uvázla velryba.', far: 'Někde uvázla velryba.', hint: 'Je na ní spousta jídla, ale kazí se.' },
  piper: { name: 'krysař', here: 'Píská krysař.', far: 'Někde píská krysař.', hint: 'Pošli k němu vojáka a uteče.' },
  giant: { name: 'obr', here: 'Třese se zem, jde obr.', far: 'Někde se třese zem.', hint: 'Kdo ho skolí, bere zlato.' },
}

/** Na některých mapách je místo mlhy něco jiného. */
const FOG_TEXT: Record<Exclude<FogLook, 'mist'>, NatureText> = {
  sand: { ...NATURE_TEXT.fog, name: 'písečná bouře', here: 'Zvedá se písečná bouře.', far: 'Někde se zvedá písečná bouře.' },
  rain: { ...NATURE_TEXT.fog, name: 'liják', here: 'Žene se liják.', far: 'Někde se žene liják.' },
}

function natureText(kind: NatureKind, settings: Pick<MatchSettings, 'mapType'> | null): NatureText {
  const look = kind === 'fog' && settings ? fogLook(settings.mapType) : 'mist'
  return look === 'mist' ? NATURE_TEXT[kind] : FOG_TEXT[look]
}

/** Jak se události říká na téhle mapě. */
export const eventName = (kind: NatureKind, mapType: MapType): string => natureText(kind, { mapType }).name

/** Co místo komu dalo nebo provedlo. Které tu není, řekne jen svoje jméno. */
const LEGEND_TEXT: Partial<Record<SiteKind, Partial<Record<'prize' | 'lost', { mine: [string, string]; theirs: string }>>>> = {
  horse: {
    prize: { mine: ['V koni bylo zlato.', 'Pošli pro něj vesničana.'], theirs: 'v trojském koni bylo zlato.' },
    lost: { mine: ['V koni byli vojáci!', 'Ubraň se jim, leží pod nimi zlato.'], theirs: 'z trojského koně vyskočili vojáci.' },
  },
  lair: {
    prize: { mine: ['Saň je mrtvá.', 'Pošli do jeskyně vesničany pro zlato.'], theirs: 'saň je mrtvá, v jeskyni zůstalo zlato.' },
  },
  sword: {
    prize: { mine: ['Excalibur je tvůj!', 'Z vojáka je hrdina s větším zdravím i útokem.'], theirs: 'voják vytáhl Excalibur a je z něj hrdina.' },
    lost: { mine: ['Tvůj hrdina je mrtvý.', 'Excalibur je zpátky v kameni.'], theirs: 'hrdina je mrtvý, Excalibur je zpátky v kameni.' },
  },
}

/** Kdo dostal co od události. Obra tu není, ten každému řekne jeho díl. */
const NATURE_PRIZE: Partial<Record<NatureKind, { mine: [string, string]; theirs: string }>> = {
  pilgrims: { mine: ['Poutníci zůstanou u tebe.', 'Jsou z nich tvoji vesničané.'], theirs: 'poutníci zůstali a jsou z nich vesničané.' },
  merchant: { mine: ['Kupec je okradený.', `Bereš mu ${MERCHANT.gold} zlata.`], theirs: 'vojáci okradli kupce.' },
  mercenary: { mine: ['Žoldák je tvůj.', 'Bojuje teď za tebe.'], theirs: 'žoldák se nechal najmout.' },
  raid: { mine: ['Nájezdníci jsou poražení.', `Bereš za ně ${RAID.all} zlata navíc.`], theirs: 'nájezdníci jsou poražení.' },
}

/** Před čím které místo varuje. */
const LEGEND_OMEN: Partial<Record<SiteKind, [string, string]>> = {
  lair: ['Saň se vzbudila!', `Plive oheň, ale dál než ${LAIR.leash} dlaždic od jeskyně nejde.`],
}

/** Meč pro ty, kdo na něj nevidí, a nezdar pro toho, kdo to zkusil. Nic z toho není zlé. */
const SWORD_OUT = line('Excalibur je venku!', 'Někdo ho vytáhl z kamene a je z něj hrdina.')
const SWORD_BACK = line('Excalibur je zpátky v kameni.', 'Zase ho jde vytáhnout.')
const SWORD_STUCK = line('Meč se ani nehnul.', `Tenhle voják už to znovu nezkusí, jiného pošli za ${SWORD.every} s.`)

/** Co bůh za kterou oběť dal. */
const BLESSED: Record<Gift, string> = {
  food: 'Vesničané teď pracují rychleji.',
  wood: 'Budovy se teď samy opravují.',
  gold: 'Tvoji lidé se teď sami léčí.',
}

/** Zprávy od obětiště. Cizí se dozví jen to, že tam někdo byl. */
function altarNews({ kind, player, goods, amount, tick }: News, me: number, settings: MatchSettings | null): Told {
  const mine = player === me
  const god = settings ? GOD_TEXT[godOf(settings.mapType)].name : 'bůh'
  const place = SITE_TEXT.altar.name
  if (kind === 'prize') return line(`${place}: ${god} přijal tvoji oběť.`, goods ? BLESSED[goods as Gift] : '')
  if (kind === 'omen') return line(`${place}: ${god} se rozhněval!`, `${mine ? 'Urazila ho tvoje oběť' : `Urazil ho ${playerName(settings, player)}`}. Pošle obra${tick < ALTAR.wrath.from * SIM_HZ ? `, nejdřív v ${ALTAR.wrath.from / 60}. minutě` : ''}.`, true)
  if (goods) return line(`${place}: nemáš dost ${GOODS[goods]}.`, 'Nosič přišel s prázdnou, zkus to znovu.', true)
  if (amount) return line(`${place}: bohovi už někdo obětoval.`, `Další oběť přijme za ${clock(amount)}.`, true)
  return line(player < 0 ? `${place}: někdo tu obětoval bohům.` : `${place}: nic se nestalo.`)
}

/** Co říká chobotnice: majiteli lodi nebo tomu, kdo ji zabil, a jeho spojencům. */
const KRAKEN_TEXT: Partial<Record<NewsKind, { mine: [string, string]; theirs: [string, string] }>> = {
  omen: {
    mine: ['Chobotnice drží tvoji loď!', `Uber jí ${KRAKEN.frees} HP do ${KRAKEN.holds} s, jinak loď stáhne pod hladinu.`],
    theirs: ['loď drží chobotnice.', 'Pomoz ji zachránit.'],
  },
  lost: { mine: ['Chobotnice stáhla tvoji loď.', 'Kde jdou z hloubky bubliny, tam se nezdržuj.'], theirs: ['loď stáhla chobotnice.', ''] },
  prize: { mine: ['Chobotnice je mrtvá.', `Bereš za ni ${KRAKEN.gold} zlata.`], theirs: [`za chobotnici bere ${KRAKEN.gold} zlata.`, ''] },
}

/** Nadpis a text na jednom řádku. */
export const newsLine = ({ title, text }: Pick<Told, 'title' | 'text'>): string =>
  text ? `${title}${/[.!?:]$/.test(title) ? '' : '.'} ${text}` : title

export const attackText = (target: EntityKind, beast: boolean, raid = false): string =>
  `${raid ? 'Útočí nájezdníci!' : beast ? 'Napadlo tě zvíře!' : 'Útočí na tebe!'} Cíl: ${KIND_TEXT[target].name}. Mezerník tě tam přenese.`

export const fireText = (building: BuildingKind): string => `Hoří ti ${KIND_TEXT[building].name}. Pošli vesničana opravovat. Mezerník tě tam přenese.`

/** Který výzkum vede do věku. */
const ageTech = (age: Age): TechId | undefined => (Object.keys(TECHS) as TechId[]).find((t) => TECHS[t].advances === age)

/** Co hráči říct ke zprávě ze simulace, null = nemá o ní vědět. */
export function newsText(news: News, state: GameState, me: number, settings: MatchSettings | null): Told | null {
  const { kind, player, other: second, to, goods, amount, total, x, nature, legend } = news
  if (to && !to.includes(me)) return null
  if (legend === 'altar') return altarNews(news, me, settings)
  const mine = player === me
  const forMe = mine || second === me
  const other = second === undefined ? '' : playerName(settings, second)
  const who = playerName(settings, player)
  const site = legend && (kind === 'prize' || kind === 'lost') && LEGEND_TEXT[legend]?.[kind]
  if (site) return mine ? line(...site.mine, kind === 'lost') : line(`${who}: ${site.theirs}`)
  if (nature === 'kraken') {
    const says = KRAKEN_TEXT[kind]
    if (!says) return null
    const [title, text] = mine ? says.mine : says.theirs
    return line(mine ? title : `${who}: ${title}`, text, mine && kind !== 'prize')
  }
  switch (kind) {
    case 'relic': {
      const has = amount === total ? 'Všechny relikvie jsou pohromadě.' : `${mine ? 'Máš' : 'Má'} už ${amount} z ${total}.`
      return mine ? line('Relikvie je v klášteře.', `Bude z ní zlato. ${has}`) : line(`${who} má relikvii.`, has, hostile(state, me, player))
    }
    case 'relicLost':
      return line(mine ? 'Tvůj klášter padl.' : `${who}: klášter padl.`, 'Relikvie z něj leží na zemi.', mine)
    case 'alarm':
      return line('Zvoní na poplach!', 'Vesničané běží do úkrytu. Druhé zazvonění je pošle zpátky.')
    case 'calm':
      return line('Je po poplachu.', 'Vesničané se vracejí do práce.')
    case 'offer':
      return talk(mine ? `Nabízíš spojenectví: ${other}.` : `${who} ti nabízí spojenectví.`)
    case 'declined':
      return talk(mine ? `Odmítáš nabídku: ${other}.` : `${who} spojenectví nechce.`)
    case 'expired':
      return talk(`${who} na tvoji nabídku neodpovídá.`)
    case 'ally':
      return talk(`${who} a ${other} jsou spojenci.`)
    case 'ending':
      return talk(`${who} ruší spojenectví (${other}). Válka za 45 s.`, forMe && !mine)
    case 'dissolved':
      return talk(`Vyhrát může jen jeden. ${who} a ${other} budou za 45 s ve válce.`, forMe)
    case 'war':
      return talk(`${who} a ${other} jsou ve válce.`, forMe)
    case 'out':
      return talk(mine ? 'Tvoje město padlo.' : `${who} končí, město padlo.`, mine)
    case 'resigned':
      return talk(mine ? 'Vzdáváš se.' : `${who} se vzdává.`)
    case 'gift':
      return talk(mine ? `Posíláš ${amount} ${GOODS[goods!]}: ${other}.` : `${who} ti posílá ${amount} ${GOODS[goods!]}.`)
    case 'bells':
      return line('Poledne! Je jedenáct.', mine ? 'Vesničané teď půl minuty pracují rychleji.' : `${who}: vesničané teď půl minuty pracují rychleji.`)
    case 'apostles':
      return line('Apoštolové! Nikdo se nehýbe.', mine ? 'Nepřátelé kolem orloje koukají a sotva jdou.' : 'Kdo nebojuje, u cizího orloje se zakouká.', hostile(state, me, player))
    case 'marble':
      return line('Kulička! Kdo dřív přijde.', mine ? 'Leží u tvého orloje, pošli pro ni vesničana.' : `Leží u orloje, který patří: ${who}.`)
    case 'marbleTaken':
      return line(mine ? 'Kulička je tvoje: 111 zlata.' : `Kuličku sebral ${who}.`)
    case 'bounty':
      return line('Orloj soupeře je na kusy.', mine ? 'Bereš za něj 111 zlata.' : `111 zlata bere ${who}.`)
    case 'migrants':
      return mine ? line('Dva noví. Zase z Moravy.', 'Vesničané zdarma čekají u Town Center.') : line(`${who}: přistěhovali se dva noví.`)
    case 'derby':
      return line('Derby.', 'Hosté ať parkují na okraji.')
    case 'age': {
      const { age } = state.players[player]
      if (!mine) return line(`${who}: ${AGE_TEXT[age].toLowerCase()}`)
      const tech = ageTech(age)
      return { title: AGE_TEXT[age], text: tech ? TECH_TEXT[tech].hint : '', big: true, bad: false }
    }
    case 'wonder':
      return mine
        ? { title: 'Div stojí', text: 'Ubraň ho pět minut a vyhrál jsi.', big: true, bad: false }
        : hostile(state, me, player)
          ? { title: `${who} má div`, text: 'Zboř ho do pěti minut, jinak je konec.', big: true, bad: true }
          : { title: `${who} má div`, text: 'Je to spojenec, pomoz mu ho ubránit.', big: true, bad: false }
    case 'wonderLost':
      return mine ? line('Tvůj div padl.', 'Odpočet se ruší.', true) : line(`${who}: div padl, hraje se dál.`)
    case 'omen': {
      if (legend === 'sword') return SWORD_OUT
      if (legend) return line(...(LEGEND_OMEN[legend] ?? [`Pozor: ${SITE_TEXT[legend].name}.`, '']), true)
      const { here, far, hint } = natureText(nature!, settings)
      return x === undefined ? line(far) : line(here, hint, mine && NATURE[nature!].harm)
    }
    case 'harmless': {
      if (legend === 'sword') return mine ? SWORD_STUCK : SWORD_BACK
      if (legend) return line(`${SITE_TEXT[legend].name}: nic se nestalo.`)
      const { here, far } = natureText(nature!, settings)
      return line(x === undefined ? far : here, 'Jen na pohled, nic neudělá.')
    }
    case 'knock':
      return line('Z trojského koně se ozývá ťukání.', 'Někdo je uvnitř.')
    case 'prize': {
      if (nature === 'giant' && mine && amount) return line('Obr je mrtvý.', `Bereš ${amount} zlata podle toho, kolik zdraví jsi mu ubral.`)
      const says = nature && NATURE_PRIZE[nature]
      if (says) return mine ? line(...says.mine) : line(`${who}: ${says.theirs}`)
      const { name } = legend ? SITE_TEXT[legend] : natureText(nature!, settings)
      return line(mine ? `Odměna je tvoje: ${name}.` : `${who} má odměnu: ${name}.`)
    }
    case 'lost': {
      const { name } = legend ? SITE_TEXT[legend] : natureText(nature!, settings)
      return mine ? line(`Máš ztrátu: ${name}.`, '', true) : line(`${who} má ztrátu: ${name}.`)
    }
  }
}

export interface AgeState {
  name: string
  next: { name: string; part: number; left: number; at: number } | null // kam se jde, část 0–1, sekund do konce, budova
}

/** Věk hráče a jak daleko je postup do dalšího. */
export function ageState(state: GameState, me: number): AgeState {
  const { age } = state.players[me]
  for (const b of state.entities) {
    if (b.owner !== me) continue
    const item = b.queue.find((q) => q.kind in TECHS && TECHS[q.kind as TechId].advances)
    if (!item) continue
    const before = b.queue.slice(0, b.queue.indexOf(item)).reduce((sum, q) => sum + q.left, 0)
    const to = TECHS[item.kind as TechId].advances!
    return { name: AGE_TEXT[age], next: { name: AGE_TEXT[to], part: 1 - item.left / item.total, left: Math.ceil(before + item.left), at: b.id } }
  }
  return { name: AGE_TEXT[age], next: null }
}

export const AGE_NUMBER: Record<Age, string> = Object.fromEntries(AGES.map((a, i) => [a, ['I', 'II', 'III', 'IV'][i]])) as Record<Age, string>

/** 95 → „1:35“ */
export const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/** Odpočet do výhry divem, null když žádný nestojí. */
export function wonderText({ wonder, tick }: GameState, me: number, settings: MatchSettings | null): string | null {
  if (!wonder) return null
  const left = clock(Math.max(0, Math.ceil((wonder.until - tick) / SIM_HZ)))
  return wonder.player === me ? `Tvůj div vyhraje za ${left}` : `Div, který má ${playerName(settings, wonder.player)}, vyhraje za ${left}`
}

/** Co mi bůh právě dává a kolik sekund ještě. */
export function blessingState(state: GameState, me: number): { gift: Gift; left: number; text: string } | null {
  const gift = blessing(state, me)
  const until = state.seenSites.find((s) => s.gift)?.bless
  return gift && until ? { gift, left: Math.ceil((until - state.tick) / SIM_HZ), text: BLESSED[gift] } : null
}

/** Co se u obětiště právě děje, do jeho panelu. */
export function altarNotes(state: GameState, me: number, site: SeenSite, coming: boolean): string[] {
  if (site.closed) return ['Když jsou události jen škodlivé, bůh žádné oběti nepřijímá.']
  const mine = blessingState(state, me)
  const wait = Math.ceil((site.readyAt - state.tick) / SIM_HZ)
  return [
    ...(mine ? [`Bůh ti žehná: ${clock(mine.left)}. ${mine.text}`] : (site.bless ?? 0) > state.tick ? ['Bůh teď žehná někomu jinému.'] : []),
    ...(wait > 0 ? [`Další oběť přijme za ${clock(wait)}.`] : coming ? ['Tvoje oběť je na cestě.'] : []),
  ]
}

/** Odmítnutí po brněnsku a po pražsku. */
export function refusal(civ: string, item: CardItem): string {
  const why = item.blocked ?? ''
  if (civ === 'brnane' && item.lack.includes('gold')) return `Nejsou love. ${why}`
  if (civ === 'prazaci' && item.id === 'build:house' && item.lack.includes('wood')) return `Na byt nemáte. ${why}`
  return why
}

const SAYS: Partial<Record<Entity['kind'], string>> = {
  salina: 'Šalina jede.',
  eliteSalina: 'Šalina jede.',
  defenestrator: 'Kde máte okna?',
}

/** Hláška vybrané jednotky, většina mlčí. */
export const says = (kind: Entity['kind']): string | null => SAYS[kind] ?? null
