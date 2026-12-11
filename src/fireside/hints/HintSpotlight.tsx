import { useId, useLayoutEffect, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'

type Rect = { x: number; y: number; width: number; height: number; radius: number }
type Layout = { width: number; height: number; scope: Rect; targets: Rect[]; context: Rect[] }

type Props = {
  scopeRef: RefObject<HTMLElement | null>
  enabled: boolean
  target: string | null
  refreshKey: string
}

const rounded = (value: number) => Math.round(value * 4) / 4

function intersection(rect: Rect, bounds: Rect): Rect {
  const x = Math.max(rect.x, bounds.x)
  const y = Math.max(rect.y, bounds.y)
  return {
    x, y,
    width: Math.max(0, Math.min(rect.x + rect.width, bounds.x + bounds.width) - x),
    height: Math.max(0, Math.min(rect.y + rect.height, bounds.y + bounds.height) - y),
    radius: rect.radius,
  }
}

function visibleRect(element: HTMLElement, scope: HTMLElement, bounds: Rect, padding: number): Rect | null {
  if (element.matches(':disabled, [aria-disabled="true"], [hidden]') || !element.getClientRects().length) return null
  const style = getComputedStyle(element)
  if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) return null
  let box = element.getBoundingClientRect()
  // A hand container does not include the lifted/rotated cards in its own layout box.
  // Follow the visible controls, including their selection transforms, as one calm group.
  if (element.dataset.hintTarget === 'cards') {
    const cards = Array.from(element.querySelectorAll<HTMLElement>('button:not(:disabled):not([aria-disabled="true"])'))
      .filter(card => card.getClientRects().length && getComputedStyle(card).visibility !== 'hidden')
      .map(card => card.getBoundingClientRect())
    if (cards.length) {
      const left = Math.min(...cards.map(card => card.left))
      const top = Math.min(...cards.map(card => card.top))
      const right = Math.max(...cards.map(card => card.right))
      const bottom = Math.max(...cards.map(card => card.bottom))
      box = new DOMRect(left, top, right - left, bottom - top)
    }
  }
  if (box.width < 1 || box.height < 1) return null
  let rect: Rect = {
    x: box.left - padding,
    y: box.top - padding,
    width: box.width + padding * 2,
    height: box.height + padding * 2,
    radius: Math.min(22, Math.max(10, Number.parseFloat(style.borderTopLeftRadius) || 0)) + padding / 2,
  }
  // A scrolled-out control must not cut a hole through a visible neighbouring panel.
  for (let ancestor = element.parentElement; ancestor && ancestor !== scope; ancestor = ancestor.parentElement) {
    const ancestorStyle = getComputedStyle(ancestor)
    if (ancestorStyle.visibility === 'hidden' || ancestorStyle.display === 'none' || Number(ancestorStyle.opacity) === 0) return null
    const clipX = /(hidden|clip|auto|scroll)/.test(ancestorStyle.overflowX)
    const clipY = /(hidden|clip|auto|scroll)/.test(ancestorStyle.overflowY)
    if (clipX || clipY) {
      const parentBox = ancestor.getBoundingClientRect()
      rect = intersection(rect, {
        x: clipX ? parentBox.left : rect.x,
        y: clipY ? parentBox.top : rect.y,
        width: clipX ? parentBox.width : rect.width,
        height: clipY ? parentBox.height : rect.height,
        radius: rect.radius,
      })
    }
  }
  rect = intersection(rect, bounds)
  if (rect.width < 8 || rect.height < 8) return null
  return {
    x: rounded(rect.x), y: rounded(rect.y), width: rounded(rect.width), height: rounded(rect.height),
    radius: Math.min(rect.radius, rect.width / 2, rect.height / 2),
  }
}

/** A visual aid only: the real controls keep their layout, focus order and hit areas. */
export function HintSpotlight({ scopeRef, enabled, target, refreshKey }: Props) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const [layout, setLayout] = useState<Layout | null>(null)

  useLayoutEffect(() => {
    const scope = scopeRef.current
    if (!enabled || !target || !scope) {
      setLayout(null)
      return
    }
    let frame = 0
    let followUntil = 0
    let disposed = false
    const observed = new Set<Element>()
    const outlined = new Set<HTMLElement>()
    const candidates = () => Array.from(scope.querySelectorAll<HTMLElement>('[data-hint-target], [data-hint-context]'))
    const measure = () => {
      if (disposed) return
      const width = window.innerWidth
      const height = window.innerHeight
      const box = scope.getBoundingClientRect()
      const bounds = intersection(
        { x: box.left, y: box.top, width: box.width, height: box.height, radius: 0 },
        { x: 0, y: 0, width, height, radius: 0 },
      )
      const nodes = candidates()
      const measured = nodes.filter(node => node.dataset.hintTarget === target)
        .map(node => ({ node, rect: visibleRect(node, scope, bounds, 5) }))
        .filter((item): item is { node: HTMLElement; rect: Rect } => item.rect !== null)
      const targets = measured.map(item => item.rect)
      const cardOutlines = new Set(target === 'play' ? measured.map(item => item.node) : [])
      outlined.forEach(node => {
        if (!cardOutlines.has(node)) { node.removeAttribute('data-guided-hint-active'); outlined.delete(node) }
      })
      cardOutlines.forEach(node => {
        if (!outlined.has(node)) { node.setAttribute('data-guided-hint-active', 'play'); outlined.add(node) }
      })
      const context = nodes.filter(node => node.hasAttribute('data-hint-context'))
        .map(node => visibleRect(node, scope, bounds, 3)).filter((rect): rect is Rect => rect !== null)
      const next = targets.length && bounds.width > 0 && bounds.height > 0
        ? { width, height, scope: bounds, targets, context }
        : null
      setLayout(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next)
      frame = 0
      if (performance.now() < followUntil) frame = requestAnimationFrame(measure)
    }
    const schedule = () => {
      if (!frame && !disposed) frame = requestAnimationFrame(measure)
    }
    // Follow deal/selection transforms briefly; no perpetual animation or polling loop.
    const follow = () => { followUntil = performance.now() + 850; schedule() }
    const resize = new ResizeObserver(schedule)
    const observeNodes = () => {
      const current = new Set<Element>([scope, ...candidates()])
      observed.forEach(node => { if (!current.has(node)) { resize.unobserve(node); observed.delete(node) } })
      current.forEach(node => { if (!observed.has(node)) { resize.observe(node); observed.add(node) } })
    }
    const changes = new MutationObserver(() => { observeNodes(); follow() })
    observeNodes()
    changes.observe(scope, {
      subtree: true, childList: true, attributes: true,
      attributeFilter: ['disabled', 'aria-disabled', 'hidden', 'class', 'style', 'data-hint-target', 'data-hint-context'],
    })
    window.addEventListener('resize', follow)
    window.addEventListener('orientationchange', follow)
    document.addEventListener('scroll', schedule, true)
    window.visualViewport?.addEventListener('resize', follow)
    window.visualViewport?.addEventListener('scroll', schedule)
    scope.addEventListener('transitionrun', follow)
    scope.addEventListener('transitionend', schedule)
    scope.addEventListener('animationstart', follow)
    scope.addEventListener('animationend', schedule)
    followUntil = performance.now() + 850
    measure()
    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      changes.disconnect()
      resize.disconnect()
      outlined.forEach(node => node.removeAttribute('data-guided-hint-active'))
      window.removeEventListener('resize', follow)
      window.removeEventListener('orientationchange', follow)
      document.removeEventListener('scroll', schedule, true)
      window.visualViewport?.removeEventListener('resize', follow)
      window.visualViewport?.removeEventListener('scroll', schedule)
      scope.removeEventListener('transitionrun', follow)
      scope.removeEventListener('transitionend', schedule)
      scope.removeEventListener('animationstart', follow)
      scope.removeEventListener('animationend', schedule)
    }
  }, [scopeRef, enabled, target, refreshKey])

  if (!enabled || !target || !layout) return null
  const rectProps = (rect: Rect) => ({ x: rect.x, y: rect.y, width: rect.width, height: rect.height, rx: rect.radius })
  return createPortal(
    <svg className="fs-hint-spotlight" width={layout.width} height={layout.height}
      viewBox={`0 0 ${layout.width} ${layout.height}`} aria-hidden="true" focusable="false" data-hint-overlay={target}>
      <defs>
        <mask id={`hint-mask-${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width={layout.width} height={layout.height}>
          <rect width={layout.width} height={layout.height} fill="white" />
          {[...layout.targets, ...layout.context].map((rect, index) => <rect key={index} {...rectProps(rect)} fill="black" />)}
        </mask>
        <clipPath id={`hint-scope-${id}`}><rect {...rectProps(layout.scope)} /></clipPath>
      </defs>
      <g clipPath={`url(#hint-scope-${id})`}>
        <rect {...rectProps(layout.scope)} className="fs-hint-shade" mask={`url(#hint-mask-${id})`} />
        {target !== 'play' && layout.targets.map((rect, index) => (
          <g key={index} className="fs-hint-halo">
            <rect {...rectProps(rect)} className="fs-hint-glow" />
            <rect {...rectProps(rect)} className="fs-hint-keyline" />
            <rect {...rectProps(rect)} className="fs-hint-ring" />
          </g>
        ))}
      </g>
    </svg>,
    document.body,
  )
}
