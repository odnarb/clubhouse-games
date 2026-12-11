import { memo, useId } from "react";
import type { StudyRoom } from "../../shared/table-styles";
import type { PegPair, Player } from "../game/engine";
import honey from "../assets/rooms/honey-wood.webp";
import mahogany from "../assets/rooms/mahogany.webp";
import maple from "../assets/rooms/maple-grain.svg";
import { circuitHolePoint, circuitNumber } from "./board-geometry";
import type { BoardFinish } from "../../shared/career";
import { finishWoods } from "./board-finishes";
import { BoardInlay } from "./BoardInlay";

const materials = {
  midnight: { wood: mahogany, radius: 8 },
  prairie: { wood: maple, radius: 10 },
  celadon: { wood: honey, radius: 15 },
};
const seats = ["you", "opp"] as const;

const DrilledLanes = memo(function DrilledLanes({ id }: { id: string }) {
  const hole = `#${id}-hole`;
  return seats.map(player => {
    const start = circuitHolePoint(player, 0, 121);
    const railTop = Math.min(start.y, circuitHolePoint(player, 60, 121).y) - 9;
    return <g key={player} data-board-lane={player}>
      {Array.from({ length: 6 }, (_, group) => {
        const x = circuitHolePoint(player, 1 + group * 5, 121).x - 11;
        return <g key={group} data-counting-block={group + 1}>
          <rect x={x} y={railTop} width="81" height="35" rx="1.7" fill={`url(#${id}-panel)`} stroke="var(--board-trim)" strokeWidth="1" />
          <path d={`M${x + 3} ${railTop + 1.6}h75`} stroke="var(--board-shine)" strokeWidth="1.05" />
        </g>;
      })}
      {Array.from({ length: 60 }, (_, index) => {
        const station = index + 1;
        return <use key={station} href={hole} {...circuitHolePoint(player, station, 121)} data-station={station} />;
      })}
      <rect x="23" y={start.y - 6.6} width="34" height="13.2" rx="6" stroke="var(--board-trim)" fill="var(--board-track)" />
      <use href={hole} {...circuitHolePoint(player, -1, 121)} /><use href={hole} {...start} />
    </g>;
  });
});

function Inlay({ room }: { room: StudyRoom }) {
  if (room === "celadon") return <g fill="none">
    <rect x="14" y="23" width="632" height="139" rx="9" stroke="var(--board-trim)" strokeWidth="2.6" />
    <rect x="17" y="26" width="626" height="133" rx="6.5" stroke="#ebca8c" strokeWidth=".9" />
  </g>;
  if (room === "prairie") return <g fill="none" stroke="var(--board-trim)">
    <path d="M22 36V25h84l9 3h430l9-3h84v11M22 151v9h84l9-3h430l9 3h84v-9" strokeWidth="1.8" />
    <path d="M26 37V30h17v-3m-12 10v-4h16m586 4v-7h-17v-3m12 10v-4h-16" strokeWidth="1.35" />
  </g>;
  return <g fill="none" stroke="var(--board-trim)">
    <rect x="13" y="22" width="634" height="140" rx="4" strokeWidth="1.8" />
    <path d="M18 38V27h42m-42 120v10h42m582-119V27h-42m42 120v10h-42" strokeWidth="1.4" />
    <path d="m18 32 5-5 5 5-5 5zm39 120 5-5 5 5-5 5zm539-120 5-5 5 5-5 5zm39 120 5-5 5 5-5 5z" fill="#caa56c" />
  </g>;
}

function CircuitMarker({ target, brass, red }: { target: number; brass: number; red: number }) {
  const total = target === 61 ? "I" : "II";
  const brassLap = circuitNumber(brass, target) === 1 ? "I" : "II";
  const redLap = circuitNumber(red, target) === 1 ? "I" : "II";
  const split = brassLap !== redLap;
  return <g fill="var(--board-ink)" fontFamily="Georgia, serif" fontWeight="bold" textAnchor="middle">
    <g className="fs-circuit-horizontal">
      <rect x="43" y="88" width="30" height="19" rx="3" fill="var(--board-legend)" />
      <rect x="259" y="88" width="142" height="19" rx="3" fill="var(--board-legend)" />
      <text x="58" y="102" fontSize="13">{target}</text>
      <text x="330" y="102" fontSize="13" letterSpacing="1.3">
        {split ? `BRASS  ${brassLap}   ·   RED  ${redLap}` : target === 61 ? "ONE CIRCUIT" : `CIRCUIT  ${brassLap}  OF  II`}
      </text>
    </g>
    <g className="fs-circuit-vertical" fontSize="13">
      <rect x="46" y="82" width="20" height="32" rx="3" fill="var(--board-legend)" />
      <rect x={split ? 310 : 320} y="79" width={split ? 43 : 20} height="38" rx="3" fill="var(--board-legend)" />
      <text transform="translate(56 98) rotate(90)" y="4">{target}</text>
      {split ? <>
        <g transform="translate(343 98) rotate(90)"><circle cx="-8" cy="-1" r="3" fill="#d6ac65" stroke="#5c4426" /><text x="4" y="4">{brassLap}</text></g>
        <g transform="translate(320 98) rotate(90)"><rect x="-11" y="-4" width="6" height="6" fill="#b3584a" stroke="#642b24" /><text x="4" y="4">{redLap}</text></g>
      </> : <text transform="translate(330 98) rotate(90)" y="4">{brassLap} / {total}</text>}
    </g>
  </g>;
}

export function CircuitBoardFace({ room, target, pegs, finish = "room" }: { room: StudyRoom; target: number; pegs: Record<Player, PegPair>; finish?: BoardFinish }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const { wood, radius } = materials[room];
  const brass = Math.max(pegs.you.a, pegs.you.b);
  const red = Math.max(pegs.opp.a, pegs.opp.b);
  return <svg viewBox="0 0 660 180" className="fs-board-face" role="img"
    aria-label={`Cribbage board to ${target}. Brass peg ${brass}, circuit ${circuitNumber(brass, target)}. Red peg ${red}, circuit ${circuitNumber(red, target)}.`}>
    <defs>
      <clipPath id={`${id}-face`}><rect x="6" y="16" width="648" height="153" rx={radius} /></clipPath>
      <linearGradient id={`${id}-edge`} x2="0" y2="1"><stop stopColor="var(--board-trim)" /><stop offset=".52" stopColor="var(--board-edge)" /><stop offset="1" stopColor="#34271e" /></linearGradient>
      <linearGradient id={`${id}-varnish`} x2=".15" y2="1"><stop stopColor="#fff1c5" stopOpacity=".18" /><stop offset=".43" stopColor="#fff3d0" stopOpacity=".01" /><stop offset="1" stopColor="#28160f" stopOpacity=".23" /></linearGradient>
      <linearGradient id={`${id}-panel`} x2="0" y2="1"><stop stopColor="var(--board-shine)" /><stop offset=".2" stopColor="var(--board-track)" /><stop offset=".76" stopColor="var(--board-track)" /><stop offset="1" stopColor="var(--board-shine)" /></linearGradient>
      <g id={`${id}-hole`}><ellipse cy=".68" rx="3.65" ry="3.4" fill="#fff0c5" /><ellipse rx="3.55" ry="3.19" fill="#61462e" /><ellipse cy="-.55" rx="2.96" ry="2.55" fill="#201b17" /></g>
    </defs>
    <rect x="6" y="20" width="648" height="157" rx={radius} fill={`url(#${id}-edge)`} stroke="var(--board-edge)" strokeWidth="1.3" />
    <g clipPath={`url(#${id}-face)`}>
      <image x="6" y="16" width="648" height="153" href={finish === "room" ? wood : finishWoods[finish]} preserveAspectRatio="none" />
      <rect x="6" y="16" width="648" height="153" fill="var(--board-wash)" />
      <rect x="6" y="16" width="648" height="153" fill={`url(#${id}-varnish)`} />
    </g>
    <rect x="6" y="16" width="648" height="153" rx={radius} fill="none" stroke="var(--board-trim)" />
    <Inlay room={room} />
    <BoardInlay finish={finish} x={214} y={98} scale={0.9} /><BoardInlay finish={finish} x={446} y={98} scale={0.9} />
    <DrilledLanes id={id} />
    <path d="M596 53h12a9 9 0 0 1 0 18h-10m4-3.3-4 3.3 4 3.3M596 143h12a9 9 0 0 0 0-18h-10m4-3.3-4 3.3 4 3.3"
      fill="none" stroke="var(--board-ink)" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="33" cy="98" r="6.7" fill="var(--board-track)" stroke="var(--board-trim)" strokeWidth="1.3" />
    <use href={`#${id}-hole`} x="33" y="98" data-finish={target} />
    <CircuitMarker target={target} brass={brass} red={red} />
  </svg>;
}
