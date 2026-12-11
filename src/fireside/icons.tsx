import type { ReactNode, SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement>

function Stroke({ children, ...props }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      {children}
    </svg>
  )
}

export const IconLodge = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M3 11.5 12 4l9 7.5M5.5 9.6V20h13V9.6M10 20v-5h4v5M16.5 6.6V4.5h2v3.7" />
  </Stroke>
)
export const IconTables = (p: IconProps) => (
  <Stroke {...p}>
    <rect x="3.6" y="5" width="9.6" height="13.6" rx="1.8" transform="rotate(-9 8.4 11.8)" />
    <rect x="10.8" y="5.4" width="9.6" height="13.6" rx="1.8" transform="rotate(9 15.6 12.2)" />
  </Stroke>
)
export const IconTrophy = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M8 4h8v4.5a4 4 0 0 1-8 0V4ZM8 6H5.2a2.6 2.6 0 0 0 3.2 4.3M16 6h2.8a2.6 2.6 0 0 1-3.2 4.3M12 12.5V16M8.5 20h7M9.6 16h4.8l.6 4H9l.6-4Z" />
  </Stroke>
)
export const IconFriends = (p: IconProps) => (
  <Stroke {...p}>
    <circle cx="9" cy="8.5" r="3.2" />
    <path d="M3.5 19c.6-3.2 2.9-5 5.5-5s4.9 1.8 5.5 5" />
    <circle cx="16.6" cy="9.4" r="2.6" />
    <path d="M15.6 14.1c2.6-.3 4.6 1.3 5 4.4" />
  </Stroke>
)
export const IconUser = (p: IconProps) => (
  <Stroke {...p}>
    <circle cx="12" cy="8.5" r="3.5" />
    <path d="M5 20c.8-3.8 3.6-6 7-6s6.2 2.2 7 6" />
  </Stroke>
)
export const IconBell = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2H5l1.5-2ZM10 20.5a2 2 0 0 0 4 0" />
  </Stroke>
)
export const IconEye = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="2.8" />
  </Stroke>
)
export const IconEyeOff = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M2.5 12S6 5.5 12 5.5c1.6 0 3 .4 4.3 1.1M21.5 12s-3.5 6.5-9.5 6.5c-1.6 0-3-.4-4.3-1.1M4 4l16 16" />
  </Stroke>
)
export const IconLock = (p: IconProps) => (
  <Stroke {...p}>
    <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
  </Stroke>
)
export const IconPlus = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 5v14M5 12h14" />
  </Stroke>
)
export const IconChevronRight = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M9.5 6l6 6-6 6" />
  </Stroke>
)
export const IconChevronLeft = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M14.5 6l-6 6 6 6" />
  </Stroke>
)
export const IconSend = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M20.5 3.5 10 14M20.5 3.5 14 20.5l-4-6.5-6.5-4 17-6.5Z" />
  </Stroke>
)
export const IconChat = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M4.5 5.5h15a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H10l-4.5 3.5v-3.5h-1a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Z" />
  </Stroke>
)
export const IconSliders = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="17" r="2" />
  </Stroke>
)
export const IconLeave = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M14 4.5H6.5v15H14M10 12h10M17 9l3 3-3 3" />
  </Stroke>
)
export const IconSearch = (p: IconProps) => (
  <Stroke {...p}>
    <circle cx="11" cy="11" r="6" />
    <path d="M20 20l-4.5-4.5" />
  </Stroke>
)
export const IconCheck = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Stroke>
)
export const IconX = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Stroke>
)
export const IconBolt = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M13 3 5.5 13H12l-1 8 7.5-10H12l1-8Z" />
  </Stroke>
)
export const IconClock = (p: IconProps) => (
  <Stroke {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Stroke>
)
export const IconFlame = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 3.5c1 3 4.5 4.8 4.5 9a4.5 4.5 0 0 1-9 0c0-2 1-3.2 2-4 .2 1.6 1 2.5 2 2.8-.6-2.6-.3-5.3.5-7.8Z" />
  </Stroke>
)
export const IconUserPlus = (p: IconProps) => (
  <Stroke {...p}>
    <circle cx="10" cy="8.5" r="3.4" />
    <path d="M3.5 20c.7-3.7 3.4-6 6.5-6 1.7 0 3.2.6 4.4 1.7M18 13v6M15 16h6" />
  </Stroke>
)
export const IconRefresh = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4" />
  </Stroke>
)
export const IconFastForward = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M4 6.5v11l7-5.5-7-5.5ZM12.5 6.5v11l7-5.5-7-5.5Z" />
  </Stroke>
)
export const IconFlag = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M5.5 21V4M5.5 4.5h11.5l-2.4 4 2.4 4H5.5" />
  </Stroke>
)
export const IconGlobe = (p: IconProps) => (
  <Stroke {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17M12 3.5c2.3 2.4 3.5 5.2 3.5 8.5s-1.2 6.1-3.5 8.5c-2.3-2.4-3.5-5.2-3.5-8.5S9.7 5.9 12 3.5Z" />
  </Stroke>
)
export const IconChair = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M7.5 11.5V5.5A1.5 1.5 0 0 1 9 4h6a1.5 1.5 0 0 1 1.5 1.5v6M5.5 11.5h13M7 11.5 6 20M17 11.5l1 8.5M7.4 16h9.2" />
  </Stroke>
)
export const IconStar = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 3.8l2.5 5.1 5.6.8-4 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4-4 5.6-.8L12 3.8Z" />
  </Stroke>
)
export const IconPercent = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M18.5 5.5l-13 13" />
    <circle cx="7.5" cy="7.5" r="2.3" />
    <circle cx="16.5" cy="16.5" r="2.3" />
  </Stroke>
)
export const IconVolume = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3v-5ZM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.6 7.6 0 0 1 0 11" />
  </Stroke>
)
export const IconVibrate = (p: IconProps) => (
  <Stroke {...p}>
    <rect x="8" y="4" width="8" height="16" rx="2" />
    <path d="M4.8 9v6M19.2 9v6M2.2 10.5v3M21.8 10.5v3" />
  </Stroke>
)
export const IconVoice = (p: IconProps) => (
  <Stroke {...p}>
    <circle cx="9.5" cy="8" r="3.5" />
    <path d="M3 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5M17 6.5a4 4 0 0 1 0 5M19.6 4.5a7 7 0 0 1 0 9" />
  </Stroke>
)
export const IconPalette = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6 0-1 .8-1.7 1.8-1.7h2.2a3.7 3.7 0 0 0 3.7-3.7c0-4.1-3.8-7.3-8.5-7.3Z" />
    <circle cx="7.6" cy="11.4" r="1" />
    <circle cx="9.6" cy="7.6" r="1" />
    <circle cx="14.2" cy="7.2" r="1" />
  </Stroke>
)
export const IconBook = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M4 5.5c2.7-1.1 5.3-.9 8 .7 2.7-1.6 5.3-1.8 8-.7v13.2c-2.7-1.1-5.3-.9-8 .7-2.7-1.6-5.3-1.8-8-.7V5.5ZM12 6.2v13.2" />
  </Stroke>
)
export const IconQuestion = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M7.3 7.9a4.8 4.8 0 0 1 9.5 1c0 2.6-1.6 3.8-3.2 4.9-1.3.9-1.8 1.6-1.8 3m0 3.7v.3" />
  </Stroke>
)
export const IconLink = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M10 14a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1 1M14 10a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1-1" />
  </Stroke>
)
export const IconShare = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 15V3.5M8 7.5l4-4 4 4M5.5 12v6.5a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V12" />
  </Stroke>
)
export const IconMapPin = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
    <circle cx="12" cy="10" r="2.3" />
  </Stroke>
)
export const IconMoon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z" />
  </Stroke>
)
export const IconHourglass = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M7 3.5h10M7 20.5h10M8 3.5c0 4 4 5 4 8.5s-4 4.5-4 8.5M16 3.5c0 4-4 5-4 8.5s4 4.5 4 8.5" />
  </Stroke>
)
export const IconPlay = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M8 5.5v13l10-6.5-10-6.5Z" />
  </Stroke>
)
export const IconBracket = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M3.5 5h5v4.5h-5M3.5 14.5h5V19h-5M8.5 7.2H12v9.6H8.5M12 12h3.5M15.5 9.8h5v4.4h-5z" />
  </Stroke>
)
export const IconMedal = (p: IconProps) => (
  <Stroke {...p}>
    <circle cx="12" cy="14.5" r="5" />
    <path d="M8.6 3.5 11 9.7M15.4 3.5 13 9.7M12 12.4l.9 1.8 2 .3-1.4 1.4.3 2-1.8-.9-1.8.9.3-2-1.4-1.4 2-.3.9-1.8Z" />
  </Stroke>
)
export const IconHistory = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4M12 8v4.2l2.8 1.8" />
  </Stroke>
)
export const IconPair = (p: IconProps) => (
  <Stroke {...p}>
    <rect x="3.5" y="5" width="8" height="12" rx="1.5" />
    <rect x="12.5" y="7" width="8" height="12" rx="1.5" />
  </Stroke>
)
export const IconRun = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M3.5 19.5h4.5V15h4.5v-4.5H17V6h3.5" />
  </Stroke>
)
export const IconCrib = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 3.5v8M8.5 8l3.5 3.5L15.5 8M4.5 14h4l1.5 2.5h4l1.5-2.5h4v5.5h-15V14Z" />
  </Stroke>
)
export const IconLive = (p: IconProps) => (
  <Stroke {...p}>
    <circle cx="12" cy="12" r="2.2" />
    <path d="M8 8a5.6 5.6 0 0 0 0 8M16 8a5.6 5.6 0 0 1 0 8M5.2 5.2a9.6 9.6 0 0 0 0 13.6M18.8 5.2a9.6 9.6 0 0 1 0 13.6" />
  </Stroke>
)
export const IconShield = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 3.5l7 2.8v5.2c0 4.3-3 7.8-7 9-4-1.2-7-4.7-7-9V6.3l7-2.8Z" />
    <path d="M9 12l2.2 2.2L15.5 10" />
  </Stroke>
)
export const IconSparkle = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M11 3.5l1.6 5 5.4 2-5.4 2-1.6 5-1.6-5-5.4-2 5.4-2 1.6-5ZM18.5 15l.7 2 2 .8-2 .7-.7 2-.8-2-2-.7 2-.8.8-2Z" />
  </Stroke>
)
export const IconHand = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M8 13.5V6.5a1.5 1.5 0 0 1 3 0V12M11 11.5V5a1.5 1.5 0 0 1 3 0v6.5M14 11.5V6.5a1.5 1.5 0 0 1 3 0v7c0 3.9-2.6 7-6.3 7-2.5 0-4.2-1.4-5.3-3.5L3.9 13.8a1.4 1.4 0 0 1 2.4-1.5L8 14.6" />
  </Stroke>
)
export const IconDeck = (p: IconProps) => (
  <Stroke {...p}>
    <rect x="5.5" y="6.5" width="11.5" height="14" rx="2" />
    <path d="M8.5 3.5H17a2 2 0 0 1 2 2V17" />
  </Stroke>
)

export const IconCrown = (p: IconProps) => (
  <svg viewBox="0 0 26 18" fill="currentColor" aria-hidden {...p}>
    <path d="M2 15 0.6 3.8l6.2 4.8L13 0l6.2 8.6 6.2-4.8L24 15H2Zm0 1.4h22V18H2v-1.6Z" />
  </svg>
)

export const PegGlyph = (p: IconProps) => (
  <svg viewBox="0 0 12 24" fill="currentColor" aria-hidden {...p}>
    <circle cx="6" cy="5" r="4.25" />
    <path d="M4.1 10.4h3.8l-.75 12a1.15 1.15 0 0 1-2.3 0Z" />
  </svg>
)

export const Flourish = (p: IconProps) => (
  <svg viewBox="0 0 40 10" fill="none" stroke="currentColor" strokeWidth={1.1} strokeLinecap="round" aria-hidden {...p}>
    <path d="M1 5h18M24 5c2-3.2 6-3.2 7.5 0 1.2 2.6-1.8 3.8-3 2.2M24 5c3.4 0 8.2-.2 15 0" />
    <circle cx="21.4" cy="5" r="1.3" fill="currentColor" stroke="none" />
  </svg>
)

export function StatusIcons() {
  return (
    <span className="flex items-center gap-[6px]" aria-hidden>
      <svg viewBox="0 0 18 12" width="18" height="12" fill="currentColor">
        <rect x="0" y="8" width="3" height="4" rx="1" />
        <rect x="5" y="5.5" width="3" height="6.5" rx="1" />
        <rect x="10" y="3" width="3" height="9" rx="1" />
        <rect x="15" y="0" width="3" height="12" rx="1" />
      </svg>
      <svg viewBox="0 0 16 12" width="16" height="12" fill="currentColor">
        <path d="M8 2.4c2.4 0 4.6.9 6.3 2.5l1.2-1.3A10.6 10.6 0 0 0 8 .6 10.6 10.6 0 0 0 .5 3.6l1.2 1.3A8.9 8.9 0 0 1 8 2.4Zm0 3.6c1.4 0 2.7.5 3.7 1.4l1.2-1.3A7.2 7.2 0 0 0 8 4.2c-1.8 0-3.6.7-4.9 1.9l1.2 1.3c1-.9 2.3-1.4 3.7-1.4Zm0 3.5c.5 0 1 .2 1.4.5L8 11.6 6.6 10c.4-.3.9-.5 1.4-.5Z" />
      </svg>
      <svg viewBox="0 0 27 13" width="27" height="13" fill="none">
        <rect x="0.5" y="0.5" width="23" height="12" rx="3.5" stroke="currentColor" strokeOpacity="0.45" />
        <rect x="2" y="2" width="17" height="9" rx="2" fill="currentColor" />
        <path d="M25 4.5v4c.8-.3 1.4-1.1 1.4-2s-.6-1.7-1.4-2Z" fill="currentColor" fillOpacity="0.45" />
      </svg>
    </span>
  )
}
