import { Block } from '@shared/sim/availability'

export function describeBlock(b: Block): string {
  if (b.why === 'population') return 'Plná populace, postav dům'
  if (b.why === 'unfinished') return 'Budova ještě není hotová'
  const { wood, food, gold } = b.missing
  const parts = [wood && `${wood} dřeva`, food && `${food} jídla`, gold && `${gold} zlata`].filter(Boolean)
  return `Chybí ${parts.join(', ')}`
}
