import { useCallback, useRef, type RefObject } from 'react'
import './swipe-dismiss.css'

const controls = 'button, a, input, textarea, select, label, summary, [contenteditable]:not([contenteditable="false"]), [draggable="true"], [role="slider"], [role="switch"], [role="button"], [data-swipe-ignore]'
const boundary = '[data-swipe-dismiss], dialog, [aria-modal="true"]'
const closeDistance = 68
const settleMs = 170

type Drag = {
  id: number
  x: number
  y: number
  handle: boolean
  axis?: 'x' | 'y'
  offset: number
}

function bindSwipe(panel: HTMLElement, onClose: () => void, handleOnly: boolean, allowUp: boolean) {
  let drag: Drag | null = null
  let afterTransition: (() => void) | null = null
  let timer: number | undefined
  const sibling = panel.previousElementSibling
  const scrim = sibling instanceof HTMLElement && sibling.hasAttribute('data-swipe-scrim') ? sibling : null
  panel.dataset.swipeDismiss = ''

  function reset() {
    drag = null
    afterTransition = null
    window.clearTimeout(timer)
    delete panel.dataset.swipeState
    panel.style.removeProperty('--swipe-offset')
    panel.style.removeProperty('--swipe-scrim-opacity')
    if (scrim) {
      delete scrim.dataset.swipeFade
      scrim.style.removeProperty('--swipe-scrim-opacity')
    }
  }

  function settle(dismiss: boolean) {
    const current = drag
    drag = null
    if (!current?.axis) return
    const done = () => {
      reset()
      if (dismiss && panel.isConnected) onClose()
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        document.documentElement.dataset.tableMotion === 'reduced') {
      done()
      return
    }
    // Bounds include the current translation. Continue exactly to the edge,
    // including for a short dialog centered in a landscape or tablet window.
    const rect = panel.getBoundingClientRect()
    let end = 0
    if (dismiss) {
      const remaining = current.axis === 'y' ? (current.offset < 0 ? -rect.bottom : window.innerHeight - rect.top)
        : current.offset > 0 ? window.innerWidth - rect.left : -rect.right
      end = current.offset + remaining
    }
    panel.dataset.swipeState = 'settling'
    setOffset(current.axis, end)
    fadeScrim(dismiss ? 0 : 1)
    afterTransition = done
    // A CSS transition may be suppressed or finish offscreen.
    timer = window.setTimeout(done, settleMs + 40)
  }

  function setOffset(axis: 'x' | 'y', offset: number) {
    panel.style.setProperty('--swipe-offset', axis === 'x'
      ? `translate3d(${offset}px, 0, 0)` : `translate3d(0, ${offset}px, 0)`)
  }

  function fadeScrim(opacity: number) {
    if (scrim) scrim.dataset.swipeFade = panel.dataset.swipeState
    if (scrim || panel.tagName === 'DIALOG') {
      (scrim ?? panel).style.setProperty('--swipe-scrim-opacity', String(opacity))
    }
  }

  function start(event: TouchEvent) {
    if (event.touches.length !== 1) {
      settle(false)
      return
    }
    const target = event.target
    if (afterTransition || !(target instanceof Element) || target.closest(boundary) !== panel ||
        target.closest(controls) || window.getSelection()?.isCollapsed === false) return
    const handle = target.closest('[data-swipe-handle]')
    const onHandle = !!handle && panel.contains(handle)
    if (handleOnly && !onHandle) return
    for (let node: Element | null = target; node; node = node.parentElement) {
      if (node.scrollTop > 1) return
      if (node === panel) break
    }
    const finger = event.touches[0]
    // Browsers retarget taps on a native dialog's backdrop to the dialog.
    if (target === panel && panel.tagName === 'DIALOG') {
      const rect = panel.getBoundingClientRect()
      if (finger.clientX < rect.left || finger.clientX > rect.right ||
          finger.clientY < rect.top || finger.clientY > rect.bottom) return
    }
    drag = { id: finger.identifier, x: finger.clientX, y: finger.clientY, handle: onHandle, offset: 0 }
  }

  function move(event: TouchEvent) {
    if (!drag) return
    const finger = event.touches[0]
    if (event.touches.length !== 1 || finger.identifier !== drag.id || !event.cancelable ||
        window.getSelection()?.isCollapsed === false) {
      settle(false)
      return
    }
    const dx = finger.clientX - drag.x
    const dy = finger.clientY - drag.y
    if (!drag.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return
      if ((allowUp ? Math.abs(dy) : dy) > Math.abs(dx) * 1.5) drag.axis = 'y'
      else if (drag.handle && Math.abs(dx) > Math.abs(dy) * 1.5) drag.axis = 'x'
      else {
        drag = null
        return
      }
    }
    event.preventDefault()
    drag.offset = drag.axis === 'x' ? dx : allowUp ? dy : Math.max(0, dy)
    panel.dataset.swipeState = 'dragging'
    setOffset(drag.axis, drag.offset)
    const dimension = drag.axis === 'x' ? window.innerWidth : window.innerHeight
    fadeScrim(Math.max(0, 1 - Math.abs(drag.offset) / Math.min(dimension * 0.65, 270)))
  }

  function end(event: TouchEvent) {
    if (!drag) return
    const finger = event.changedTouches[0]
    if (!drag.axis || event.touches.length || finger?.identifier !== drag.id ||
        window.getSelection()?.isCollapsed === false) {
      settle(false)
      return
    }
    if (event.cancelable) event.preventDefault()
    const dx = finger.clientX - drag.x
    const dy = finger.clientY - drag.y
    const [distance, cross] = drag.axis === 'x'
      ? [Math.abs(dx), Math.abs(dy)] : [allowUp ? Math.abs(dy) : dy, Math.abs(dx)]
    // A banner near the status bar may have only a few pixels of travel above it.
    const threshold = allowUp && drag.axis === 'y' && dy < 0
      ? Math.max(16, Math.min(closeDistance, drag.y * 0.65)) : closeDistance
    settle(distance >= threshold && distance > cross * 1.5)
  }

  const cancel = () => settle(false)
  function transitionEnd(event: TransitionEvent) {
    if (event.target === panel && event.propertyName === 'transform') afterTransition?.()
  }
  panel.addEventListener('touchstart', start, { passive: true })
  panel.addEventListener('touchmove', move, { passive: false })
  panel.addEventListener('touchend', end, { passive: false })
  panel.addEventListener('touchcancel', cancel)
  panel.addEventListener('transitionend', transitionEnd)
  panel.addEventListener('close', reset)
  window.addEventListener('blur', cancel)
  return () => {
    reset()
    delete panel.dataset.swipeDismiss
    panel.removeEventListener('touchstart', start)
    panel.removeEventListener('touchmove', move)
    panel.removeEventListener('touchend', end)
    panel.removeEventListener('touchcancel', cancel)
    panel.removeEventListener('transitionend', transitionEnd)
    panel.removeEventListener('close', reset)
    window.removeEventListener('blur', cancel)
  }
}

/** Bodies accept a fresh downward pull from the top; handles also accept sideways swipes. */
export function useSwipeDismiss<T extends HTMLElement>(
  ref: RefObject<T | null>, onClose: () => void, { handleOnly = false, allowUp = false, viewKey = '' } = {},
) {
  const close = useRef(onClose)
  close.current = onClose
  // A detail view can be replaced by its list without replacing the dialog node.
  return useCallback((node: T | null) => {
    ref.current = node
    if (!node) return
    const detach = bindSwipe(node, () => close.current(), handleOnly, allowUp)
    return () => {
      detach()
      ref.current = null
    }
  }, [ref, handleOnly, allowUp, viewKey])
}
