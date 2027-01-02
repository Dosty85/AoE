import { SIM_HZ } from '@shared/constants'
import { ANIMALS } from '@shared/data/animals'
import { UNITS } from '@shared/data/units'
import { needsWork } from '@shared/sim/build'
import { isMonk } from '@shared/sim/monk'
import { RELIC_GOLD, isMonastery } from '@shared/sim/relics'
import { canSee, seesTile } from '@shared/sim/sight'
import { Entity, GameState, Mode, buildProgress, defOf, entityById, isAnimal, isUnit, isWorker } from '@shared/sim/state'
import { buildingDef, defFor, economyOf } from '@shared/sim/stats'
import { afloat } from '@shared/sim/water'
import { isDown, isLured, isSpared, isWild } from '@shared/sim/wild'
import { isCarcass } from '@shared/sim/wildlife'
import { GameMap, ResourceKind } from '@shared/types'
import { number } from './facts'
import { textOf } from './names'
import { says } from './newsText'

export interface UnitInfo {
  name: string
  hp: number
  maxHp: number
  stats: { label: string; value: string }[] // „4+1“ = základ a co přidal národ a výzkum
  load: { kind: ResourceKind; amount: number; max: number } | null
  notes: string[]
}

const MODE_TEXT: Record<Mode, string> = {
  packed: 'Složený, může jet',
  unpacking: 'Rozkládá se',
  unpacked: 'Rozložený, může střílet',
  packing: 'Skládá se',
}

const plus = (base: number, now: number): string => {
  const extra = Math.round((now - base) * 10) / 10
  return number(base) + (extra ? (extra > 0 ? '+' : '−') + number(Math.abs(extra)) : '')
}

function statsOf(state: GameState, e: Entity): UnitInfo['stats'] {
  const base = defOf(e.kind)
  const now = defFor(state, e)
  const stats: UnitInfo['stats'] = []
  if (isAnimal(e.kind) && ANIMALS[e.kind].meat) stats.push({ label: 'Jídlo', value: number(e.food) })
  if (base.attack && now.attack) stats.push({ label: 'Útok', value: plus(base.attack.damage, now.attack.damage) })
  if (!isCarcass(e)) stats.push({
    label: 'Brnění',
    value: `${plus(base.armour.melee, now.armour.melee)} / ${plus(base.armour.pierce, now.armour.pierce)}`,
  })
  if (base.attack && now.attack && base.attack.range >= 2) stats.push({ label: 'Dosah', value: plus(base.attack.range, now.attack.range) })
  return stats
}

/** Kam jde na návštěvu: k legendárnímu místu, nebo za pocestným. */
function visiting(state: GameState, { goal }: Entity): string {
  const site = goal?.type === 'visit' && state.seenSites.find((s) => s.id === goal.targetId)
  if (!site) return 'Jde vyjednávat'
  return site.kind === 'altar' ? 'Nese oběť bohům' : 'Jde k meči v kameni'
}

/** Co jednotka zrovna dělá. Vychází jen z toho, co klient ví i po síti. */
function doing(state: GameState, e: Entity): string {
  if (isDown(e)) return afloat(e.kind) ? 'Točí s ní vichr' : `Leží, vstane za ${Math.ceil(e.stun)} s`
  if (e.stun > 0) return `Stojí jako socha: ${Math.ceil(e.stun)} s`
  if (e.heldBy !== null) return `Drží ji chobotnice, stáhne ji za ${Math.max(0, Math.ceil((e.heldUntil - state.tick) / SIM_HZ))} s`
  if (isLured(e)) return 'Jde za krysařem a neposlouchá'
  if (e.relics) return e.task === 'garrison' ? 'Nese relikvii do kláštera' : 'Nese relikvii'
  if (e.task === 'relic') return 'Jde pro relikvii'
  if (e.task === 'garrison') return 'Jde se schovat'
  if (e.act === 'pull') return 'Tahá meč z kamene'
  if (e.task === 'visit') return visiting(state, e)
  if (isUnit(e.kind) && UNITS[e.kind].unpacked && e.act !== 'fight') return MODE_TEXT[e.mode]
  if (e.task === 'bombard') return e.act === 'fight' ? 'Střílí na zem' : 'Jede na dostřel'
  if (e.act === 'fight') {
    if (!isMonk(e)) return 'Bojuje'
    const to = e.target === null ? undefined : entityById(state, e.target)
    if (!to) return 'Káže'
    return to.owner === e.owner ? 'Léčí' : 'Přemlouvá'
  }
  if (e.task === 'attackMove') return 'Útočí za pochodu'
  if (e.task === 'patrol') return 'Hlídkuje'
  if (e.task === 'guard') return 'Doprovází'
  if (e.goal?.type === 'visit' && entityById(state, e.goal.targetId)?.kind === 'piper') return 'Jde zahnat krysaře'
  if (e.task === 'build') return e.act === 'chop' ? 'Staví' : 'Jde stavět'
  if (e.act === 'chop') return 'Kácí strom'
  if (e.act === 'mine') return e.carryKind === 'stone' ? 'Těží kámen' : 'Těží zlato'
  if (e.act === 'forage') return 'Sklízí jídlo'
  if (e.act === 'walk') return 'Jde'
  return e.task === 'gather' ? 'Čeká na práci' : isWorker(e) ? 'Nemá co dělat' : 'Stojí'
}

/** Úkol cizí jednotky klient nezná, pozná jen to, co je vidět na ní. */
function seenDoing(state: GameState, e: Entity): string {
  if (e.act === 'chop' || (e.act === 'mine' && !e.carryKind)) return 'Pracuje'
  return isWorker(e) && e.act === 'idle' ? 'Stojí' : doing(state, e)
}

const LOCKED = 'Zamčená, neprojde nikdo'

function foreignNotes(state: GameState, me: number, e: Entity): string[] {
  const notes: string[] = []
  if (isUnit(e.kind)) notes.push(seenDoing(state, e))
  else if (!canSee(state, me, e)) notes.push('Tak vypadala, když jsi ji viděl naposledy')
  if (e.buildLeft > 0) notes.push(`Staví se: ${Math.floor(buildProgress(e) * 100)} %`)
  if (e.locked) notes.push(LOCKED)
  return [...notes, 'Čísla bez vylepšení, ta u cizích neznáš']
}

function notesOf(state: GameState, e: Entity, me: number): string[] {
  if (isLured(e) && isAnimal(e.kind)) return [doing(state, e)]
  if (isAnimal(e.kind) || isWild(e.kind) || isSpared(state, e)) return [textOf(e).hint]
  if (e.owner !== me) return foreignNotes(state, me, e)
  if (isUnit(e.kind)) {
    const words = says(e.kind)
    return words ? [doing(state, e), words] : [doing(state, e)]
  }
  if (e.buildLeft > 0) return [`Staví se: ${Math.floor(buildProgress(e) * 100)} %`]
  const p = state.players[e.owner]
  const { pop, farm, arrows, maxArrows } = buildingDef(p, e.kind)
  const notes: string[] = []
  if (pop) notes.push(`Populace +${pop}`)
  if (farm) notes.push(`Zbývá jídla: ${Math.ceil(e.food)} z ${economyOf(p).farmFood}`)
  if (arrows && maxArrows > 1) notes.push(`Šípů najednou: ${Math.min(maxArrows, arrows + e.garrison.length)}`)
  if (isMonastery(e)) notes.push(e.relics ? `Relikvie: ${e.relics}, zlato +${number(e.relics * RELIC_GOLD)}/s` : 'Žádná relikvie')
  if (e.locked) notes.push(LOCKED)
  if (needsWork(e)) notes.push('Poškozená, vesničan ji opraví')
  return notes
}

/** Co ukázat o jedné jednotce nebo budově. U cizí (`me` není její majitel) jen to, co je na ní vidět. */
export function unitInfo(state: GameState, e: Entity, me = e.owner): UnitInfo {
  const amount = Math.floor(e.carry)
  const spared = isSpared(state, e) // zranit ho nejde, tak ať jeho čísla neklamou
  return {
    name: e.heroName ? `${e.heroName}, hrdina` : textOf(e).name,
    hp: Math.ceil(e.hp),
    maxHp: spared ? 0 : e.maxHp,
    stats: spared ? [] : statsOf(state, e),
    load: e.owner === me && amount > 0 && e.carryKind ? { kind: e.carryKind, amount, max: economyOf(state.players[e.owner]).carry } : null,
    notes: e.heroName ? [`${textOf(e).name} s Excaliburem`, ...notesOf(state, e, me)] : notesOf(state, e, me),
  }
}

const DEPOSIT: Record<ResourceKind, string> = { wood: 'Strom', food: 'Keř s bobulemi', gold: 'Ložisko zlata', stone: 'Ložisko kamene' }

export interface ResourceInfo {
  name: string
  kind: ResourceKind
  left: number
}

/** Co ukázat o stromu, ložisku, keři nebo hejnu na dlaždici. */
export function resourceInfo({ tiles }: GameMap, tile: number): ResourceInfo | null {
  const { resource, terrain, amount } = tiles[tile]
  if (!resource) return null
  return { name: resource === 'food' && terrain === 'water' ? 'Hejno ryb' : DEPOSIT[resource], kind: resource, left: Math.ceil(amount) }
}

/** Co panel napíše pod jméno zdroje. */
export function resourceNotes(state: GameState, me: number, tile: number): string[] {
  const { size } = state.map
  return seesTile(state, me, tile % size, Math.floor(tile / size)) ? [] : ['Teď sem nevidíš, může tu zbývat míň']
}
