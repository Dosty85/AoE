import { fire } from './fire'
import { fog } from './fog'
import { giant } from './giant'
import { herd } from './herd'
import { mercenary } from './mercenary'
import { merchant } from './merchant'
import { meteor } from './meteor'
import { pack } from './pack'
import { pilgrims } from './pilgrims'
import { raid } from './raid'
import { rainbow } from './rainbow'
import { RULES } from './registry'
import { storm } from './storm'
import { tornado } from './tornado'
import { whale } from './whale'
import { wreck } from './wreck'

// Seznam všech událostí. Načítá ho nature.ts, takže nová se přidá jen sem.
Object.assign(RULES, { storm, fire, fog, pack, rainbow, herd, meteor, wreck, whale, mercenary, merchant, pilgrims, raid, tornado, giant } satisfies typeof RULES)
