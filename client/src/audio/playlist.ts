// Nahrané skladby v client/public/music. Od každé jsou dvě verze.
// Když se soubor vymění pod stejným jménem, zvyš VERSION, prohlížeče si ho jinak nechají napořád.

const VERSION = 1
const SONGS = ['pochod-straze', 'pochod-dobyvatele', 'pochod-kralovstvi', 'vzdor-vysociny', 'straz-kralovstvi', 'pochod-nevidenych']
export const TRACKS: readonly string[] = SONGS.flatMap((song) => [`${song}-1`, `${song}-2`])
export const OPENING = 'pochod-straze-1' // hraje vždy první po spuštění

const REST = 8 // po kolika jiných skladbách se smí stejná vrátit

const songOf = (track: string): string => track.slice(0, -2)
export const trackUrl = (track: string): string => `music/${track}.mp3?v=${VERSION}`

/** Vrací další a další skladby: první je pevná, pak náhodně. Dvě verze téže skladby nejdou po sobě. */
export function rotation(random: () => number): () => string {
  let recent: string[] = []
  return () => {
    const fresh = TRACKS.filter((t) => !recent.includes(t) && songOf(t) !== songOf(recent[0] ?? ''))
    const next = recent.length ? fresh[Math.floor(random() * fresh.length)] : OPENING
    recent = [next, ...recent].slice(0, REST)
    return next
  }
}
