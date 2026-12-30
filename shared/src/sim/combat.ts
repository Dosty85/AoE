import { HELP_RANGE, LEASH, SIM_HZ, WORKER_LEASH } from '../constants'
import { BuildingDef } from '../data/buildings'
import { Attack } from '../data/defs'
import { GIANT } from '../data/nature'
import { UNITS, UnitDef } from '../data/units'
import { Entity, GameState, Vec, clearOrders, defOf, entityById, footprintDist, isAnimal, isUnit, isWorker, setBuildingBlocked } from './state'
import { findPath, walkable } from './pathfinding'
import { payBounty } from './customs'
import { allied, hostile } from './diplomacy'
import { letOut } from './garrison'
import { guards } from './guard'
import { weaponFor } from './hunt'
import { openHorse } from './legends/horse'
import { returnSword } from './legends/sword'
import { leaveHoard, shrugsOff } from './legends/lair'
import { sendHome } from './legends/led'
import { Hurt, dist, hurtsOwnMore, landShots, launch, smash } from './shots'
import { payRaider } from './nature/band'
import { countDamage, payShares, pound } from './nature/giant'
import { BY_NATURE, isSacred } from './nature/harm'
import { endKraken, sparesKraken } from './nature/kraken'
import { Nearby } from './nearby'
import { isFree } from './plan'
import { dropRelics } from './relics'
import { countFall } from './score'
import { canSee, lostSight } from './sight'
import { onFreeTile, spotFinder } from './spots'
import { REACH_SLACK, goBack, inReach, leashOf, placeOf, returning, takes } from './stance'
import { defFor } from './stats'
import { bombard } from './bombard'
import { afloat, groundFor } from './water'
import { beastSpares, isNumb, isSpared, leaveAlone } from './wild'
import { isCarcass, layDown, provoke } from './wildlife'

export { damageTo } from './shots'

const SCAN_EVERY = 4 // kroků mezi rozhlédnutími nečinné jednotky
const WAIT_RANGE = 3 // o kolik dál čeká, kdo se k cíli nevejde
const REPATH = 0.4 // s, nejkratší čas mezi hledáním cesty za pohyblivým cílem
const WAIT = 1 // s, za jak dlouho zkusí volné místo znovu, kdo se nevešel
const CALM = 5 // s bez zásahu, než se jednotka začne sama léčit
const GIVE_UP = 2 // s, na jak dlouho nechá být cíl, který vzdal
const GRUDGE = 10 // s, jak dlouho jde saň po tom, kdo ji zasáhl, než se obrátí po dalším
const STEP_BACK = 1 // s, jak často ustupuje střelec, který má nepřítele moc blízko
const DANGER = 3 // blíž než tolik dlaždic si střelec nikoho zblízka nepustí, když má kam ustoupit
const STEADY = 0.2 // s, jak dlouho před výstřelem stojí a míří, tím ho pronásledovatel dohání
const KEEP_BACK = 8 // dál od místa, kde boj začal, už necouvá
const RETREAT = 2 // o kolik dlaždic najednou couvne
const AROUND = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]] as const

const isWall = (e: Entity): boolean => defOf(e.kind).classes.includes('wall')

/** Nejbližší nepřítel v dohledu, kterého hráč opravdu vidí a na kterého jednotka podle postoje smí. Jednotky mají přednost před budovami, zdi jsou poslední. Beranidla si vybírají jen budovy, `walls` hledá jen zdi. */
function enemyInSight(state: GameState, near: Nearby, e: Entity, sight: number, min = 0, walls = false): Entity | null {
  const onlyBuildings = walls || (isUnit(e.kind) && UNITS[e.kind].siege)
  return near.best(e, sight, (o) => {
    // většina je daleko, tu vyřadí jedno odečtení
    if (Math.abs(o.x - e.x) > sight + o.radius || o.hp <= 0 || leaveAlone(o) || !hostile(state, e.owner, o.owner) || sparesKraken(state, e, o)) return Infinity
    const unit = isUnit(o.kind)
    if ((unit && onlyBuildings) || outOfReach(e, o)) return Infinity
    const wall = isWall(o)
    if (walls && !wall) return Infinity
    const d = footprintDist(o, e.x, e.y)
    if (d >= sight || d < min || !takes(state, e, o) || !canSee(state, e.owner, o)) return Infinity
    return unit ? d : wall ? d + 2 * sight : d + sight
  })
}

/** Na cizí loď z břehu nebo na břeh z lodi má smysl mířit, jen když je to kousek. Bez toho by čekal na nedostupný cíl. */
function outOfReach(e: Entity, o: Entity): boolean {
  if (!isUnit(e.kind) || afloat(e.kind) === afloat(o.kind)) return false
  const range = UNITS[e.kind].attack?.range ?? 0
  return footprintDist(o, e.x, e.y) > (range < 2 ? range + REACH_SLACK : range + WAIT_RANGE)
}

/** Pustí se do cíle sám od sebe. Úkol mu zůstane, vrátí se k němu po boji. */
function engage(state: GameState, e: Entity, foe: Entity): void {
  const { x, y } = e.stance === 'defensive' ? placeOf(e) : e
  Object.assign(e, { target: foe.id, seenAt: state.tick, home: { x, y }, aim: null, path: [], pathCd: 0 })
}

function endFight(e: Entity): void {
  Object.assign(e, { target: null, home: null, aim: null, path: [] })
}

/** Nechá cíl být a jde zpátky, odkud vyběhl. */
function giveUp(state: GameState, e: Entity): void {
  const { home } = e
  endFight(e)
  e.pathCd = GIVE_UP
  if (e.gather?.animal !== undefined) clearOrders(e) // kořist, ke které se nedá dojít
  if (e.stance === 'defensive') goBack(state, e, home)
  else if (home && e.task === 'idle' && e.stance !== 'stand') e.path = findPath(groundFor(state.map, e), e.x, e.y, home.x, home.y)
}

/** Volný a bez dalšího rozkazu ve frontě: smí si sám najít boj. */
const idle = (e: Entity): boolean => e.task === 'idle' && isFree(e) && !e.plan.length
const aggressive = (e: Entity): boolean => isUnit(e.kind) && UNITS[e.kind].aggressive

/** Saň se od cíle, na kterého nedosáhne, obrátí po tom, kdo ji zasáhl. Po něm pak chvíli jde, ať ji dva střelci nerozkmitají. */
function turns(state: GameState, e: Entity, now: Entity, foe: Entity): boolean {
  if (!e.leash || now === foe || inReach(state, e, now)) return false
  return e.grudge?.foe !== now.id || state.tick >= e.grudge.until
}

/** Napadená jednotka se brání, nečinní vojáci poblíž jí pomůžou, i spojenečtí, a její doprovod odkudkoli. Kdo je spojenec obou, zůstane stranou. */
function alarm(state: GameState, victim: Entity, foe: Entity): void {
  for (const o of state.entities) {
    if (!allied(state, o.owner, victim.owner) || !hostile(state, o.owner, foe.owner) || !aggressive(o) || o.neutral || o.pathCd > 0) continue
    const helps = idle(o) ? o === victim || dist(o, victim) <= HELP_RANGE : guards(o, victim)
    if (helps && takes(state, o, foe, true)) engage(state, o, foe)
  }
  if (!isUnit(victim.kind) || victim.hp <= 0 || !defOf(victim.kind).attack) return
  if (victim.task === 'bombard' || !takes(state, victim, foe, true)) return
  if (isWorker(victim) && !isUnit(foe.kind)) return // na věže se s motykou nechodí
  const now = victim.target === null ? undefined : entityById(state, victim.target)
  const turned = !!now && turns(state, victim, now, foe)
  // od budovy, kterou si vybral sám, se obrátí proti jednotce
  if (now && !turned && !(victim.home && !isUnit(now.kind) && isUnit(foe.kind))) return
  const ordered = victim.task === 'idle' && (victim.path.length > 0 || victim.plan.length > 0) && !now && !returning(victim) // přesun na rozkaz hráče
  if (ordered || (victim.pathCd > 0 && !turned)) return
  engage(state, victim, foe)
  if (victim.leash) victim.grudge = { foe: foe.id, until: state.tick + GRUDGE * SIM_HZ }
}

const hurt: Hurt = (state, target, damage, owner, by) => {
  const wild = owner < 0 && state.nature !== null // bez přírody škodí zvířata jako vždycky
  if (wild && isSacred(target)) return
  if (isNumb(state, target) || (by && shrugsOff(state, target, by))) return
  if (target.kind === 'giant') countDamage(state, target, owner, damage)
  target.hp -= damage
  target.hurtAt = state.tick
  target.hurtBy = wild ? BY_NATURE : owner
  // kdo šel za krysařem, ten se zásahem probere
  const led = target.hp > 0 ? target.led : undefined
  if (led) clearOrders(target)
  if (by && hostile(state, by.owner, target.owner)) {
    if (isAnimal(target.kind)) provoke(state, target, by)
    else if (!target.neutral && target.kind !== 'kraken' && target.kind !== 'giant') alarm(state, target, by)
  }
  if (led && target.target === null) sendHome(state, target, led) // nebrání se, jde domů
}

function strike(state: GameState, e: Entity, target: Entity, attack: Attack): void {
  if (attack.selfDestruct && e.hp <= 0) return // potopená už nevybuchne
  e.atkCd = attack.reload
  if (attack.shot) launch(state, e, target, attack)
  else smash(state, e, target, attack, hurt)
  if (attack.selfDestruct) Object.assign(e, { hp: 0, hurtBy: -1 })
}

function buildingFight(state: GameState, b: Entity, def: BuildingDef, attack: Attack): void {
  if (b.buildLeft > 0 || b.atkCd > 0) return
  let foe = b.target === null ? undefined : entityById(state, b.target)
  if (!foe || foe.hp <= 0 || foe.neutral || !hostile(state, b.owner, foe.owner) || footprintDist(b, foe.x, foe.y) > attack.range || !canSee(state, b.owner, foe)) {
    foe = nearestAround(state, b, attack.range)
    b.target = foe?.id ?? null
  }
  if (!foe) return
  b.atkCd = attack.reload
  const arrows = Math.min(def.maxArrows, def.arrows + b.garrison.length)
  for (let i = 0; i < arrows; i++) launch(state, b, foe, attack)
}

/** Nejbližší nepřátelská jednotka od půdorysu budovy. */
function nearestAround(state: GameState, b: Entity, range: number): Entity | undefined {
  let best: Entity | undefined
  let bd = range
  for (const o of state.entities) {
    if (Math.abs(o.x - b.x) > range + b.radius || o.hp <= 0 || !isUnit(o.kind) || leaveAlone(o) || !hostile(state, b.owner, o.owner) || sparesKraken(state, b, o)) continue
    const d = footprintDist(b, o.x, o.y)
    if (d <= bd && canSee(state, b.owner, o)) {
      bd = d
      best = o
    }
  }
  return best
}

/** Místo dál od nepřítele, kam střelec ustoupí. Prázdná cesta = není kam. */
export function retreat(state: GameState, e: Entity, foe: Entity, step: number): Vec[] {
  const map = groundFor(state.map, e)
  let best: Vec | null = null
  let bd = dist(e, foe) + 0.5
  for (const [dx, dy] of AROUND) {
    const [x, y] = [Math.round(e.x + dx * step), Math.round(e.y + dy * step)]
    const d = dist({ x, y }, foe)
    if (d <= bd || !walkable(map, x, y)) continue
    bd = d
    best = { x, y }
  }
  return best ? findPath(map, e.x, e.y, best.x, best.y) : []
}

/** Nepřítel je blíž než minimální dosah: vezme si jiný cíl, nebo ustoupí. */
function tooClose(state: GameState, near: Nearby, e: Entity, foe: Entity, sight: number, min: number): void {
  if (e.pathCd > 0 || (e.path.length && !e.aim)) return // už ustupuje
  e.pathCd = STEP_BACK
  const other = e.home && enemyInSight(state, near, e, sight, min)
  if (other) Object.assign(e, { target: other.id, aim: null, path: [] })
  else Object.assign(e, { aim: null, path: retreat(state, e, foe, min + 1) })
}

/** Nejbližší nepřítel, který bije zblízka a je skoro u střelce. */
function chaser(state: GameState, near: Nearby, e: Entity): Entity | null {
  return near.best(e, DANGER, (o) => {
    if (Math.abs(o.x - e.x) >= DANGER || o.hp <= 0 || !isUnit(o.kind) || isWorker(o) || o.neutral || !hostile(state, e.owner, o.owner)) return Infinity
    const { attack } = UNITS[o.kind]
    const d = dist(o, e)
    return !attack || attack.shot || d >= DANGER || !canSee(state, e.owner, o) ? Infinity : d
  })
}

/** Střelec, který si boj vybral sám, mezi ranami couvá před tím, kdo ho dobíhá. True = zrovna ustupuje. */
function fallBack(state: GameState, near: Nearby, e: Entity, def: UnitDef): boolean {
  if (!e.home || e.stance === 'stand' || e.atkCd <= STEADY || !def.classes.includes('archer')) return false
  if (e.path.length && !e.aim) return true
  if (e.pathCd > 0 || dist(e, e.home) > leashOf(e, KEEP_BACK) - (e.stance === 'defensive' ? RETREAT : 0)) return false
  const foe = chaser(state, near, e)
  if (!foe) return false
  e.pathCd = REPATH
  const path = retreat(state, e, foe, RETREAT)
  if (path.length) Object.assign(e, { aim: null, path })
  return path.length > 0
}

/** Může střílet hned? Trebuchet se napřed rozloží. */
function ready(e: Entity, def: UnitDef): boolean {
  if (!def.unpacked || e.mode === 'unpacked') return true
  if (e.mode === 'packed') Object.assign(e, { mode: 'unpacking', modeCd: def.unpacked.time })
  return false
}

/** Platí ještě cíl? Kdo si ho vybral sám, nechá být i toho, z koho se mezitím stal neutrál, a chobotnici, která loď pustila. */
function stillFoe(state: GameState, e: Entity, foe: Entity): boolean {
  if (foe.hp <= 0 || (foe.neutral && (e.home !== null || isSpared(state, foe)))) return false
  if (beastSpares(e, foe) || (e.home !== null && sparesKraken(state, e, foe))) return false
  return hostile(state, e.owner, foe.owner) || (foe.owner === e.owner && isAnimal(foe.kind))
}

function unitFight(state: GameState, near: Nearby, e: Entity, def: UnitDef, weapon: Attack): void {
  if (e.task === 'bombard') return bombard(state, e, def, weapon)
  let attack = weapon
  const sight = Math.max(def.sight, attack.range, 2 * (e.ambush?.within ?? 0)) // při přepadení dohlédne i na druhou stranu svého místa
  let foe = e.target === null ? undefined : entityById(state, e.target)
  if (e.target !== null && (!foe || !stillFoe(state, e, foe))) {
    const { home } = e
    endFight(e)
    goBack(state, e, home)
    foe = undefined
  }
  if (!foe) {
    const looks = e.task === 'attackMove' || e.task === 'patrol' || (aggressive(e) && (idle(e) || returning(e)))
    if (!looks || e.pathCd > 0 || (state.tick + e.id) % SCAN_EVERY) return
    foe = enemyInSight(state, near, e, sight) ?? undefined
    if (!foe) delete e.ambush
    if (!foe) return
    engage(state, e, foe)
  }
  // kdo stojí na místě, za nikým nejde ani před nikým neustoupí
  if (e.home && e.stance === 'stand' && !takes(state, e, foe)) return endFight(e)
  // saň nechá být, kdo utekl moc daleko od jeskyně, a hned se může pustit do jiného
  if (e.leash && !takes(state, e, foe, true)) {
    const { home } = e
    endFight(e)
    return goBack(state, e, home)
  }
  if (lostSight(state, e, foe)) return giveUp(state, e)
  if (e.home && dist(e, e.home) > leashOf(e, isWorker(e) ? WORKER_LEASH : LEASH)) return giveUp(state, e)
  attack = weaponFor(e, foe, weapon)!
  if (attack.minRange && footprintDist(foe, e.x, e.y) < attack.minRange) return tooClose(state, near, e, foe, sight, attack.minRange)

  // k budově dojde až na své místo, ať se vojáci rozestoupí kolem; jednotku bije, jak na ni dosáhne
  if (inReach(state, e, foe) && onFreeTile(state, e) && (!e.path.length || isUnit(foe.kind))) {
    if (fallBack(state, near, e, def)) return
    e.path = []
    if (!ready(e, def) || e.atkCd > 0 || !canSee(state, e.owner, foe)) return
    // sám od sebe nestřílí do vlastních, na rozkaz ano
    if (!(e.home && attack.friendlyFire && hurtsOwnMore(state, e, foe, attack))) strike(state, e, foe, attack)
    if (def.ejects) throwOut(state, e, foe, def.ejects)
    return
  }
  const moved = !e.aim || dist(e.aim, foe) > 0.75
  if (e.pathCd > 0 || (e.path.length && !moved)) return
  const find = spotFinder(state, e, e.leash ? { ...placeOf(e), within: e.leash } : undefined)
  const close = find(foe, attack.range)
  const path = close ?? find(foe, attack.range + WAIT_RANGE)
  if (!path) {
    // cíl je odříznutý: kdo si ho vybral sám, vezme místo něj zeď, která stojí v cestě
    const wall = e.home && !isWall(foe) && !isAnimal(e.kind) ? enemyInSight(state, near, e, sight, 0, true) : null
    if (wall) Object.assign(e, { target: wall.id, aim: null })
    else {
      delete e.ambush
      giveUp(state, e)
    }
    return
  }
  e.aim = { x: foe.x, y: foe.y }
  e.path = path
  e.pathCd = close ? REPATH : WAIT
}

/** Mimo boj se některé jednotky léčí samy. */
function heal(state: GameState, e: Entity, hp: number): void {
  if (e.target === null && state.tick - e.hurtAt > CALM * SIM_HZ) e.hp = Math.min(e.maxHp, e.hp + hp)
}

/** Defenestrace: jeden ze schovaných letí ven. Odře se, ale přežije to. */
function throwOut(state: GameState, e: Entity, building: Entity, { every, damage }: NonNullable<UnitDef['ejects']>): void {
  if (!building.garrison.length || state.tick < e.ejectAt) return
  e.ejectAt = state.tick + every * SIM_HZ
  const [poor] = building.garrison
  letOut(state, building, [poor], e)
  poor.hp = Math.max(Math.min(1, poor.hp), poor.hp - damage)
}

export function combatSystem(state: GameState, dt: number): void {
  landShots(state, hurt)
  const near = new Nearby(state)
  for (const e of state.entities) {
    if (e.atkCd > 0) e.atkCd -= dt
    if (e.pathCd > 0) e.pathCd -= dt
    if (e.stun > 0) {
      e.stun -= dt
      continue
    }
    if (e.hp <= 0 && isAnimal(e.kind)) continue
    const def = defFor(state, e)
    if (isUnit(e.kind) && (def as UnitDef).regen) heal(state, e, (def as UnitDef).regen! * dt)
    if (!def.attack || e.neutral) continue
    if (e.kind === 'giant') pound(state, e, alarm)
    else if (isUnit(e.kind)) unitFight(state, near, e, def as UnitDef, def.attack)
    else buildingFight(state, e, def as BuildingDef, def.attack)
  }
}

/** Vyrazí k cíli pochodu. False = už tam je, nebo se blíž nedostane. */
function march(state: GameState, e: Entity): boolean {
  if (e.dest && dist(e, e.dest) > 1) e.path = findPath(groundFor(state.map, e), e.x, e.y, e.dest.x, e.dest.y)
  return e.path.length > 0
}

/** Útok za pochodu: po boji pokračuje k cíli, na místě skončí. Hlídka se tam otočí, dokud na ni nečeká další rozkaz. */
export function attackMoveSystem(state: GameState): void {
  for (const e of state.entities) {
    if ((e.task !== 'attackMove' && e.task !== 'patrol') || e.target !== null || e.path.length || march(state, e)) continue
    if (e.task === 'patrol' && !e.plan.length) {
      Object.assign(e, { dest: e.post, post: e.dest })
      if (march(state, e)) continue
    }
    Object.assign(e, { task: 'idle', dest: null, post: null })
  }
}

/** Odstraní entity s hp<=0, uvolní dlaždice po budovách. */
export function removeDead(state: GameState): void {
  for (const e of state.entities) if (e.hp <= 0 && isCarcass(e)) layDown(e)
  const fallen = (e: Entity): boolean => e.hp <= 0 && !isCarcass(e)
  if (!state.entities.some(fallen)) return
  for (const e of state.entities) {
    if (fallen(e) && !isUnit(e.kind)) setBuildingBlocked(state, e, false)
  }
  const dead = state.entities.filter(fallen)
  state.entities = state.entities.filter((e) => !fallen(e))
  for (const e of dead) {
    dropRelics(state, e)
    for (const man of afloat(e.kind) ? [e, ...e.garrison] : [e]) if (man.hero) returnSword(state, man, e)
    if (afloat(e.kind)) for (const g of e.garrison) countFall(state, g, e.hurtBy) // kdo byl na potopené lodi, utopí se s ní
    else if (e.garrison.length) letOut(state, e)
    payBounty(state, e)
    if (e.kind === 'trojanHorse') openHorse(state, e)
    if (e.raider) payRaider(state, e)
    if (e.kind === 'kraken') endKraken(state, e)
    if (e.kind === 'san') leaveHoard(state, e)
    if (e.kind === 'giant' && state.nature) payShares(state, e.id, GIANT.gold)
    countFall(state, e, e.hurtBy)
  }
}
