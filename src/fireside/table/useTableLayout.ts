import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { useLargeCards } from '../../display-settings'
import type { Sizes } from './parts'

export function useTableLayout() {
  const largeCards = useLargeCards()
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 390, height: 844 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setSize({ width: el.clientWidth, height: el.clientHeight })
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  // Use the available window, including Android multi-window, rather than the device model.
  const landscape = size.width >= 480 && size.width > size.height
  const shortLandscape = landscape && size.height < 350

  if (largeCards) {
    // On a wide table, the public play and the private hand sit side by side.
    const pileWidth = landscape ? Math.round(size.width * 0.44) : size.width
    const handWidth = landscape ? size.width - pileWidth : size.width
    const pileCard = Math.floor(Math.min(125, pileWidth * 0.205))
    // Short windows must also fit the crib owner's name and a two-line scoring receipt.
    const slotHeightLimit = landscape ? Math.max(42, (size.height - 216) / 1.4) : Infinity
    // Keep the count ring, rotated top play, side padding and gaps clear on narrow tables.
    const slotWidthLimit = (pileWidth - pileCard - 124) / 2
    const slotCard = Math.floor(Math.max(32, Math.min(128, pileWidth * 0.215, slotWidthLimit, slotHeightLimit)))
    // HandFan also accounts for the number of cards and the outside corners of the fan.
    const heightLimit = landscape ? (size.height - (shortLandscape ? 146 : 156)) / 1.4 : (size.height - 260) * .43
    const handCard = Math.floor(Math.min(238, handWidth * .53, Math.max(72, heightLimit)))
    const bodyStyle = landscape ? { '--public-play-width': `${pileWidth}px` } as CSSProperties : undefined
    return { rootRef: ref, landscape, shortLandscape, bodyStyle, handWidth,
      sizes: {
        board: 0, handCard,
        hand: Math.round(1.4 * handCard) + 34,
        pileCard, slotCard,
        peggingSlotCard: landscape ? Math.min(slotCard, Math.max(36, Math.floor((size.height - 145) * .25)))
          : Math.min(slotCard, Math.max(42, Math.floor((size.height - 400) * .20))),
      },
    }
  }
  const boardWidth = Math.round(Math.min(320, size.width * .255))
  const playWidth = landscape ? size.width - boardWidth : size.width
  const lowWindow = landscape && size.height <= 410
  const pileCard = Math.floor(Math.min(110, playWidth * .18,
    landscape ? Math.max(38, (size.height - 172) * .33) : size.height * .108))
  const fanMargin = lowWindow ? 14 : !landscape && size.height < 620 ? 20 : 29
  const lowHandLimit = (size.height - (shortLandscape ? 106 : 112) - 28 - (pileCard * 1.4 + 14) - fanMargin) / 1.4
  // The fan, public cards, move prompt, score header and toolbar share a finite height.
  const handCard = Math.floor(Math.min(156, playWidth * .27, lowWindow ? Math.max(50, lowHandLimit) : Infinity,
    landscape ? Math.max(54, (size.height - 148) * .39) : size.height * .16))
  const sizes: Sizes = {
    board: landscape ? 0 : Math.round(Math.min(278, size.width * .44, Math.max(88, (size.height - 410) * .60))),
    handCard,
    hand: Math.round(1.4 * handCard) + fanMargin,
    pileCard,
    slotCard: Math.floor(Math.min(102, playWidth * .16, landscape ? Math.max(36, (size.height - 168) * .29) : size.height * .089)),
  }
  const bodyStyle = landscape ? { gridTemplateColumns: `${boardWidth}px minmax(0, 1fr)` } : undefined
  return { rootRef: ref, landscape, shortLandscape, bodyStyle, handWidth: playWidth, sizes }
}
