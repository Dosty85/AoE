/** Prvek s třídou a obsahem. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  e.className = className
  e.append(...children)
  return e
}

// HUD se přepočítává mnohokrát za sekundu, do stránky se zapisuje jen skutečná změna
export function setText(e: HTMLElement, text: string): void {
  if (e.textContent !== text) e.textContent = text
}

export function setImage(e: HTMLImageElement, src: string): void {
  if (e.dataset.src === src) return
  e.dataset.src = src
  e.src = src
}

/** Dorovná počet dětí. Prvky zůstávají stejné, aby se neztratil rozkliknutý klik. */
export function resizePool<T extends { root: HTMLElement }>(pool: T[], parent: HTMLElement, n: number, make: (i: number) => T): void {
  while (pool.length < n) {
    const item = make(pool.length)
    pool.push(item)
    parent.append(item.root)
  }
  pool.forEach((p, i) => (p.root.hidden = i >= n))
}

export function image(src = ''): HTMLImageElement {
  const i = new Image()
  i.alt = ''
  i.draggable = false
  if (src) setImage(i, src)
  return i
}
