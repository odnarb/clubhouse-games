/** Disarm on mount/resume, so opening a previously expired turn never replays a bell. */
export function observeTurnDeadline(deadline: number) {
  let wasRunning = false
  return (now: number, baseline = false) => {
    const remaining = Math.max(0, deadline - now)
    const expiredNow = !baseline && wasRunning && remaining === 0
    wasRunning = remaining > 0
    return {
      seconds: Math.ceil(remaining / 1000),
      nextTick: remaining === 0 ? null : (remaining - 1) % 1000 + 1,
      expiredNow,
    }
  }
}
