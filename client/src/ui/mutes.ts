/** Barvy ztlumených hráčů. Barvu má v zápase každý jinou. Platí do konce zápasu a jen u mě. */
export const mutes = new Set<number>()

export function toggleMute(color: number): void {
  if (!mutes.delete(color)) mutes.add(color)
}
