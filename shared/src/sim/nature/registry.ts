import type { NatureKind } from '../../data/nature'
import type { Rule } from '../nature'

/** Co která událost dělá. Plánovač losuje jen z těch, které tu jsou. Plní ji all.ts. */
export const RULES: Partial<Record<NatureKind, Rule>> = {}
