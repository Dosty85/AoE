import { describe, expect, it } from 'vitest'
import { EARLY, fingerprint, playTo, SEEDS, settingsFor } from '../tools/otisky'
import saved from './fixtures/otisky.json'

// Jen rychlý vzorek, celých 20 zápasů do konce ověřuje `npx tsx tools/otisky.ts --over`.
describe('příroda a legendy vypnuté', () => {
  it('bez přírody se zápas odehraje jako dřív', () => {
    const seeds = SEEDS.slice(0, 6)
    expect(seeds.map((s) => fingerprint(playTo(settingsFor(s), EARLY)))).toEqual(seeds.map((s) => saved[String(s) as keyof typeof saved].early))
  }, 60_000)
})
