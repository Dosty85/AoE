import type { UnitDef } from './units'

/** Jak se zvíře chová: ovce patří tomu, kdo ji našel, srna utíká, kanec se brání, vlk útočí sám. */
export type Nature = 'tame' | 'shy' | 'fierce' | 'hunter'

interface Beast {
  name: string
  nature: Nature
  meat: number // jídlo z jednoho kusu, vlk žádné nemá
  rot: number // kolik ho za sekundu zkazí
  hp: number
  damage?: number
  speed: number
  body: number
}

const beasts = {
  sheep: { name: 'Ovce', nature: 'tame', meat: 100, rot: 0.25, hp: 7, speed: 1.75, body: 0.24 },
  turkey: { name: 'Krocan', nature: 'tame', meat: 100, rot: 0.25, hp: 7, speed: 1.75, body: 0.2 },
  deer: { name: 'Srna', nature: 'shy', meat: 140, rot: 0.25, hp: 5, speed: 3, body: 0.26 },
  boar: { name: 'Kanec', nature: 'fierce', meat: 340, rot: 0.4, hp: 75, damage: 7, speed: 2.7, body: 0.3 },
  wolf: { name: 'Vlk', nature: 'hunter', meat: 0, rot: 0, hp: 25, damage: 3, speed: 2.8, body: 0.24 },
  whale: { name: 'Velryba', nature: 'shy', meat: 600, rot: 0.4, hp: 0, speed: 0, body: 0.9 }, // moře ji vyplaví už mrtvou
} satisfies Record<string, Beast>

export type AnimalKind = keyof typeof beasts
export const ANIMAL_KINDS = Object.keys(beasts) as AnimalKind[]
export const ANIMALS: Record<AnimalKind, Beast> = beasts

const convert = ({ name, hp, damage, speed, body }: Beast): UnitDef => ({
  name,
  cost: {},
  time: 0,
  hp,
  armour: { melee: 0, pierce: 0 },
  attack: damage ? { damage, type: 'melee', range: 1.3, reload: 1 } : null,
  sight: 7,
  classes: [],
  domain: 'land',
  age: 'dark',
  garrison: 0,
  speed,
  body,
  trainedAt: 'townCenter',
  worker: false,
  aggressive: false, // o útoku rozhoduje sim/wildlife.ts
  healable: false,
})

/** Zvířata jako jednotky. V UNIT_KINDS schválně nejsou, nikdo je necvičí. */
export const ANIMAL_UNITS = Object.fromEntries(ANIMAL_KINDS.map((k) => [k, convert(beasts[k])])) as Record<AnimalKind, UnitDef>
