import type { Attack } from './defs'
import type { UnitDef } from './units'

/** Postava, která nepatří žádnému hráči: příšera, pocestný nebo dřevěný kůň. */
interface Figure {
  name: string
  hp: number
  attack?: Attack
  speed: number // 0 = z místa se nehne
  body: number
  water?: true
}

const figures = {
  kraken: { name: 'Chobotnice', hp: 300, speed: 0, body: 0.7, water: true }, // lodě nebije, stahuje je pod hladinu
  giant: { name: 'Obr', hp: 900, attack: { damage: 25, type: 'melee', range: 1.5, reload: 2, blast: 1 }, speed: 2, body: 0.6 }, // vede ho nature/giant.ts
  san: { name: 'Saň', hp: 1200, attack: { damage: 30, type: 'melee', range: 4, reload: 2, blast: 1, splash: 15, shot: 'fire', lead: true, versus: { building: 0.2 } }, speed: 2.4, body: 0.6 },
  trojanHorse: { name: 'Trojský kůň', hp: 300, speed: 0, body: 0.6 },
  merchant: { name: 'Kupec', hp: 60, speed: 1.8, body: 0.38 },
  piper: { name: 'Krysař', hp: 40, speed: 2, body: 0.22 },
} satisfies Record<string, Figure>

export type WildKind = keyof typeof figures
export const WILD_KINDS = Object.keys(figures) as WildKind[]

const convert = ({ name, hp, attack, speed, body, water }: Figure): UnitDef => ({
  name,
  cost: {},
  time: 0,
  hp,
  armour: { melee: 0, pierce: 0 },
  attack: attack ?? null,
  sight: 7,
  classes: [],
  domain: water ? 'water' : 'land',
  age: 'dark',
  garrison: 0,
  speed,
  body,
  trainedAt: 'townCenter',
  worker: false,
  aggressive: !!attack,
  healable: false,
})

/** Postavy bez hráče jako jednotky. V UNIT_KINDS schválně nejsou, nikdo je necvičí. */
export const WILD_UNITS = Object.fromEntries(WILD_KINDS.map((k) => [k, convert(figures[k])])) as Record<WildKind, UnitDef>
