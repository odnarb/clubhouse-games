import { memo, useId, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import walnut from "../assets/fireside/walnut.webp";
import type { PegPair, Player } from "../game/engine";
import "./realistic-board.css";

// Board geometry in SVG units: a stadium-shaped track, two lanes of 120 holes in groups of five.
const W = 1000;
const H = 340;
const CY = 170;
const LEFT = 200;
const RIGHT = 800;
const LANES: Record<Player, number> = { opp: 118, you: 90 };
const STEP = 600 / 44.6;
const ARC = Math.PI / 25;

const along = (i: number) => (i + Math.floor(i / 5) * 0.8) * STEP;
const around = (i: number) => (1.8 + i + Math.floor(i / 5) * 0.8) * ARC;

/** Position of a hole. 0 and -1 are the start holes; 121 is the game hole. */
export function holePoint(player: Player, hole: number) {
  const r = LANES[player];
  if (hole >= 121) return { x: 128, y: CY };
  if (hole <= 0) return { x: hole === 0 ? 172 : 152, y: player === "opp" ? CY - 24 : CY + 24 };
  const n = hole - 1;
  if (n < 40) return { x: LEFT + along(n), y: CY + r };
  if (n < 60) {
    const a = Math.PI / 2 - around(n - 40);
    return { x: RIGHT + r * Math.cos(a), y: CY + r * Math.sin(a) };
  }
  if (n < 100) return { x: RIGHT - along(n - 60), y: CY - r };
  const a = -Math.PI / 2 - around(n - 100);
  return { x: LEFT + r * Math.cos(a), y: CY + r * Math.sin(a) };
}

const stadium = (r: number) =>
  `M${LEFT} ${CY - r}H${RIGHT}A${r} ${r} 0 0 1 ${RIGHT} ${CY + r}H${LEFT}A${r} ${r} 0 0 1 ${LEFT} ${CY - r}Z`;

/** Point between two adjacent holes, pushed outward from the track. */
function between(hole: number, offset: number) {
  const a = holePoint("opp", hole);
  const b = holePoint("opp", hole + 1);
  const x = (a.x + b.x) / 2;
  const y = (a.y + b.y) / 2;
  const cx = Math.min(RIGHT, Math.max(LEFT, x));
  const length = Math.hypot(x - cx, y - CY) || 1;
  return { x: x + ((x - cx) / length) * offset, y: y + ((y - CY) / length) * offset };
}

function Engraved({
  x,
  y,
  size,
  spacing = 3,
  children,
}: {
  x: number;
  y: number;
  size: number;
  spacing?: number;
  children: ReactNode;
}) {
  return (
    <g
      fontFamily="Cinzel, Georgia, serif"
      fontWeight={600}
      fontSize={size}
      letterSpacing={spacing}
      textAnchor="middle"
    >
      <text x={x} y={y + 1.1} fill="#f5d4a2" fillOpacity={0.42}>
        {children}
      </text>
      <text x={x} y={y} fill="#241207" fillOpacity={0.88}>
        {children}
      </text>
    </g>
  );
}

const BoardFace = memo(function BoardFace({ target }: { target: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const holes = useMemo(
    () =>
      (["opp", "you"] as Player[]).flatMap((player) =>
        Array.from({ length: 120 }, (_, i) => ({
          key: `${player}${i}`,
          ...holePoint(player, i + 1),
        })),
      ),
    [],
  );
  const wood = `url(#${id}w)`;
  const short = target < 121;
  // Skunk line: the loser is skunked below 91 (or 31 in a short game).
  const skunkHole = short ? 30 : 90;
  const skunk = between(skunkHole, 0);
  const skunkTop = skunkHole > 60;
  const finish = short ? 61 : 121;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="fs-board-face" aria-hidden>
      <defs>
        <pattern id={`${id}w`} patternUnits="userSpaceOnUse" width={W} height={667}>
          <image href={walnut} width={W} height={667} preserveAspectRatio="none" />
        </pattern>
        <radialGradient id={`${id}h`} cx="0.58" cy="0.7" r="0.8">
          <stop offset="0" stopColor="#130a04" />
          <stop offset="0.7" stopColor="#0b0603" />
          <stop offset="1" stopColor="#291509" />
        </radialGradient>
        <linearGradient id={`${id}bevel`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d6a96d" />
          <stop offset="0.2" stopColor="#82502b" />
          <stop offset="0.72" stopColor="#4b2915" />
          <stop offset="1" stopColor="#211109" />
        </linearGradient>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor="#ffe0b5" stopOpacity="0.16" />
          <stop offset="0.48" stopColor="#fff0d5" stopOpacity="0.02" />
          <stop offset="1" stopColor="#160b04" stopOpacity="0.18" />
        </linearGradient>
        <g id={`${id}hole`}>
          {/* A drilled edge catches light below the recessed, dark bore. */}
          <circle cy="0.75" r="5.3" fill="#eacb97" fillOpacity="0.52" />
          <circle r="5.1" fill="#4c2b16" />
          <circle cy="-0.4" r="3.8" fill={`url(#${id}h)`} />
        </g>
      </defs>

      <rect x="2" y="2" width={W - 4} height={H - 4} rx={(H - 4) / 2} fill={`url(#${id}bevel)`} />
      <rect x="9" y="9" width={W - 18} height={H - 18} rx={(H - 18) / 2} fill={wood} />
      <rect
        x="13"
        y="13"
        width={W - 26}
        height={H - 26}
        rx={(H - 26) / 2}
        fill="none"
        stroke="#e5bc80"
        strokeOpacity="0.34"
        strokeWidth="1.3"
      />

      {/* A pale, waxed scoring band preserves the continuous photographed grain. */}
      <path d={`${stadium(133)} ${stadium(75)}`} fillRule="evenodd" fill="#efcf96" opacity="0.62" />
      <path d={stadium(134)} fill="none" stroke="#2b160b" strokeOpacity="0.85" strokeWidth="3" />
      <path d={stadium(132)} fill="none" stroke="#f0d5a2" strokeOpacity="0.65" strokeWidth="1.3" />
      <path d={stadium(75)} fill="none" stroke="#3b2112" strokeOpacity="0.82" strokeWidth="2.4" />
      <path d={stadium(73)} fill="none" stroke="#d9ad70" strokeOpacity="0.52" strokeWidth="1.2" />
      <path d={stadium(104)} fill="none" stroke="#57371e" strokeOpacity="0.45" strokeWidth="1" />

      {/* The maker's mark is engraved in solid wood, without a decorative slot. */}
      <Engraved x={500} y={174} size={28} spacing={8}>
        TABLE 121
      </Engraved>
      <path d="M346 190H654" stroke="#2b160b" strokeOpacity="0.42" strokeWidth="1" />
      <Engraved x={500} y={215} size={11} spacing={4}>
        CRIBBAGE
      </Engraved>

      {holes.map((hole) => (
        <use key={hole.key} href={`#${id}hole`} x={hole.x} y={hole.y} />
      ))}

      {/* Start holes, ringed in each player's peg colour */}
      {(["opp", "you"] as Player[]).map((player) => {
        const y = holePoint(player, 0).y;
        return (
          <g key={player}>
            <rect
              x="139"
              y={y - 9}
              width="46"
              height="18"
              rx="9"
              fill="none"
              stroke={player === "you" ? "#e2b357" : "#c0392b"}
              strokeOpacity="0.7"
              strokeWidth="1.6"
            />
            <use href={`#${id}hole`} x="152" y={y} />
            <use href={`#${id}hole`} x="172" y={y} />
          </g>
        );
      })}

      {/* Finish: the game hole for 121, or hole 61 in a short game */}
      {short ? (
        (["opp", "you"] as Player[]).map((player) => {
          const p = holePoint(player, finish);
          return (
            <circle
              key={player}
              cx={p.x}
              cy={p.y}
              r="8.5"
              fill="none"
              stroke="#e8be6a"
              strokeWidth="2"
            />
          );
        })
      ) : (
        <>
          <circle cx="128" cy={CY} r="10" fill="none" stroke="#e8be6a" strokeWidth="2.2" />
          <use href={`#${id}hole`} x="128" y={CY} />
        </>
      )}
      <Engraved
        x={short ? between(60, 26).x : 163}
        y={short ? between(60, 26).y + 4 : CY + 5}
        size={12}
        spacing={1}
      >
        {String(finish)}
      </Engraved>

      <line
        x1={skunk.x}
        x2={skunk.x}
        y1={skunkTop ? CY - 138 : CY + 76}
        y2={skunkTop ? CY - 76 : CY + 138}
        stroke="#170902"
        strokeOpacity="0.6"
        strokeWidth="2"
      />
      <Engraved x={skunk.x} y={skunkTop ? CY - 56 : CY + 66} size={12} spacing={4}>
        SKUNK
      </Engraved>
      {[30, 60, 90]
        .filter((hole) => hole !== skunkHole && hole < finish - 1)
        .map((hole) => {
          const p = between(hole, 25);
          return (
            <Engraved key={hole} x={p.x} y={p.y + 4} size={12} spacing={1}>
              {String(hole)}
            </Engraved>
          );
        })}

      <rect x="3" y="3" width={W - 6} height={H - 6} rx={(H - 6) / 2} fill={`url(#${id}l)`} />
      <rect
        x="5"
        y="5"
        width={W - 10}
        height={H - 10}
        rx={(H - 10) / 2}
        fill="none"
        stroke="#ffdcae"
        strokeOpacity="0.4"
        strokeWidth="1.5"
      />
    </svg>
  );
});

function Peg({ player, hole }: { player: Player; hole: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const previous = useRef(hole);
  const { x, y } = holePoint(player, hole);
  const left = `${(x / W) * 100}%`;
  const top = `${(y / H) * 100}%`;

  // Lift the peg, carry it to the new hole and set it down.
  useLayoutEffect(() => {
    const el = ref.current;
    const from = previous.current;
    previous.current = hole;
    if (
      !el ||
      from === hole ||
      typeof el.animate !== "function" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const start = holePoint(player, from);
    const duration = Math.min(950, 440 + Math.abs(hole - from) * 16);
    el.animate(
      [
        { left: `${(start.x / W) * 100}%`, top: `${(start.y / H) * 100}%` },
        { left, top },
      ],
      { duration, easing: "cubic-bezier(.45,0,.2,1)" },
    );
    el.querySelector<HTMLElement>(".fs-peg-body")?.animate(
      [{ translate: "0 0" }, { translate: "0 -15px", offset: 0.45 }, { translate: "0 0" }],
      { duration, easing: "ease-in-out" },
    );
  }, [hole, player, left, top]);

  return (
    <div ref={ref} className="fs-peg" style={{ left, top }}>
      <span className="fs-peg-shadow" />
      <span className="fs-peg-stand">
        <span className={`fs-peg-body ${player === "you" ? "is-brass" : "is-red"}`} />
      </span>
    </div>
  );
}

export function Board({ pegs, target }: { pegs: Record<Player, PegPair>; target: number }) {
  return (
    <div className="fs-board-perspective fs-board-crafted">
      <div className="fs-board-plane">
        <div className="fs-board-cast" />
        <div className="fs-board-edge" />
        <BoardFace target={target} />
        <div className="fs-board-sheen" />
        {(["opp", "you"] as Player[]).flatMap((player) =>
          (["a", "b"] as const).map((key) => (
            <Peg key={player + key} player={player} hole={pegs[player][key]} />
          )),
        )}
      </div>
    </div>
  );
}
