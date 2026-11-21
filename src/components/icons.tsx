import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement>

const stroke = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const

export function IconExpand(props: IconProps) {
  return (
    <svg {...stroke} {...props}>
      <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />
    </svg>
  )
}

export function IconClose(props: IconProps) {
  return (
    <svg {...stroke} {...props}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}

export function IconArrowLeft(props: IconProps) {
  return (
    <svg {...stroke} {...props}>
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  )
}

export function IconArrowRight(props: IconProps) {
  return (
    <svg {...stroke} {...props}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  )
}

export function IconDownload(props: IconProps) {
  return (
    <svg {...stroke} {...props}>
      <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
    </svg>
  )
}

/** A cribbage peg, used as the board's mark. */
export function PegGlyph(props: IconProps) {
  return (
    <svg viewBox="0 0 12 24" fill="currentColor" aria-hidden {...props}>
      <circle cx="6" cy="5" r="4.25" />
      <path d="M4.1 10.4h3.8l-.75 12a1.15 1.15 0 0 1-2.3 0Z" />
    </svg>
  )
}
