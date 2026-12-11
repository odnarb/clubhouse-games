import { createContext, useContext } from 'react'
import type { StudyRoom } from '../../shared/table-styles'
import midnight from '../assets/rooms/midnight.webp'
import prairie from '../assets/rooms/prairie.webp'
import celadon from '../assets/rooms/celadon.webp'
import midnightDeck from '../assets/rooms/midnight-deck.svg'
import prairieDeck from '../assets/rooms/prairie-deck.svg'
import celadonDeck from '../assets/rooms/celadon-deck.svg'

export const STUDY_ROOM_ART = {
  midnight: { room: midnight, deck: midnightDeck, description: 'Mahogany, blue-black baize, and old-gold marquetry.' },
  prairie: { room: prairie, deck: prairieDeck, description: 'Honey maple, evergreen cloth, and a quilt-diamond deck.' },
  celadon: { room: celadon, deck: celadonDeck, description: 'Honey wood, pale celadon cloth, and botanical card backs.' },
} satisfies Record<StudyRoom, { room: string; deck: string; description: string }>

export const StudyRoomContext = createContext<StudyRoom | null>(null)
export const useStudyRoom = () => useContext(StudyRoomContext)
