import firesideImage from './assets/concepts/01-fireside-lodge.png'
import neonImage from './assets/concepts/02-neon-count.png'
import trailImage from './assets/concepts/03-trail-to-121.png'

export type Swatch = {
  name: string
  hex: string
}

export type Concept = {
  id: string
  number: string
  name: string
  tag: string
  pitch: string
  summary: string
  immersion: string[]
  moods: string[]
  type: string
  bestFor: string
  /** Sampled from the concept frame. */
  palette: Swatch[]
  /** Legible accent for labels and highlights on the dark review board. */
  accent: string
  image: string
  alt: string
}

export const concepts: Concept[] = [
  {
    id: 'fireside-lodge',
    number: '01',
    name: 'Fireside Lodge',
    tag: 'Heritage',
    pitch: 'Classic cribbage by firelight.',
    summary:
      'A walnut-and-maple board, brass pegs and green baize in a cabin at night. The most faithful to the real thing: a ritual you settle into, not an app you tap through.',
    immersion: [
      'Tilt the phone and firelight rolls across the wood and brass (gyro parallax).',
      'Pegs leapfrog with a weighted wooden click, paired with a haptic tap.',
      'Crackling ambience, and the count called aloud: “Fifteen two, fifteen four…”',
    ],
    moods: ['Tactile', 'Cozy', 'Premium'],
    type: 'Engraved serif, gilt numerals',
    bestFor: 'Lifelong players, premium positioning',
    palette: [
      { name: 'Walnut', hex: '#552D18' },
      { name: 'Baize', hex: '#1B3A22' },
      { name: 'Brass', hex: '#C8913A' },
      { name: 'Ivory', hex: '#E6D5B8' },
      { name: 'Burgundy', hex: '#702719' },
    ],
    accent: '#D4A55A',
    image: firesideImage,
    alt: 'Fireside Lodge concept: a phone on a cabin table by a fireplace, showing a walnut cribbage board with brass and red pegs above a green felt play area with a count of 15, the cut card, the crib and the player’s hand.',
  },
  {
    id: 'neon-count',
    number: '02',
    name: 'Neon Count',
    tag: 'Competitive',
    pitch: 'Late-night cribbage as a sport.',
    summary:
      'The board becomes a one-lap neon track (30, 60, 90, home at 121) with a red skunk line you can feel coming. Glass cards, combo bursts and a shot clock are built for fast ranked play.',
    immersion: [
      'Pegs streak around the track, leaving light trails on every point scored.',
      'Combo bursts for fifteens, thirty-ones and runs, synced to haptic pulses.',
      'Shot clock, emotes and quick chat keep live matches fast and social.',
    ],
    moods: ['Kinetic', 'Social', 'Electric'],
    type: 'Geometric sans, bold tabular scores',
    bestFor: 'Competitive players, ranked ladders, tournaments',
    palette: [
      { name: 'Midnight', hex: '#050B24' },
      { name: 'Cyan', hex: '#00D6FF' },
      { name: 'Violet', hex: '#6C20C0' },
      { name: 'Magenta', hex: '#F621EB' },
      { name: 'Signal', hex: '#F51E48' },
    ],
    accent: '#2FD8FF',
    image: neonImage,
    alt: 'Neon Count concept: a phone showing a glowing cyan and magenta cribbage track marked 30, 60, 90 and 121 with a red skunk line, a pegging pile reaching 31 with a plus-two burst, two glass cards in hand, and Go, emote and chat controls.',
  },
  {
    id: 'trail-to-121',
    number: '03',
    name: 'Trail to 121',
    tag: 'Reimagined',
    pitch: 'The board becomes a world you travel.',
    summary:
      'The 121 holes become a winding trail from a red cabin, past a skunk-line signpost, up to a lighthouse at 121. Illustrated pips (pines, sunsets, moonlit lakes) give every deck a sense of place.',
    immersion: [
      'Your peg walks the trail as you score; landmarks mark each 30-hole street.',
      'Collectible maps with matching decks (lakeside, desert, harbor) released by season.',
      'Hands count themselves step by step, teaching new players as they play.',
    ],
    moods: ['Whimsical', 'Calm', 'Discoverable'],
    type: 'Rounded, friendly sans',
    bestFor: 'New and casual players, families, long-term progression',
    palette: [
      { name: 'Sage', hex: '#CBD3B9' },
      { name: 'Cream', hex: '#F2E1C9' },
      { name: 'Butter', hex: '#F1CA7A' },
      { name: 'Coral', hex: '#EC735A' },
      { name: 'Teal', hex: '#238C8A' },
    ],
    accent: '#F0846B',
    image: trailImage,
    alt: 'Trail to 121 concept: a phone showing a miniature diorama where the cribbage track winds from a red cabin past a skunk-line signpost up to a lighthouse at 121, with two peg characters, above a cream card tray holding the cut card, four illustrated cards and a Count Hand button.',
  },
]
