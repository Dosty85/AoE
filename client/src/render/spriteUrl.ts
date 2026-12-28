declare const __SPRITES__: string | undefined
const version = typeof __SPRITES__ === 'undefined' ? '' : `?v=${__SPRITES__}`

/** Adresa obrázku s otiskem sady. Prohlížeč si ho nechá, dokud se grafika nezmění. */
export const spriteUrl = (file: string): string => `sprites/${file}${version}`
