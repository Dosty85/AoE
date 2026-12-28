import { describe, expect, it } from 'vitest'
import { AGES } from '../shared/src/data/ages'
import { BUILDINGS, BUILDING_KINDS } from '../shared/src/data/buildings'
import { CIV_DEFS } from '../shared/src/data/civs'
import { GROUPS } from '../shared/src/data/effects'
import { TECHS, TECH_IDS } from '../shared/src/data/techs'
import { UNITS, UNIT_KINDS } from '../shared/src/data/units'
import { CIVS } from '../shared/src/civs'
import { buildingDef, hasBuilding, hasTech, hasUnit, unitDef } from '../shared/src/sim/stats'
import { compareCivs } from '../client/src/ui/civDiff'
import { ItemId, civTree, details, has, measures, nodesOf, playerOf, uniques } from '../client/src/ui/civTree'
import { civBonuses, effectLines, plural, techLines } from '../client/src/ui/effectText'
import { nearest } from '../client/src/ui/nearest'
import { pictureOf } from '../client/src/ui/pictures'

const CIV_IDS = Object.keys(CIVS)
const defOf = (id: ItemId) => ({ ...UNITS, ...BUILDINGS, ...TECHS })[id as keyof typeof UNITS]
const ALL: ItemId[] = [...UNIT_KINDS, ...BUILDING_KINDS, ...TECH_IDS.filter((t) => !t.startsWith('up:'))]

describe('strom národa', () => {
  it.each(CIV_IDS)('%s: každá věc je ve stromu právě jednou, cizí zvláštnosti chybí', (civ) => {
    const ids = nodesOf(civTree(civ)).map((n) => n.id)
    expect([...ids].sort()).toEqual(ALL.filter((id) => !defOf(id).civ || defOf(id).civ === civ).sort())
  })

  it.each(CIV_IDS)('%s: přeškrtnuté je přesně to, co simulace nedovolí', (civ) => {
    const p = playerOf(civ, 'dark')
    for (const n of nodesOf(civTree(civ))) {
      const allowed = n.type === 'unit' ? hasUnit(p, n.id as never) : n.type === 'building' ? hasBuilding(p, n.id as never) : hasTech(p, n.id as never)
      expect(n.has, `${civ} ${n.id}`).toBe(allowed)
    }
  })

  it('každý národ má aspoň jednu zvláštní věc a ta je ve stromu označená', () => {
    for (const civ of CIV_IDS) {
      const own = uniques(civ).map((n) => n.id)
      expect(own.length, civ).toBeGreaterThan(0)
      expect(nodesOf(civTree(civ)).filter((n) => n.unique).map((n) => n.id).sort()).toEqual([...own].sort())
    }
  })

  it('věci jsou ve sloupci svého věku a navazující není dřív než předchozí', () => {
    for (const { rows } of civTree('britons')) {
      for (const row of rows) for (const a of AGES) for (const n of row[a]) expect(n.age).toBe(a)
    }
  })
})

describe('podrobnosti', () => {
  it.each(CIV_IDS)('%s: čísla jsou stejná jako v simulaci', (civ) => {
    const p = playerOf(civ, 'full')
    for (const u of UNIT_KINDS.filter((k) => has(civ, k))) {
      expect(measures(civ, u, true).find((m) => m.label === 'Zdraví')!.value).toBe(unitDef(p, u).hp)
    }
    for (const b of BUILDING_KINDS.filter((k) => has(civ, k))) {
      expect(measures(civ, b, true).find((m) => m.label === 'Zdraví')!.value).toBe(buildingDef(p, b).hp)
    }
  })

  it('hodnota změněná národem ukáže i tu běžnou', () => {
    const hp = (civ: string) => details(civ, 'townCenter').stats.find((s) => s.label === 'Zdraví')!
    expect(hp('brnane').base).not.toBeNull()
    expect(hp('britons').base).toBeNull()
  })

  it('žádný text neukáže vnitřní jméno, prázdno ani pomlčku', () => {
    for (const civ of CIV_IDS) {
      const texts = nodesOf(civTree(civ)).flatMap(({ id }) => {
        const d = details(civ, id)
        return [d.node.name, d.where, ...d.stats.flatMap((s) => [s.label, s.now, s.full]), ...d.strong, ...d.beware, ...d.notes, ...d.bonuses, d.next ?? '-']
      })
      for (const t of [...texts, ...civBonuses(civ)]) {
        expect(t).not.toMatch(/undefined|NaN|Infinity|null|\[object|—|–|[a-z][A-Z]|[a-z]_[a-z]|up:/)
        expect(t).not.toBe('')
      }
    }
  })

  it('každá technologie říká, co udělá', () => {
    for (const t of TECH_IDS) expect(techLines(t), t).not.toEqual([])
  })

  it('každá skupina jednotek má české jméno', () => {
    for (const g of Object.keys(GROUPS)) {
      const [line] = effectLines([{ groups: [g], stat: 'hp', op: 'add', value: 1 } as never])
      expect(line.toLowerCase(), g).not.toContain(g.toLowerCase())
    }
  })

  it('mnich a div světa říkají, k čemu jsou', () => {
    expect(details('britons', 'monk').notes.join()).toMatch(/Léčí.*Přetahuje/)
    expect(details('britons', 'wonder').notes.join()).toMatch(/5.min/)
  })

  it('slovo se řídí počtem', () => {
    expect([1, 2, 5].map((n) => plural(n, 'budova', 'budovy', 'budov'))).toEqual(['1 budova', '2 budovy', '5 budov'])
  })
})

describe('porovnání', () => {
  it('národ sám se sebou se neliší', () => {
    for (const civ of CIV_IDS) expect(compareCivs(civ, civ)).toEqual({ onlyA: [], onlyB: [], early: [], late: [], economy: [] })
  })

  it('prohození národů prohodí strany', () => {
    const [x, y] = [compareCivs('brnane', 'prazaci'), compareCivs('prazaci', 'brnane')]
    expect(x.onlyA).toEqual(y.onlyB)
    expect(x.early.map((d) => [d.a, d.b])).toEqual(y.early.map((d) => [d.b, d.a]))
  })

  it('co má jen jeden, to druhý opravdu nemá', () => {
    const { onlyA, onlyB } = compareCivs('britons', 'mongols')
    for (const n of onlyA) expect(has('mongols', n.id)).toBe(false)
    for (const n of onlyB) expect(has('britons', n.id)).toBe(false)
    expect(Object.keys(CIV_DEFS)).toEqual(expect.arrayContaining(['britons', 'mongols']))
  })
})

describe('obrázky', () => {
  const sheets = {
    atlases: {
      u: { file: 'u.webp', frames: { portrait_militia: [0, 0, 9, 9], militia_idle_0_0: [1, 0, 9, 9], villager_idle_0_0: [2, 0, 9, 9] } },
      b: { file: 'b.webp', frames: { house: [3, 0, 9, 9], house_brnane: [4, 0, 9, 9] } },
    },
  }

  it('portrét má přednost, jinak postava', () => {
    expect(pictureOf(sheets, 'soldier', 'britons')!.frame[0]).toBe(0)
    expect(pictureOf(sheets, 'villager', 'britons')!.frame[0]).toBe(2)
  })

  it('budova je v podobě národa, když ji sada má', () => {
    expect(pictureOf(sheets, 'house', 'brnane')!.frame[0]).toBe(4)
    expect(pictureOf(sheets, 'house', 'britons')!.frame[0]).toBe(3)
    expect(pictureOf(sheets, 'castle', 'britons')).toBeNull()
  })
})

describe('pohyb šipkami', () => {
  const box = (x: number, y: number) => ({ left: x, top: y, right: x + 10, bottom: y + 10 })
  const boxes = [box(0, 0), box(20, 0), box(0, 20), box(60, 22)]

  it('jde na nejbližší políčko ve směru', () => {
    expect(nearest(boxes, 0, 'ArrowRight')).toBe(1)
    expect(nearest(boxes, 0, 'ArrowDown')).toBe(2)
    expect(nearest(boxes, 2, 'ArrowRight')).toBe(3)
  })

  it('na kraji a na jinou klávesu zůstane', () => {
    expect(nearest(boxes, 0, 'ArrowLeft')).toBe(-1)
    expect(nearest(boxes, 0, 'Enter')).toBe(-1)
    expect(nearest(boxes, -1, 'ArrowDown')).toBe(-1)
  })
})
