/** Jediné místo, kde si hra eviduje posluchače a prvky stránky, aby po sobě uměla uklidit. */
export class Cleanup {
  private jobs: (() => void)[] = []

  add(job: () => void): void {
    this.jobs.push(job)
  }

  listen<K extends keyof WindowEventMap>(
    target: Window,
    type: K,
    fn: (e: WindowEventMap[K]) => void,
    options?: AddEventListenerOptions,
  ): void
  listen<K extends keyof HTMLElementEventMap>(
    target: HTMLElement,
    type: K,
    fn: (e: HTMLElementEventMap[K]) => void,
    options?: AddEventListenerOptions,
  ): void
  listen(target: EventTarget, type: string, fn: (e: never) => void, options?: AddEventListenerOptions): void {
    target.addEventListener(type, fn as EventListener, options)
    this.add(() => target.removeEventListener(type, fn as EventListener, options))
  }

  /** Vloží prvek do stránky a při úklidu ho zase odstraní. */
  mount<T extends HTMLElement>(el: T): T {
    document.body.append(el)
    this.add(() => el.remove())
    return el
  }

  run(): void {
    for (const job of this.jobs.splice(0).reverse()) job()
  }
}
