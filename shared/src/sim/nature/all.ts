import { fire } from './fire'
import { fog } from './fog'
import { herd } from './herd'
import { meteor } from './meteor'
import { pack } from './pack'
import { rainbow } from './rainbow'
import { RULES } from './registry'
import { storm } from './storm'
import { whale } from './whale'
import { wreck } from './wreck'

// Seznam všech událostí. Načítá ho nature.ts, takže nová se přidá jen sem.
Object.assign(RULES, { storm, fire, fog, pack, rainbow, herd, meteor, wreck, whale } satisfies typeof RULES)
