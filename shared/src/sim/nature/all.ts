import { fire } from './fire'
import { fog } from './fog'
import { herd } from './herd'
import { mercenary } from './mercenary'
import { merchant } from './merchant'
import { pack } from './pack'
import { pilgrims } from './pilgrims'
import { rainbow } from './rainbow'
import { RULES } from './registry'
import { storm } from './storm'

// Seznam všech událostí. Načítá ho nature.ts, takže nová se přidá jen sem.
Object.assign(RULES, { storm, fire, fog, pack, rainbow, herd, mercenary, merchant, pilgrims } satisfies typeof RULES)
