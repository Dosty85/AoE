/** Kyblík se žetony: dovolí `burst` akcí naráz a dál `rate` za sekundu. */
export class Bucket {
  private tokens: number
  private last: number

  constructor(
    private rate: number,
    private burst: number,
    private now: () => number,
  ) {
    this.tokens = burst
    this.last = now()
  }

  /** Nikdo z něj dlouho nebral, takže se neliší od nového. */
  get full(): boolean {
    this.refill()
    return this.tokens >= this.burst
  }

  private refill(): void {
    const t = this.now()
    this.tokens = Math.min(this.burst, this.tokens + ((t - this.last) / 1000) * this.rate)
    this.last = t
  }

  take(): boolean {
    this.refill()
    if (this.tokens < 1) return false
    this.tokens--
    return true
  }
}
