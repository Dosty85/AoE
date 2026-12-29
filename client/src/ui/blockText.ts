import { AGE_NAME } from '@shared/data/ages'
import { TECHS } from '@shared/data/techs'
import { Block } from '@shared/sim/availability'

export function describeBlock(b: Block): string {
  if (b.why === 'population') return 'Plná populace, postav dům'
  if (b.why === 'unfinished') return 'Budova ještě není hotová'
  if (b.why === 'wrongBuilding') return 'Tahle budova tuhle jednotku necvičí'
  if (b.why === 'civ') return 'Tvůj národ to nemá'
  if (b.why === 'age') return `Potřebuješ ${AGE_NAME[b.age].toLowerCase()}`
  if (b.why === 'tech') return `Napřed ${TECHS[b.tech].name}`
  if (b.why === 'limit') return b.max === 1 ? 'Víc než jeden mít nejde' : `Nejvýš ${b.max} naráz`
  if (b.why === 'buildings') return `Do dalšího věku chybí budovy: ${b.left}`
  if (b.why === 'queued') return 'Už se zkoumá'
  if (b.why === 'noMarket') return 'Potřebuješ tržiště'
  if (b.why === 'notAlly') return 'Suroviny jde poslat jen spojenci'
  if (b.why === 'done') return 'Hotovo'
  const { wood, food, gold, stone } = b.missing
  const parts = [wood && `${wood} dřeva`, food && `${food} jídla`, gold && `${gold} zlata`, stone && `${stone} kamene`].filter(Boolean)
  return `Chybí ${parts.join(', ')}`
}
