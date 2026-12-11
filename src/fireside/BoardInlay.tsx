import type { BoardFinish } from '../../shared/career'

/** Cabinetmaker's inlay for the blank centre of either track. No marks overlap the holes. */
export function BoardInlay({ finish, x, y, scale = 1 }: { finish: BoardFinish; x: number; y: number; scale?: number }) {
  if (finish === 'room') return null
  return <g transform={`translate(${x} ${y}) scale(${scale})`} aria-hidden="true">
    {finish === 'honey' ? <g fill="none" stroke="#805324" strokeWidth="2">
      <path d="M-24 -3H24M-24 3H24" />
      <path d="M-16 0H16" stroke="#edd09a" />
    </g> : finish === 'mahogany' ? <g fill="#dcc17d" stroke="#462e1f" strokeWidth="1.3">
      <path d="M-22 0l7-4 7 4-7 4zm17 0L0-6l5 6-5 6zm13 0 7-4 7 4-7 4z" />
    </g> : <g stroke="#694932" strokeWidth="1.4">
      <path fill="#9e6951" d="M-21 0l9-5 9 5-9 5zm24 0 9-5 9 5-9 5z" />
      <path fill="#eee0ab" d="M-9 0l9-6 9 6-9 6z" />
    </g>}
  </g>
}
