import { createContext } from 'react'
import type { BoardFinish } from '../../shared/career'
import honey from '../assets/rooms/honey-wood.webp'
import mahogany from '../assets/rooms/mahogany.webp'
import maple from '../assets/rooms/maple-grain.svg'

export const BoardFinishContext = createContext<BoardFinish>('room')
export const finishWoods = { honey, mahogany, maple } as const
