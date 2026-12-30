import type { NatureTopic, SiteKind } from '@shared/data/nature'
import { ALTAR, GIANT, HENGE, HORSE, KRAKEN, LAIR, MERCENARY, MERCHANT, METEOR, NATURE, PACE, PILGRIMS, RAID, RAINBOW, SWORD, TORNADO, WRECK } from '@shared/data/nature'
import { MOODS, NATURES, NatureLevel } from '@shared/match'

/** Obrázky v help.webp po řadě, pořadí určuje tools/art/ui.mjs. */
export const PICTURES = ['storm', 'fire', 'fog', 'pack', 'raid', 'tornado', 'kraken', 'rainbow', 'herd', 'pilgrims', 'wreck', 'whale', 'merchant', 'mercenary', 'meteor', 'altar', 'giant', 'horse', 'sword', 'henge', 'lair', 'piper', 'sights'] as const
export type PictureId = (typeof PICTURES)[number]

export interface HelpRow {
  picture?: PictureId
  name: string
  tag?: string // od jaké četnosti událost chodí
  text: string
}
export interface HelpTab {
  id: 'game' | 'nature' | 'legends'
  name: string
  intro: string
  groups: { title: string; rows: HelpRow[] }[]
}

const minutes = (level: Exclude<NatureLevel, 'off'>): string => (PACE[level] / 60).toLocaleString('cs')
const from = (kind: NatureTopic): string => {
  const level = kind === 'kraken' ? KRAKEN.from : NATURE[kind].from
  return level && level !== 'low' ? `od „${NATURES[level].name}“` : ''
}
const event = (picture: PictureId & NatureTopic, name: string, text: string): HelpRow => ({ picture, name, text, tag: from(picture) })
const legend = (picture: PictureId & (SiteKind | NatureTopic | 'sights'), name: string, text: string): HelpRow => ({ picture, name, text })

export const HELP: readonly HelpTab[] = [
  {
    id: 'game',
    name: 'Jak se hraje',
    intro: 'Postav osadu, vycvič vojsko a zboř soupeři všechna Town Center. Kdo přijde o poslední, prohrál. Nejrychleji se to naučíš v Prvním zápase, provede tě krok za krokem.',
    groups: [
      {
        title: 'Začátek',
        rows: [
          { name: 'Vesničané', text: 'Cvič je pořád, jeden za druhým. Kdo jich má víc, má víc všeho.' },
          { name: 'Jídlo a dřevo', text: 'První lidi pošli na ovce a keře, další na dřevo. Sklad postav hned vedle toho, co těžíš.' },
          { name: 'Domy', text: 'Bez domů nejde cvičit další lidi. Stav je dřív, než narazíš na strop.' },
        ],
      },
      {
        title: 'Dál',
        rows: [
          { name: 'Věky', text: 'Town Center tě posune do dalšího věku. Každý odemkne nové budovy, jednotky a vylepšení.' },
          { name: 'Vojsko', text: 'Kopiníci platí na jízdu, jízda na lučištníky a lučištníci na pomalou pěchotu. Na hradby a budovy vezmi beranidla.' },
          { name: 'Obrana', text: 'Zvon v Town Center schová vesničany. Věže a hrady střílí samy, se schovanými lidmi víc.' },
        ],
      },
    ],
  },
  {
    id: 'nature',
    name: 'Příroda',
    intro: `Zapíná se v místnosti. „Události přírody“ říkají, jak často něco přijde: „${NATURES.low.name}“ průměrně jednou za ${minutes('low')} minut, „${NATURES.medium.name}“ za ${minutes('medium')} minut a „${NATURES.high.name}“ za ${minutes('high')} minuty. Druhá volba vybírá, jestli budou události dobré, škodlivé, nebo obojí. „${MOODS.show.name}“ znamená, že se jen změní počasí a na hru to nemá vliv.`,
    groups: [
      {
        title: 'Škodlivé, většinou s varováním předem',
        rows: [
          event('storm', 'Bouřka', `Kam uhodí blesk, ukáže kruh na zemi, uhni z něj. Zasažená budova hoří, oprava ji hned uhasí.`),
          event('fire', 'Požár lesa', 'Občas ho zapálí blesk. Odveď lidi od stromů.'),
          event('fog', 'Mlha', 'Minutu všichni vidí na kratší kus. Hodí se na přepadení. Někde je místo ní písečná bouře nebo liják.'),
          event('pack', 'Vlčí smečka', 'Projde kolem základny. Měj po ruce vojáky, nebo zazvoň na zvon.'),
          event('raid', 'Nájezdníci', `Jdou na vesničany a krajní budovy. Za každého poraženého je ${RAID.gold} zlata, za celou bandu ještě ${RAID.all}.`),
          event('tornado', 'Tornádo', `Jeho dráha je vidět předem. Koho chytí, toho odhodí až o ${TORNADO.toss[1]} dlaždic.`),
          event('kraken', 'Chobotnice', `Hlídá hluboké moře s rybami a loď, která se zdrží, stáhne pod hladinu. Za zabití je ${KRAKEN.gold} zlata.`),
        ],
      },
      {
        title: 'Dobré, většinou pro toho, kdo přijde první',
        rows: [
          event('rainbow', 'Duha', `Někdy přijde po bouřce. Pole pak chvíli nesou o ${Math.round((RAINBOW.boost - 1) * 100)} % rychleji.`),
          event('herd', 'Tah zvěře', 'Přes mapu přejde stádo srn. Pošli lovce.'),
          event('pilgrims', 'Poutníci', `${PILGRIMS.count === 2 ? 'Dva' : PILGRIMS.count} vesničané zadarmo, i když máš plnou populaci.`),
          event('wreck', 'Vrak lodi', `Na břehu leží ${WRECK.piles} hromádky zlata.`),
          event('whale', 'Velryba', 'Uvázla na břehu. Spousta jídla, ale kazí se.'),
          event('merchant', 'Kupec', `Dokud ho hlídá tvůj voják, platí ti zlato. Okrást ho jde o ${MERCHANT.gold}, ale příští nájezdníci pak půjdou na tebe.`),
          event('mercenary', 'Žoldák', `Silný voják u ohně. Kdo mu první dá ${MERCENARY.price} zlata, tomu patří.`),
          event('meteor', 'Meteorit', `Dopadne daleko od základen a zůstane po něm ${3 * METEOR.gold} zlata.`),
        ],
      },
    ],
  },
  {
    id: 'legends',
    name: 'Legendy',
    intro: 'Zapínají se v místnosti zvlášť. Na mapě pak stojí pár tajemných míst, každé nejvýš jednou a všem podobně daleko. Nejdřív je najdi a pak je na tobě, jestli to zkusíš.',
    groups: [
      {
        title: 'Místa na mapě',
        rows: [
          legend('altar', 'Obětiště', `Vesničan nebo mnich donese jídlo, dřevo nebo zlato a bůh ti ${ALTAR.lasts} sekund pomáhá. S každou další obětí roste šance, že ho rozzlobíš.`),
          legend('horse', 'Trojský kůň', `Rozbij ho. Je v něm ${HORSE.gold} zlata, nebo ${HORSE.soldiers} vojáků. Kdo stojí blízko a poslouchá, uslyší ťukání.`),
          legend('sword', 'Excalibur', `Pěší voják ho zkusí vytáhnout z kamene, šance je ${Math.round(SWORD.chance * 100)} %. Komu se to povede, je hrdina.`),
          legend('henge', 'Stonehenge', `Kdo má u kamenů jednotku a žádný nepřítel tam není, vidí ${HENGE.sight} dlaždic kolem.`),
          legend('lair', 'Dračí jeskyně', `Saň spí na ${LAIR.piles * LAIR.gold} zlata. Přijď s velkým vojskem, nebo ji nebuď.`),
        ],
      },
      {
        title: 'Kdo může přijít',
        rows: [
          legend('giant', 'Obr', `Pošle ho rozzlobený bůh, nebo přijde sám. Kdo ho pomůže skolit, dostane díl z ${GIANT.gold} zlata.`),
          legend('piper', 'Krysař', 'Odvádí ovce i vesničany. Pošli k němu vojáka a uteče.'),
          legend('sights', 'Výjevy', 'Ikaros, Nessie, Don Quijote a blaničtí rytíři. Jen pro radost, nic nedělají.'),
        ],
      },
    ],
  },
]
