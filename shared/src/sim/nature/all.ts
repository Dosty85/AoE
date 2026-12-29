import { fire } from './fire'
import { rainbow } from './rainbow'
import { RULES } from './registry'
import { storm } from './storm'

// Seznam všech událostí. Načítá ho nature.ts, takže nová se přidá jen sem.
Object.assign(RULES, { storm, fire, rainbow } satisfies typeof RULES)
