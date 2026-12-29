import { SIM_HZ } from '@shared/constants'
import { Entity, GameState, entityById } from '@shared/sim/state'
import { GuideContext } from '../guide/goals'
import { Guide } from '../guide/guide'
import { Mark } from '../guide/pointer'
import { Tips } from '../guide/tips'
import type { CardItem } from '../input/commandCard'
import { Point } from '../input/picking'
import { settings } from '../settings'
import { GuidePanel } from '../ui/guidePanel'

/** Průvodce ve hře: z cílů a rad skládá panel a říká, kam na mapě a v panelu příkazů ukázat. */
export class Coach {
  private guide = new Guide()
  private tips = new Tips()
  private panel: GuidePanel
  private mark: Mark | null = null
  private hit = false // od minula začal útok

  constructor(
    private state: GameState,
    private me: number,
    private key: GuideContext['key'],
    turnedOff: () => void,
  ) {
    this.panel = new GuidePanel(() => {
      settings.set('guide', false)
      turnedOff()
    })
  }

  get root(): HTMLElement {
    return this.panel.root
  }

  /** Na co na mapě ukázat. */
  get target(): Entity | Point | null {
    const { mark } = this
    return mark && ('id' in mark ? (entityById(this.state, mark.id) ?? null) : mark)
  }

  attacked(): void {
    this.hit = true
  }

  /** Vrátí id tlačítka v panelu příkazů, na které má hráč kliknout. */
  update(selection: Entity[], card: (CardItem | null)[], active: string | null): string | null {
    const { state, me, hit } = this
    this.hit = false
    this.mark = null
    if (!settings.get().guide || state.over || state.players[me].out) {
      this.panel.show(null, null)
      return null
    }
    const time = state.tick / SIM_HZ
    const goal = this.guide.update({ state, me, selection, card, active }, this.key, time)
    this.panel.show(goal, this.tips.update(state, me, goal?.id ?? null, hit, time))
    if (!goal || this.panel.folded) return null
    this.mark = goal.mark
    return goal.button
  }
}
