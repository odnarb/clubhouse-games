import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { type Phase, type Player } from '../../game/engine'
import { useMotionScale } from '../table-preferences'
import { CARD_FLIGHT_MS, CARD_INTERVAL_MS, DEAL_DURATION_MS, FIRST_CARD_MS } from '../../../shared/deal-timing'

type DealSnapshot = { hand: number; phase: Phase; discarded: Record<Player, boolean> }

/** Opening a progressed snapshot is quiet. New deals are consumed once, even if the opponent discards during the animation. */
export function useHandDeal(scope: string, gameNo: number, game: DealSnapshot | null | undefined, enabled = true) {
  const motionScale = useMotionScale()
  const hand = game?.hand ?? 0
  const phase = game?.phase
  const pristine = !!game && !game.discarded.you && !game.discarded.opp
  const identity = JSON.stringify([scope, gameNo, hand])
  const previous = useRef<{ scope: string; gameNo: number; hand: number } | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  useLayoutEffect(() => {
    if (!hand || !enabled) return
    const last = previous.current
    if (last?.scope === scope && last.gameNo === gameNo && last.hand === hand) return
    previous.current = { scope, gameNo, hand }
    const observedDeal = last?.scope === scope && ((last.gameNo === gameNo && hand === last.hand + 1) || (gameNo > last.gameNo && hand === 1))
    let firstDeal = hand === 1 && pristine
    if (hand === 1) {
      try {
        const key = 'table121:opened-deal:' + scope
        firstDeal &&= sessionStorage.getItem(key) !== String(gameNo)
        sessionStorage.setItem(key, String(gameNo))
      } catch { /* An unavailable session store only affects deduplication on re-entry. */ }
    }
    const show = phase === 'discard' && (observedDeal || firstDeal) && !document.hidden
      && motionScale > 0
    setPlaying(show ? identity : null)
  }, [scope, gameNo, hand, phase, identity, pristine, enabled, motionScale])

  const dealing = enabled && motionScale > 0 && playing === identity && phase === 'discard'
  useLayoutEffect(() => {
    if (!dealing) return
    const finish = () => setPlaying(null)
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const timer = window.setTimeout(finish, DEAL_DURATION_MS * motionScale)
    document.addEventListener('visibilitychange', finish)
    motion.addEventListener('change', finish)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', finish)
      motion.removeEventListener('change', finish)
    }
  }, [dealing, identity, motionScale])
  return dealing
}

// Both destinations use one clock. The first card goes to the non-dealer.
export function dealCardStyle(index: number, recipient: Player, dealer: Player, motion: number): CSSProperties {
  const turn = index * 2 + (recipient === dealer ? 1 : 0)
  return {
    '--deal-delay': `${(FIRST_CARD_MS + turn * CARD_INTERVAL_MS) * motion}ms`,
    '--deal-time': `${CARD_FLIGHT_MS * motion}ms`,
  } as CSSProperties
}
