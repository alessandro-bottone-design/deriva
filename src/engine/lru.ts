/** piccola cache a capienza fissa: scarta la voce usata meno di recente. */
export class Lru<K, V> {
  private map = new Map<K, V>()
  private max: number

  constructor(max: number) {
    this.max = max
  }

  get(key: K, create: () => V): V {
    let v = this.map.get(key)
    if (v !== undefined) this.map.delete(key)
    else {
      v = create()
      if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value as K)
    }
    this.map.set(key, v)
    return v
  }

  clear(): void {
    this.map.clear()
  }

  get size(): number {
    return this.map.size
  }
}
