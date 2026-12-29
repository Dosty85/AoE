import { CivId } from './match'

// Národy, ze kterých se vybírá v místnosti. Klíč posílá klient, server pustí jen ty odsud.
export const CIVS: Record<string, { name: string; hint: string }> = {
  britons: { name: 'Britové', hint: 'Lučištníci s větším dosahem: drž si odstup a střílej první.' },
  franks: { name: 'Frankové', hint: 'Silná těžká jízda a levné hrady: přežij začátek a pak přijeď s rytíři.' },
  vikings: { name: 'Vikingové', hint: 'Odolná pěchota a levné válečné lodě: nejlepší volba na mapy s vodou.' },
  byzantines: { name: 'Byzantinci', hint: 'Pevné budovy a levné protijednotky: braň se a trestej chyby soupeře.' },
  saracens: { name: 'Saracéni', hint: 'Velbloudi proti jízdě, rychlá těžba zlata a galéry: pouštní armáda, která umí i na moře.' },
  mongols: { name: 'Mongolové', hint: 'Rychlý lov a jízdní lučištníci: udeř, ustup a udeř znovu.' },
  mayans: { name: 'Mayové', hint: 'Levní lučištníci a suroviny, které vydrží déle: bez koní, zato v džungli doma.' },
  bohemians: { name: 'Čechové', hint: 'Husitské vozy, silní kopiníci a doly s vylepšením zdarma: pomalý, ale tvrdý postup.' },
  brnane: { name: 'Brňané', hint: 'Šalinou na soupeře, drak z radnice a zvony, které zvoní poledne už v jedenáct.' },
  prazaci: { name: 'Pražáci', hint: 'Sto věží, davy turistů a drahé bydlení. Když dojde na nejhorší, vstane Golem.' },
}

export const DEFAULT_CIV: CivId = 'britons'

/** Národ se vylosuje až při startu. Do zápasu se tahle hodnota nikdy nedostane, viz drawCivs(). */
export const RANDOM_CIV: CivId = 'random'
export const isCivChoice = (id: unknown): id is CivId => typeof id === 'string' && (id === RANDOM_CIV || Object.hasOwn(CIVS, id))
/** Jméno a popis volby do místnosti. */
export const civChoice = (id: CivId): { name: string; hint: string } => CIVS[id] ?? { name: 'Náhodný národ', hint: 'Vylosuje se při startu, do té doby ho nezná nikdo.' }
