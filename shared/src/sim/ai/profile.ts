import { Age } from '../../data/ages'
import { Difficulty } from '../../match'

/** Čím se obtížnosti liší. Pravidla i ceny mají všechny stejné, liší se jen rozhodováním. */
export interface Profile {
  think: number // kroků mezi rozhodnutími
  workers: number // kolik vesničanů chce mít
  queue: number // kolik jednotek drží ve frontě jedné budovy
  centers: number
  producers: number // nejvýš kolik budov cvičí vojáky
  armyAt: number // při kolika vesničanech začne cvičit vojáky
  armyShare: number // kolik vojáků chce na jednoho vesničana, než vesničany dokončí
  scoutAt: number // s, kdy začne hledat nepřátele
  firstAttack: number // s
  waveGap: number // s mezi vlnami
  wave: { first: number; growth: number; max: number } // počty vojáků
  army: number // víc vojáků necvičí
  ages: Partial<Record<Age, { workers: number; from: number }>> // s kolika vesničany a od které sekundy jde do dalšího věku
  kinds: 1 | 2 // z kolika druhů skládá vojsko
  rethink: number // s, jak často smí změnit druh vojáků
  upgrades: number // jak ochotně vylepšuje, 0 = vůbec
  rams: number // kolik beranidel chce s sebou
  castle: boolean // staví hrad
  all: boolean // do vlny jdou všichni, ne jen potřebný počet
  shelter: boolean // při velkém útoku schová vesničany do hlavní budovy
  help: boolean // jde bránit spojence
  hunt: boolean // loví srny a kance
  careful: boolean // útočí, až když mu to vychází, a prohranou vlnu stáhne
  gifts: 'home' | 'map' // pro které dary přírody si dojde: jen u základny, nebo po celé mapě
  trade: 'none' | 'hire' | 'all' // najímá žoldáky, a kdo umí všechno, i hlídá kupce
  offerings: number // kolikrát za zápas nejvýš obětuje bohovi
  dragon: number // s kolika vojáky jde na spící saň, 0 = nikdy
  dodge: 'none' | 'workers' | 'all' // kdo uhne z místa, kam uhodí blesk, a z dráhy tornáda
}

export const PROFILES: Record<Difficulty, Profile> = {
  // první zápas: dá čas se rozkoukat a stačí na něj klidné tempo
  beginner: {
    think: 60,
    workers: 10,
    queue: 1,
    centers: 1,
    producers: 1,
    armyAt: 9,
    armyShare: 0.4,
    scoutAt: 600,
    firstAttack: 900,
    waveGap: 180,
    wave: { first: 3, growth: 1, max: 8 },
    army: 8,
    ages: { feudal: { workers: 10, from: 720 } },
    kinds: 1,
    rethink: 240,
    upgrades: 0,
    rams: 0,
    castle: false,
    all: false,
    shelter: false,
    help: false,
    hunt: false,
    careful: false,
    gifts: 'home',
    trade: 'none',
    offerings: 0,
    dragon: 0,
    dodge: 'none',
  },
  easy: {
    think: 50,
    workers: 14,
    queue: 1,
    centers: 1,
    producers: 1,
    armyAt: 10,
    armyShare: 0.5,
    scoutAt: 240,
    firstAttack: 480,
    waveGap: 100,
    wave: { first: 6, growth: 5, max: 18 },
    army: 18,
    ages: { feudal: { workers: 12, from: 260 }, castle: { workers: 14, from: 590 } },
    kinds: 1,
    rethink: 240,
    upgrades: 0,
    rams: 0,
    castle: false,
    all: false,
    shelter: false,
    help: false,
    hunt: false,
    careful: false,
    gifts: 'home',
    trade: 'none',
    offerings: 0,
    dragon: 0,
    dodge: 'none',
  },
  medium: {
    think: 30,
    workers: 26,
    queue: 1,
    centers: 1,
    producers: 3,
    armyAt: 12,
    armyShare: 0.7,
    scoutAt: 120,
    firstAttack: 300,
    waveGap: 75,
    wave: { first: 10, growth: 4, max: 30 },
    army: 45,
    ages: { feudal: { workers: 16, from: 0 }, castle: { workers: 24, from: 0 }, imperial: { workers: 26, from: 780 } },
    kinds: 2,
    rethink: 60,
    upgrades: 0.6,
    rams: 2,
    castle: false,
    all: true,
    shelter: false,
    help: true,
    hunt: true,
    careful: false,
    gifts: 'map',
    trade: 'hire',
    offerings: 0,
    dragon: 0,
    dodge: 'workers',
  },
  hard: {
    think: 20,
    workers: 42,
    queue: 2,
    centers: 2,
    producers: 6,
    armyAt: 14,
    armyShare: 0.6,
    scoutAt: 75,
    firstAttack: 240,
    waveGap: 30,
    wave: { first: 14, growth: 3, max: 40 },
    army: 200,
    ages: { feudal: { workers: 16, from: 0 }, castle: { workers: 30, from: 0 }, imperial: { workers: 38, from: 0 } },
    kinds: 2,
    rethink: 20,
    upgrades: 0.7,
    rams: 4,
    castle: true,
    all: true,
    shelter: true,
    help: true,
    hunt: true,
    careful: true,
    gifts: 'map',
    trade: 'all',
    offerings: 2,
    dragon: 25,
    dodge: 'all',
  },
}

/** Povaha dá dvěma stejně silným soupeřům jiný styl. */
export type Temper = 'attacker' | 'builder' | 'balanced'

const TEMPERS: readonly Temper[] = ['balanced', 'attacker', 'builder']

/** Losuje se ze semínka zápasu. Lehký soupeř ani soupeř pro začátečníky útočník být nesmí. */
export function temperOf(seed: number, player: number, level: Difficulty): Temper {
  const mixed = Math.imul(seed ^ (player * 0x9e3779b1), 0x85ebca6b) >>> 16
  const temper = TEMPERS[mixed % TEMPERS.length]
  return (level === 'easy' || level === 'beginner') && temper === 'attacker' ? 'balanced' : temper
}

/** Úprava profilu podle povahy. Dřív, než má obtížnost v tabulce, neútočí ani útočník. */
function shade(p: Profile, temper: Temper): Profile {
  const { wave } = p
  if (temper === 'attacker') return { ...p, workers: Math.round(p.workers * 0.85), waveGap: p.waveGap * 0.7, wave: { ...wave, first: Math.round(wave.first * 0.8) } }
  if (temper === 'builder') return { ...p, workers: Math.round(p.workers * 1.15), firstAttack: p.firstAttack * 1.15 }
  return p
}

const shaded = Object.fromEntries(
  (Object.keys(PROFILES) as Difficulty[]).map((d) => [d, Object.fromEntries(TEMPERS.map((t) => [t, shade(PROFILES[d], t)]))]),
) as Record<Difficulty, Record<Temper, Profile>>

export const profileOf = (level: Difficulty, temper: Temper): Profile => shaded[level][temper]
