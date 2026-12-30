import { Entity, footprintDist } from '../state'
import { buildingDef } from '../stats'
import { BuildingKind } from '../../data/buildings'
import { guards } from './army'
import { forecast } from './forecast'
import { isFighter, isRam } from './roles'
import { View } from './view'

const AROUND = 12 // odkud vesničané doběhnou a co je ještě útok na hlavní budovu
const COMING = 24 // kdo je takhle blízko, ten do útoku nejspíš patří
const RAID = 5 // menší skupinu zvládne vojsko samo
const SAFE = 0.5 // když obrana vychází líp, nikdo práci nepřeruší

/** Při velkém útoku schová vesničany do hlavní budovy, každý přidá šíp. Po útoku je pustí ven. */
export function shelter(v: View): void {
  if (!v.profile.shelter) return
  for (const b of v.centers) {
    // na beranidla šípy neplatí
    const around = (d: number): Entity[] => [...v.foes, ...v.wild].filter((f) => isFighter(f.kind) && !isRam(f.kind) && footprintDist(b, f.x, f.y) < d)
    if (!around(AROUND).length) {
      if (b.garrison.length) v.send({ type: 'ungarrison', id: b.id })
      continue
    }
    const near = around(COMING)
    if (near.length < RAID || forecast(v.state, [...guards(v), b], near) > SAFE) continue
    const { arrows, maxArrows } = buildingDef(v.player, b.kind as BuildingKind)
    const coming = v.workers.filter((w) => w.task === 'garrison').length
    const room = maxArrows - arrows - b.garrison.length - coming
    const close = v.workers.filter((w) => w.task !== 'garrison' && footprintDist(b, w.x, w.y) < AROUND)
    close.sort((x, y) => footprintDist(b, x.x, x.y) - footprintDist(b, y.x, y.y) || x.id - y.id)
    if (room > 0 && close.length) v.send({ type: 'garrison', ids: close.slice(0, room).map((w) => w.id), targetId: b.id })
  }
}
