import { useId } from 'react'
import type { MembershipPlanTier } from '../../shared/membership-plans'
import { canUseFelt, isStudyRoom, STUDY_ROOMS, TABLE_STYLES, type TableFelt } from '../../shared/table-styles'
import { IconCheck, IconChevronRight, IconLock, IconPalette } from './icons'
import { STUDY_ROOM_ART } from './study-rooms'

const classicRooms = ['green', 'red', 'blue', 'spruce', 'plum'] as const
const cloth: Record<(typeof classicRooms)[number], string> = {
  green: 'Forest green and warm brass',
  red: 'Claret and burnished brass',
  blue: 'Navy blue and parchment',
  spruce: 'Spruce blue-green and copper',
  plum: 'Deep plum and antique gold',
}

export function RoomDesignPicker({ current, onSelect, disabled, access }: {
  current: TableFelt
  onSelect: (felt: TableFelt) => void
  disabled?: boolean
  access?: { tier: MembershipPlanTier; coreOnly: boolean }
}) {
  const group = useId()
  return (
    <details className="fs-theme-picker">
      <summary><IconPalette /><span>Table designs<strong>{TABLE_STYLES[current].name}</strong></span><IconChevronRight /></summary>
      <fieldset className="fs-design-list"><legend className="sr-only">Choose a table design</legend>
        {[...classicRooms, ...STUDY_ROOMS].map(id => {
          if (access?.coreOnly && TABLE_STYLES[id].club) return null
          const locked = !!access && !canUseFelt(access.tier, id)
          const tier = isStudyRoom(id) ? 'Club Pro' : 'Club'
          const name = TABLE_STYLES[id].name
          const room = isStudyRoom(id) ? STUDY_ROOM_ART[id] : null
          return <label key={id} className="fs-room-choice" data-selected={current === id}>
            <input type="radio" className="sr-only" name={group} checked={current === id}
              aria-label={locked ? name + ' · ' + tier + ' required' : name}
              disabled={disabled || locked} onChange={() => onSelect(id)} />
            {room ? <span aria-hidden className="fs-room-preview">
              <img src={room.room} alt="" loading="lazy" />
              <img src={room.deck} alt="" loading="lazy" className="fs-room-deck" />
            </span> : <span aria-hidden data-felt={id} className="fs-felt-swatch fs-room-swatch" />}
            <span className="fs-room-copy"><strong>{name}</strong>
              <small>{isStudyRoom(id) ? STUDY_ROOM_ART[id].description : cloth[id]}{locked && ' · ' + tier}</small></span>
            <span className="fs-room-state" aria-hidden>{locked ? <IconLock /> : current === id ? <IconCheck /> : null}</span>
          </label>
        })}
      </fieldset>
    </details>
  )
}
