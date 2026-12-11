import { useId } from 'react'
import veneers from '../research/theme-atlas/veneer.webp'

type Theme = 'midnight' | 'prairie' | 'celadon'
type Seat = 'you' | 'rosa'
const seats: Seat[] = ['you', 'rosa']

// The short board in ../classic-tables/board.js has two rows of 30 per player.
// A second circuit uses the same holes for 61–120. The game hole is shared.
const rows = { you: [53, 71], rosa: [143, 125] }
const scores = { you: [39, 42], rosa: [36, 38] }
const stationX = (i: number) => 78 + 89 * Math.floor(i / 5) + 14.8 * (i % 5)

function station(seat: Seat, score: number) {
  if (score >= 121) return { x: 33, y: 98 }
  if (score <= 0) return { x: score === 0 ? 49 : 31, y: rows[seat][0] }
  const i = (score - 1) % 60
  return { x: stationX(i < 30 ? i : 59 - i), y: rows[seat][i < 30 ? 0 : 1] }
}

const finishes = {
  midnight: { face: '#5a3328', edge: '#37221c', trim: '#d8b575', track: '#e0c394', shine: '#f3dcac', ink: '#f8e7c2', radius: 8 },
  prairie: { face: '#e4c598', edge: '#876b45', trim: '#81553a', track: '#f2d8b0', shine: '#fff0d4', ink: '#3c2d23', radius: 10 },
  celadon: { face: '#ae713c', edge: '#573a2c', trim: '#49382b', track: '#e7cd9b', shine: '#f8e7ba', ink: '#2e251b', radius: 15 },
}

function MapleGrain({ grainId }: { grainId: string }) {
  return <>
    <filter id={grainId} x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
      <feTurbulence baseFrequency=".007 .29" numOctaves="2" seed="17" stitchTiles="stitch" />
      <feColorMatrix type="matrix" values="0 0 0 0 .45  0 0 0 0 .28  0 0 0 0 .12  .52 0 0 0 -.12" />
    </filter>
    <rect x="6" y="16" width="648" height="153" fill="#edcf9f" />
    {Array.from({ length: 17 }, (_, i) => {
      const y = 17 + i * 9
      const bow = 5 + Math.sin(i * .56) * 12
      return <path key={i} d={`M0 ${y}C88 ${y - bow} 130 ${y + 2 * bow} 222 ${y + bow}S425 ${y - bow} 500 ${y}S630 ${y + 5} 666 ${y - 3}`}
        fill="none" stroke={i % 3 === 0 ? '#fff0ca' : '#9f7448'} strokeWidth={i % 3 === 0 ? 1.4 : .8} opacity=".32" />
    })}
    <rect x="6" y="16" width="648" height="153" filter={`url(#${grainId})`} />
  </>
}

function BoardTrim({ theme }: { theme: Theme }) {
  const finish = finishes[theme]
  if (theme === 'prairie') return <g fill="none" stroke={finish.trim}>
    <path d="M22 36V25h84l9 3h430l9-3h84v11M22 151v9h84l9-3h430l9 3h84v-9" strokeWidth="1.8" />
    <path d="M26 37V30h17v-3m-12 10v-4h16m586 4v-7h-17v-3m12 10v-4h-16" strokeWidth="1.35" />
  </g>
  if (theme === 'celadon') return <g fill="none">
    <rect x="14" y="23" width="632" height="139" rx="9" stroke={finish.trim} strokeWidth="2.6" />
    <rect x="17" y="26" width="626" height="133" rx="6.5" stroke="#ebca8c" strokeWidth=".9" />
  </g>
  return <g fill="none" stroke={finish.trim}>
    <rect x="13" y="22" width="634" height="140" rx="4" strokeWidth="1.8" />
    <path d="M18 38V27h42m-42 120v10h42m582-119V27h-42m42 120v10h-42" strokeWidth="1.4" />
    {[18, 596].map(x => <g key={x} transform={`translate(${x} 0)`}>
      <path d="m0 32 5-5 5 5-5 5zM39 152l5-5 5 5-5 5z" fill="#caa56c" strokeWidth=".65" />
    </g>)}
  </g>
}

function Peg({ seat, score, id, vertical }: { seat: Seat; score: number; id: string; vertical: boolean }) {
  const { x, y } = station(seat, score)
  const gold = seat === 'you'
  return <g transform={`translate(${x} ${y}) rotate(${vertical ? -90 : 0})`} data-peg={seat} data-score={score}>
    <path d="M-1 1Q5 2 16-3q1-1.8-3-1.4L0-1Z" fill="#271609" opacity=".36" />
    <g transform="rotate(-7)" fill={`url(#${id}-${gold ? 'brass' : 'enamel'})`} stroke={gold ? '#49341f' : '#512d24'} strokeLinejoin="round">
      <path d="m-1.25 .7-1.5-12.8-.95-3.9h7.4l-.95 3.9L1.25.7z" strokeWidth="1" />
      <path d="M-2.7-13.1h5.4M-2.8-15h5.6" fill="none" strokeWidth=".8" />
      {gold ? <>
        <path d="M-6.2-20v3.7q6.2 4.1 12.4 0V-20Z" strokeWidth="1.1" />
        <ellipse cy="-20" rx="6.2" ry="3.05" fill="#edcb8a" strokeWidth="1.25" />
        <path d="M-4.7-20.3q2-1.65 5.5-1.35" fill="none" stroke="#fff2cc" strokeLinecap="round" />
      </> : <>
        <path d="m-5.7-18 1.2-3.7 4.5-3.4 4.5 3.4 1.2 3.7Q.2-13.7-5.7-18Z" strokeWidth="1.1" />
        <path d="m-3.8-20.7 3.4-2.6" fill="none" stroke="#ffcab1" strokeLinecap="round" />
      </>}
    </g>
  </g>
}

export function ScoreBoard({ theme, vertical = false }: { theme: Theme; vertical?: boolean }) {
  const id = 'score-' + useId().replace(/[^\w-]/g, '')
  const f = finishes[theme]
  const paint = (name: string) => `url(#${id}-${name})`
  const hole = `#${id}-hole`
  return <svg xmlns="http://www.w3.org/2000/svg" className="bt-score-board" width="100%" height="100%" viewBox={vertical ? '0 0 180 660' : '0 8 660 180'}
    role="img" aria-label="Cribbage board. You, 39 and 42. Rosa, 36 and 38. First of two circuits of 60. Game hole 121." style={{ display: 'block' }}>
    <defs>
      <clipPath id={`${id}-face`}><rect x="6" y="16" width="648" height="153" rx={f.radius} /></clipPath>
      <linearGradient id={`${id}-edge`} x2="0" y2="1"><stop stopColor={f.trim} /><stop offset=".52" stopColor={f.edge} /><stop offset="1" stopColor="#34271e" /></linearGradient>
      <linearGradient id={`${id}-varnish`} x2=".15" y2="1"><stop stopColor="#fff1c5" stopOpacity=".18" /><stop offset=".43" stopColor="#fff3d0" stopOpacity=".01" /><stop offset="1" stopColor="#28160f" stopOpacity=".23" /></linearGradient>
      <linearGradient id={`${id}-pad`} x2="0" y2="1"><stop stopColor={f.shine} /><stop offset=".2" stopColor={f.track} /><stop offset=".76" stopColor={f.track} /><stop offset="1" stopColor={f.shine} /></linearGradient>
      <linearGradient id={`${id}-brass`}><stop stopColor="#715331" /><stop offset=".47" stopColor="#fff0b3" /><stop offset=".69" stopColor="#c1985b" /><stop offset="1" stopColor="#73512a" /></linearGradient>
      <linearGradient id={`${id}-enamel`}><stop stopColor="#652e29" /><stop offset=".39" stopColor="#e18c71" /><stop offset=".55" stopColor="#ae5346" /><stop offset="1" stopColor="#672b28" /></linearGradient>
      <g id={`${id}-hole`}><ellipse cy=".68" rx="3.65" ry="3.4" fill="#fff0c5" /><ellipse rx="3.55" ry="3.19" fill="#61462e" /><ellipse cy="-.55" rx="2.96" ry="2.55" fill="#201b17" /></g>
    </defs>
    <g transform={vertical ? 'translate(188 0) rotate(90)' : undefined}>
      <rect x="6" y="23" width="648" height="157" rx={f.radius + 1} fill="#1d160f" opacity=".5" />
      <rect x="6" y="20" width="648" height="157" rx={f.radius} fill={paint('edge')} stroke={f.edge} strokeWidth="1.3" />
      <g clipPath={paint('face')}>
        <rect x="6" y="16" width="648" height="153" fill={f.face} />
        {theme === 'prairie' ? <MapleGrain grainId={`${id}-fiber`} /> :
          <svg x="6" y="16" width="648" height="153" viewBox={theme === 'midnight' ? '51 57 47.5 26' : '51 10 47.5 26'} preserveAspectRatio="none">
            <image href={veneers} width="100" height="100" preserveAspectRatio="none" />
          </svg>}
        {theme === 'midnight' && <rect x="6" y="16" width="648" height="153" fill="#341e18" opacity=".35" />}
        {theme === 'celadon' && <rect x="6" y="16" width="648" height="153" fill="#d6ae78" opacity=".42" />}
        <rect x="6" y="16" width="648" height="153" fill={paint('varnish')} />
      </g>
      <rect x="6" y="16" width="648" height="153" rx={f.radius} fill="none" stroke={f.trim} />
      <BoardTrim theme={theme} />
      {seats.map(seat => <g key={seat}>
        {Array.from({ length: 6 }, (_, group) => {
          const x = stationX(group * 5) - 11
          const y = Math.min(...rows[seat]) - 9
          return <g key={group} data-counting-block={`${seat}-${group + 1}`}>
            <rect x={x - .6} y={y - .6} width="82.2" height="36.6" rx="2.1" fill={f.edge} />
            <rect x={x} y={y} width="81" height="35" rx="1.7" fill={paint('pad')} stroke={f.trim} strokeWidth=".75" />
            <path d={`M${x + 3} ${y + 1.6}h75`} stroke={f.shine} strokeWidth="1.05" />
          </g>
        })}
        {Array.from({ length: 60 }, (_, i) => <use key={i} href={hole} {...station(seat, i + 1)} data-seat={seat} data-station={i + 1} />)}
        <rect x="23" y={rows[seat][0] - 6.6} width="34" height="13.2" rx="6" stroke={f.trim} fill={f.track} />
        <use href={hole} {...station(seat, -1)} data-parking="rear" /><use href={hole} {...station(seat, 0)} data-parking="front" />
      </g>)}
      <g fill="none" stroke={f.ink} strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        <path d="M596 53h12a9 9 0 0 1 0 18h-10m4-3.3-4 3.3 4 3.3M596 143h12a9 9 0 0 0 0-18h-10m4-3.3-4 3.3 4 3.3" />
      </g>
      <circle cx="33" cy="98" r="6.7" fill={f.track} stroke={f.trim} strokeWidth="1.3" /><use href={hole} {...station('you', 121)} data-finish="121" />
      {theme === 'celadon' && <rect x={vertical ? 321 : 245} y={vertical ? 82 : 88.6} width={vertical ? 18 : 170} height={vertical ? 32 : 18.8} rx="2.5" fill="#e9ca98" opacity=".8" />}
      <g fill={f.ink} fontFamily="Georgia, serif" fontSize="13" fontWeight="bold" textAnchor="middle">
        <text transform={vertical ? 'translate(56 98) rotate(-90)' : 'translate(60 98)'} y="4">121</text>
        <text transform={vertical ? 'translate(330 98) rotate(-90)' : 'translate(330 98)'} y="4" letterSpacing={vertical ? 0 : 1.8}>{vertical ? 'I / II' : 'CIRCUIT  I  OF  II'}</text>
      </g>
      {seats.map(seat => scores[seat].map(score => <Peg key={`${seat}-${score}`} seat={seat} score={score} id={id} vertical={vertical} />))}
    </g>
  </svg>
}

const cardColors = {
  midnight: { paper: '#f3e8ce', ground: '#1c3439', line: '#ccac70' },
  prairie: { paper: '#f2e4c7', ground: '#203b30', line: '#d3b17f' },
  celadon: { paper: '#f7efda', ground: '#d0d9c4', line: '#405b46' },
}

function HempBack({ id }: { id: string }) {
  return <>
    <defs><pattern id={`${id}-leaves`} patternUnits="userSpaceOnUse" x="35" y="49" width="14" height="24.2487">
      <g fill="none" stroke="#d8bd82" strokeWidth=".45" strokeLinejoin="round" strokeLinecap="round">
        <path d="M0 0h14M0 12.1244h14M0 24.2487h14M0 0l7 12.1244L14 0M0 24.2487l7-12.1243 7 12.1243" />
        <path d="M0 0l7 4.0415L14 0m-7 4.0415v8.0829M0 0v8.0829l7 4.0415 7-4.0415V0M0 24.2487l7-4.0414 7 4.0414m-7-4.0414v-8.0829M0 24.2487v-8.0829l7-4.0414 7 4.0414v8.0829" />
      </g></pattern></defs>
    <rect x="8.5" y="8.5" width="53" height="81" rx=".9" fill={`url(#${id}-leaves)`} />
    <g fill="none" stroke="#e0c790" strokeWidth=".63"><rect x="7" y="7" width="56" height="84" rx="1.3" />
      <path d="M7 15h2v-5h5V7m49 76h-2v5h-5v3M7 83h2v5h5v3m49-76h-2v-5h-5V7" /></g>
  </>
}

function QuiltBack() {
  return <>
    <rect x="8.1" y="8.1" width="53.8" height="81.8" rx=".6" fill="none" stroke="#b27056" strokeWidth="2.8" />
    <rect x="8.1" y="8.1" width="53.8" height="81.8" rx=".6" pathLength="100" fill="none" stroke="#f6d3a0" strokeWidth=".42" strokeDasharray="1 .5625" />
    <path d="m35 14.5 21.3 34.5L35 83.5 13.7 49z" fill="#a14636" stroke="#dfb77c" strokeWidth="1.25" />
    <path d="m35 19.1 17.9 29.9L35 78.9 17.1 49z" pathLength="100" fill="none" stroke="#f3c4a0" strokeWidth=".58" strokeDasharray="1 .5625" />
    <path d="m35 28.8 12.6 20.2L35 69.2 22.4 49z" fill="#ca8c58" /><path d="m35 32.8 9.8 16.2L35 65.2 25.2 49z" fill="#264233" />
    <path d="m35 40.7 5 8.3-5 8.3-5-8.3z" fill="#ead29c" />
    <g stroke="#cfaf82" strokeWidth=".55" fill="none"><path d="m12 25 6-10m-6 15 9-15m37 58-6 10m6-15-9 15m9-58-6-10m6 15-9-15M12 73l6 10m-6-15 9 15" /></g>
  </>
}

function BotanicalBack({ id }: { id: string }) {
  return <>
    <defs><g id={`${id}-sprig`}>
      <path d="M35 44q3.5-11.5.5-23.5M36.2 36q-5-5-9-7m9.6 1.8q5-6 8.5-7.8" fill="none" stroke="#3f5b46" strokeWidth="1.05" strokeLinecap="round" />
      <path d="M34.9 35.2Q27 36.4 23.4 26.1q9.1 1.6 11.5 9.1Zm2.3-5.6q.4-7.9 9.8-9.9-2.3 7.5-9.8 9.9Z" fill="#527659" />
      <path d="M35.6 26.2q-7-4.3-6.8-9.3 5.6.4 7.1 5.6-2.9-5.7-.4-11 4.2 3.8 2 10.3 3.2-6.1 7-5.8-.9 6.8-8.9 10.2Z" fill="#536a4d" />
      <path d="m25.8 28.3 5.8 4.3m8.4-5.9 4.3-4.2" fill="none" stroke="#c5cfae" strokeWidth=".46" />
      <path d="M20 44.5h30" stroke="#87764e" strokeWidth=".55" />
    </g></defs>
    <rect x="8" y="8" width="54" height="82" rx=".7" fill="none" stroke="#7a805d" strokeWidth=".62" />
    <g fill="none" stroke="#536a50" strokeWidth=".65"><path d="M10 17v-7h8m42 71v7h-8M10 81v7h8m42-71v-7h-8M9 49h18m16 0h18" /><path d="m35 45.9 4.5 3.1-4.5 3.1-4.5-3.1z" /></g>
    <use href={`#${id}-sprig`} /><use href={`#${id}-sprig`} transform="rotate(180 35 49)" />
  </>
}

export function CardBack({ theme }: { theme: Theme }) {
  const id = 'back-' + useId().replace(/[^\w-]/g, '')
  const c = cardColors[theme]
  return <svg xmlns="http://www.w3.org/2000/svg" className="bt-card-back" width="100%" height="100%" viewBox="0 0 70 98" role="img"
    aria-label="Face-down playing card" style={{ display: 'block' }}>
    <rect x=".45" y=".45" width="69.1" height="97.1" rx="4.1" fill={c.paper} stroke="#95866d" strokeWidth=".9" />
    <rect x="3" y="3" width="64" height="92" rx="2.4" fill={c.ground} />
    <rect x="4.8" y="4.8" width="60.4" height="88.4" rx="1.6" stroke={c.line} strokeWidth=".65" fill="none" />
    {theme === 'midnight' ? <HempBack id={id} /> : theme === 'prairie' ? <QuiltBack /> : <BotanicalBack id={id} />}
  </svg>
}
