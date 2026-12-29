import { fire } from './fire'
import { fog } from './fog'
import { herd } from './herd'
import { pack } from './pack'
import { rainbow } from './rainbow'
import { RULES } from './registry'
import { storm } from './storm'

// Seznam všech událostí. Načítá ho nature.ts, takže nová se přidá jen sem.
Object.assign(RULES, { storm, fire, fog, pack, rainbow, herd } satisfies typeof RULES)
