import { BUILDINGS } from '@shared/data/buildings'
import { UNITS } from '@shared/data/units'
import type { Sprites } from '../render/sprites'
import { Icons } from '../ui/icons'

// Náhrada za druhy, které ještě nemají obrázek. Až budou všechny, soubor zmizí i se dvěma řádky ve view.ts.

function drawnAs(kind: string, art: Sprites): string {
  if (kind in UNITS) return kind in art.units ? kind : 'soldier'
  if (!(kind in BUILDINGS) || ['townCenter', 'house', 'barracks'].includes(kind)) return kind
  return BUILDINGS[kind as keyof typeof BUILDINGS].radius ? 'barracks' : 'house'
}

/** Obrázky, ve kterých nic nechybí. */
export function standIn(art: Sprites): Sprites {
  const name = (n: string): string => {
    const [kind, ...rest] = n.split('_')
    const size = kind === 'site' || kind === 'rubble' ? [String(Math.min(1, Number(rest[0])))] : rest
    return [drawnAs(kind, art), ...size].join('_')
  }
  return Object.assign(Object.create(art) as Sprites, {
    units: Object.fromEntries(Object.keys(UNITS).map((k) => [k, art.units[drawnAs(k, art)]])),
    get: (n: string) => art.get(name(n)),
    mask: (n: string) => art.mask(name(n)),
  })
}

/** Ikony, které u druhu bez obrázku vrátí prázdno. Panel pak napíše jméno. */
export class SafeIcons extends Icons {
  private missing = new Set<string>()

  override src(name: string): string {
    if (this.missing.has(name)) return ''
    try {
      return super.src(name)
    } catch {
      this.missing.add(name)
      return ''
    }
  }
}
