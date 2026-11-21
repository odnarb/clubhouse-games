/** Consume notification IDs even while muted; initial/recovered snapshots stay quiet. */
export class NotificationCursor {
  private scope = ''
  private ready = false
  private seen = new Set<string>()

  baseline() { this.ready = false }

  update(scope: string, ids: readonly string[] | undefined, active = true): boolean {
    if (scope !== this.scope) {
      this.scope = scope
      this.ready = false
      this.seen.clear()
    }
    if (!ids) return false
    const fresh = this.ready && active && ids.some(id => !this.seen.has(id))
    ids.forEach(id => this.seen.add(id))
    while (this.seen.size > 512) this.seen.delete(this.seen.values().next().value!)
    this.ready = active
    return fresh
  }
}
