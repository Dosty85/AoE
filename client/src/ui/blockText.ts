import { Block } from '@shared/sim/availability'

export function describeBlock(b: Block): string {
  if (b.why === 'population') return 'Plná populace, postav dům'
  if (b.why === 'unfinished') return 'Budova ještě není hotová'
  if (b.why === 'wrongBuilding') return 'Tahle budova tuhle jednotku necvičí'
  const { wood, food, gold, stone } = b.missing
  const parts = [wood && `${wood} dřeva`, food && `${food} jídla`, gold && `${gold} zlata`, stone && `${stone} kamene`].filter(Boolean)
  return `Chybí ${parts.join(', ')}`
}
