import { useLayoutEffect, useRef } from 'react'
import { chipTransfers, type ChipTransfer } from '../../shared/poker-pots'
import type { PokerView } from '../../shared/poker'
import { useMotionScale } from '../fireside/table-preferences'

type Point = { x: number; y: number }

function anchors(layer: HTMLElement) {
  const arena = layer.parentElement!
  const base = layer.getBoundingClientRect()
  const point = (element: Element): Point => {
    const box = element.getBoundingClientRect()
    return { x: box.left + box.width / 2 - base.left, y: box.top + box.height / 2 - base.top }
  }
  const seats = new Map(Array.from(arena.querySelectorAll<HTMLElement>('[data-chip-seat]'), seat => [
    seat.dataset.chipSeat!, {
      stack: point(seat.querySelector('.bw-stack-pile')!),
      bet: point(seat.querySelector('.bw-commitment')!),
    },
  ]))
  const rail = arena.querySelector('.bw-pot')!.getBoundingClientRect()
  const pots = [...arena.querySelectorAll('[data-chip-pot]')].map(element => {
    const p = point(element)
    p.x = Math.max(rail.left - base.left + 6, Math.min(rail.right - base.left - 6, p.x))
    return p
  })
  return (source: ChipTransfer['from']) => 'pot' in source ? pots[source.pot] : seats.get(source.seat)?.[source.place]
}

function move(layer: HTMLElement, transfer: ChipTransfer, from: Point, to: Point, delay: number, scale: number) {
  const pile = document.createElement('span')
  pile.className = 'bw-flying-chips bw-chips'
  pile.dataset.transfer = transfer.phase
  pile.dataset.amount = String(transfer.amount)
  const denomination = [100, 25, 5, 1].find(value => transfer.amount >= value)!
  for (let i = 0; i < Math.min(3, Math.ceil(transfer.amount / denomination)); i++) {
    const chip = document.createElement('i')
    chip.dataset.denom = String(denomination)
    pile.append(chip)
  }
  layer.append(pile)
  const position = (x: number, y: number) => 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%)'
  const animation = pile.animate([
    { transform: position(from.x, from.y), opacity: 0 },
    { transform: position(from.x, from.y), opacity: 1, offset: .09 },
    { transform: position((from.x + to.x) / 2, (from.y + to.y) / 2 - 6), opacity: 1, offset: .5 },
    { transform: position(to.x, to.y), opacity: 1, offset: .92 },
    { transform: position(to.x, to.y), opacity: 0 },
  ], { duration: (transfer.phase === 'award' ? 560 : 380) * scale, delay: delay * scale, easing: 'ease-in-out', fill: 'both' })
  animation.onfinish = animation.oncancel = () => pile.remove()
}

export function PokerChipMotion({ game, table, focus }: { game: PokerView; table: string; focus: boolean }) {
  const layer = useRef<HTMLDivElement>(null)
  const previous = useRef<PokerView | null>(null)
  const awaitingWifiPoll = useRef(false)
  const scale = useMotionScale()
  useLayoutEffect(() => {
    const node = layer.current!
    const tableElement = node.closest('.bw-game')!
    function stopFlights() {
      for (const animation of node.getAnimations({ subtree: true })) animation.cancel()
      node.replaceChildren()
    }
    function visibility() {
      stopFlights()
      awaitingWifiPoll.current = table !== 'offline'
    }
    function command(event: Event) {
      if (event.target instanceof Element && event.target.closest('[data-poker-command]:enabled')) awaitingWifiPoll.current = false
    }
    previous.current = null
    awaitingWifiPoll.current = false
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('resize', stopFlights)
    tableElement.addEventListener('click', command, true)
    return () => {
      stopFlights()
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('resize', stopFlights)
      tableElement.removeEventListener('click', command, true)
    }
  }, [table, focus, scale])
  useLayoutEffect(() => {
    const node = layer.current!
    const before = previous.current
    // Keep the committed amounts through rotation and backgrounding. A new
    // offline action can be the very first render after returning to the table.
    previous.current = game
    if (!scale || document.hidden || !before) return
    if (awaitingWifiPoll.current) {
      if (game !== before) awaitingWifiPoll.current = false
      return
    }
    if (game.handNumber !== before.handNumber) {
      for (const animation of node.getAnimations({ subtree: true })) animation.cancel()
      node.replaceChildren()
    }
    const transfers = chipTransfers(before, game)
    if (!transfers.length) return
    const anchor = anchors(node)
    const sweepDelay = transfers.some(t => t.phase === 'wager') ? 320 : 0
    const awardDelay = transfers.some(t => t.phase === 'sweep') ? sweepDelay + 410 : sweepDelay
    for (const t of transfers) {
      const from = anchor(t.from)
      const to = anchor(t.to)
      if (!from || !to) continue
      const delay = t.phase === 'award' ? awardDelay + ('pot' in t.from ? t.from.pot * 140 : 0) : t.phase === 'sweep' ? sweepDelay : 0
      move(node, t, from, to, delay, scale)
    }
  }, [game, scale, table, focus])
  return <div ref={layer} className="bw-chip-motion" aria-hidden="true" />
}
