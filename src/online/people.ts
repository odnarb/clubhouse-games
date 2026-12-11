import eli from '../assets/fireside/eli.webp'
import gus from '../assets/fireside/gus.webp'
import hazel from '../assets/fireside/hazel.webp'
import june from '../assets/fireside/june.webp'
import margaret from '../assets/fireside/margaret.webp'
import nora from '../assets/fireside/nora.webp'
import priya from '../assets/fireside/priya.webp'
import ruth from '../assets/fireside/ruth.webp'
import theo from '../assets/fireside/theo.webp'
import walt from '../assets/fireside/walt.webp'

export type Presence = 'online' | 'playing' | 'away' | 'offline'

export type Person = {
  id: string
  name: string
  first: string
  handle: string
  avatar?: string
  place: string
  rating: number
  /** Base presence; sitting at a live table always reads as "playing". */
  presence: Presence
}

export const ME_ID = 'me'

const person = (
  id: string,
  name: string,
  handle: string,
  place: string,
  rating: number,
  presence: Presence,
  avatar?: string,
): Person => ({ id, name, first: name.split(' ')[0], handle, place, rating, presence, avatar })

export const PRACTICE_GUEST = person(ME_ID, 'You', '', '', 0, 'online')

export const PEOPLE: Person[] = [
  PRACTICE_GUEST,
  person('margaret', 'Margaret Lindqvist', '@marg121', 'Duluth, MN', 1712, 'online', margaret),
  person('hazel', 'Hazel Okafor', '@hazelpegs', 'Madison, WI', 1596, 'online', hazel),
  person('walt', 'Walt Brenner', '@waltb', 'Ely, MN', 1655, 'online', walt),
  person('june', 'June Park', '@junebug', 'St. Paul, MN', 1402, 'online', june),
  person('theo', 'Theo Marchetti', '@theo_m', 'Milwaukee, WI', 1538, 'online', theo),
  person('ruth', 'Ruth Delacroix', '@grannyruth', 'Marquette, MI', 1801, 'away', ruth),
  person('gus', 'Gus Halvorsen', '@gus_h', 'Grand Marais, MN', 1567, 'online', gus),
  person('priya', 'Priya Natarajan', '@priyan', 'Chicago, IL', 1623, 'online', priya),
  person('eli', 'Eli Navarro', '@elinav', 'Green Bay, WI', 1350, 'online', eli),
  person('nora', 'Nora Quinn', '@noraq', 'Thunder Bay, ON', 1588, 'online', nora),
  person('clem', 'Clem Ashby', '@clem', 'Ashland, WI', 1441, 'online'),
  person('dot', 'Dot Whitfield', '@dotw', 'Bemidji, MN', 1619, 'online'),
  person('arlo', 'Arlo Pine', '@arlop', 'Houghton, MI', 1376, 'online'),
  person('bea', 'Bea Lindgren', '@bea_l', 'Two Harbors, MN', 1532, 'away'),
  person('hank', 'Hank Sorensen', '@hanks', 'Eau Claire, WI', 1488, 'online'),
  person('ivy', 'Ivy Tran', '@ivytran', 'Rochester, MN', 1574, 'offline'),
  person('mo', 'Mo Haddad', '@mohaddad', 'Dearborn, MI', 1460, 'online'),
  person('rosa', 'Rosa Vega', '@rosav', 'Kenosha, WI', 1521, 'online'),
]
