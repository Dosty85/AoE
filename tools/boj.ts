// Bitvy stejně drahých oddílů bez obrazovky: kdo koho poráží a kolik mu zbude.
//   npx tsx tools/boj.ts                                  celá tabulka protijednotek
//   npx tsx tools/boj.ts castle crossbowman:knight        jen vybrané dvojice v daném věku
//   npx tsx tools/boj.ts castle pikeman+crossbowman:longSwordsman   přední řada a za ní střelci
// N=40 počet bitev, FROM=1 první semínko, SMITH=1 s vylepšením z kovárny, GAP=10 pevný odstup, HOLD=1 první oddíl čeká
import type { Age } from '../shared/src/data/ages'
import { Series, Troop, series } from '../tests/battle'
import { PAIRS } from '../tests/counters'

const { N = '20', FROM = '1', SMITH, GAP, HOLD } = process.env
const pct = (v: number): string => `${Math.round(v * 100)}`.padStart(3)
const show = (r: Series): string => `${pct(r.wins)} % výher, zbylo ${pct(r.left)} : ${pct(r.theirs)}, ${r.seconds.toFixed(0)} s`

const [age, ...named] = process.argv.slice(2)
const pairs = named.length ? named.map((p) => [age as Age, ...(p.split(':') as [Troop, Troop])] as const) : PAIRS.filter((p) => !age || p[0] === age)
for (const [when, a, b] of pairs) {
  const set = { age: when, smith: !!SMITH, hold: !!HOLD, ...(GAP && { gap: Number(GAP) }) }
  const out = [700, 2100].map((budget) => show(series(a, b, { ...set, budget }, Number(N), Number(FROM))))
  console.log(`${when.padEnd(8)} ${`${a} × ${b}`.padEnd(44)} 700: ${out[0]} | 2100: ${out[1]}`)
}
