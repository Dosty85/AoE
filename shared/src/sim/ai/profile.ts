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
  firstAttack: number // s
  waveGap: number // s mezi vlnami
  wave: { first: number; growth: number; max: number } // počty vojáků
  army: number // víc vojáků necvičí
  all: boolean // do vlny jdou všichni, ne jen potřebný počet
  careful: boolean // útočí, až když mu to vychází, a prohranou vlnu stáhne
}

export const PROFILES: Record<Difficulty, Profile> = {
  easy: {
    think: 50,
    workers: 14,
    queue: 1,
    centers: 1,
    producers: 1,
    armyAt: 10,
    armyShare: 0.5,
    firstAttack: 480,
    waveGap: 75,
    wave: { first: 6, growth: 3, max: 15 },
    army: 18,
    all: false,
    careful: false,
  },
  medium: {
    think: 30,
    workers: 26,
    queue: 1,
    centers: 1,
    producers: 2,
    armyAt: 12,
    armyShare: 0.7,
    firstAttack: 300,
    waveGap: 75,
    wave: { first: 10, growth: 4, max: 30 },
    army: 45,
    all: true,
    careful: false,
  },
  hard: {
    think: 20,
    workers: 42,
    queue: 2,
    centers: 2,
    producers: 5,
    armyAt: 14,
    armyShare: 0.6,
    firstAttack: 240,
    waveGap: 30,
    wave: { first: 14, growth: 3, max: 40 },
    army: 200,
    all: true,
    careful: true,
  },
}
