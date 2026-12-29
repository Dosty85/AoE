// Tabulky jednotek, budov a technologií mají původní čísla z docs/plan/09. Naše hra je rychlejší,
// o kolik, to určují jen tyhle násobky.
export const TEMPO = { train: 0.25, build: 0.3, research: 0.3, speed: 2.5, reload: 0.5 } as const

/** Celé sekundy, aspoň jedna. */
export const seconds = (original: number, times: number): number => Math.max(1, Math.round(original * times))
export const hundredths = (v: number): number => Math.round(v * 100) / 100
