/** A value that changes and tells its listeners, in the shape React's useSyncExternalStore takes. */
export class Store<T> {
  protected snapshot: T
  private listeners = new Set<() => void>()

  constructor(snapshot: T) {
    this.snapshot = snapshot
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot = (): T => this.snapshot

  protected set(changes: Partial<T>) {
    this.snapshot = { ...this.snapshot, ...changes }
    for (const listener of this.listeners) listener()
  }
}
