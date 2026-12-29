import { costBlock } from '@shared/sim/availability'
import { price, GOALS, GoalId, GuideContext, Look } from './goals'
import { Hint, NOTHING } from './pointer'

/** Jak dlouho zůstane splněný cíl odškrtnutý, než přijde další. */
export const PRAISE = 2.5 // s

export interface GuideView extends Hint {
  id: GoalId
  title: string
  text: string
  progress: string | null
  lack: string | null // kolik čeho chybí, null když nic
  step: number
  total: number
  done: boolean
}

/** Pamatuje si, co už hráč splnil. O panelu ani o mapě nic neví. */
export class Guide {
  private met = new Set<GoalId>()
  private shown: GoalId | null = null
  private praisedUntil: number | null = null

  /** Vyhrál hráč zápas? Pak už průvodce nepotřebuje. */
  get finished(): boolean {
    return this.met.has('win')
  }

  private toggle(id: GoalId): void {
    if (!this.met.delete(id)) this.met.add(id)
  }

  /** Který cíl je na řadě, null když už žádný. */
  update(look: Look, key: GuideContext['key'], now: number): GuideView | null {
    const { state, me } = look
    for (const g of GOALS) {
      if (this.met.has(g.id) ? g.lost?.(state, me) : g.done(state, me)) this.toggle(g.id)
    }
    const next = GOALS.find((g) => !this.met.has(g.id))?.id ?? null
    // splněný cíl ještě chvíli zůstane vidět s fajfkou
    if (this.shown && this.met.has(this.shown) && this.shown !== next) this.praisedUntil ??= now + PRAISE
    if (this.praisedUntil === null || now >= this.praisedUntil) {
      this.shown = next
      this.praisedUntil = null
    }
    const index = GOALS.findIndex((g) => g.id === this.shown)
    if (index < 0) return null
    const goal = GOALS[index]
    const done = this.met.has(goal.id)
    const block = done ? null : costBlock(state.players[me], goal.cost?.(state, me) ?? {})
    return {
      ...(done ? NOTHING : goal.look(look)),
      id: goal.id,
      title: goal.title,
      text: goal.text({ state, me, key }),
      progress: done ? null : (goal.progress?.(state, me) ?? null),
      lack: block?.why === 'resources' ? `Ještě chybí ${price(block.missing)}.` : null,
      step: index + 1,
      total: GOALS.length,
      done,
    }
  }
}
