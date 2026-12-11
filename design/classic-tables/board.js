(() => {
  const seats = ["you", "rosa"];
  const rows = { you: [53, 71], rosa: [143, 125] };
  const finish = { x: 33, y: 98 };
  const defaultPegs = { you: [39, 42], rosa: [36, 38] };
  const walnut = "../../src/assets/fireside/walnut.webp";

  // A block carries five stations in each of a player's two rows.
  const stationX = (i) => 78 + 89 * Math.floor(i / 5) + 14.8 * (i % 5);
  function station(seat, score) {
    if (score >= 121) return finish;
    if (score <= 0) return { x: score === 0 ? 49 : 31, y: rows[seat][0] };
    const index = (score - 1) % 60;
    const returning = index >= 30;
    return { x: stationX(returning ? 59 - index : index), y: rows[seat][returning ? 1 : 0] };
  }

  function drawBoard(theme, players = defaultPegs, instance = "board") {
    const rail = theme === "railcar";
    const id = `table121-${rail ? "rail" : "library"}-${String(instance).replace(/[^a-z0-9_-]/gi, "")}`;
    const paint = (type) => `url(#${id}-${type})`;
    const radius = rail ? 8 : 24;
    const defs = `<defs>
      <clipPath id="${id}-face"><rect x="6" y="16" width="648" height="153" rx="${radius}"/></clipPath>
      <linearGradient id="${id}-edge" x2="0" y2="1" gradientUnits="objectBoundingBox">
        <stop stop-color="#b78756"/><stop offset=".25" stop-color="#644025"/><stop offset=".7" stop-color="#2f1a12"/><stop offset="1" stop-color="#170d09"/>
      </linearGradient>
      <linearGradient id="${id}-varnish" x1="0" y1="0" x2=".7" y2="1">
        <stop stop-color="${rail ? "#110d09" : "#9d5226"}" stop-opacity="${rail ? ".45" : ".46"}"/>
        <stop offset=".46" stop-color="${rail ? "#291c13" : "#a85a2d"}" stop-opacity=".24"/>
        <stop offset="1" stop-color="${rail ? "#060705" : "#3c1b0f"}" stop-opacity=".52"/>
      </linearGradient>
      <linearGradient id="${id}-metal" x1="0" y1="0" x2=".14" y2="1">
        <stop stop-color="#fff0ce"/><stop offset=".12" stop-color="#eddbad"/><stop offset=".4" stop-color="#d6be8d"/>
        <stop offset=".59" stop-color="#e6d0a2"/><stop offset="1" stop-color="#bca074"/>
      </linearGradient>
      <pattern id="${id}-maple" width="240" height="83" patternUnits="userSpaceOnUse">
        <rect width="240" height="83" fill="#f1d9a2"/>
        <image href="${walnut}" width="240" height="83" preserveAspectRatio="xMidYMid slice" opacity=".19"/>
      </pattern>
      <linearGradient id="${id}-gold" x2="1" y2="0">
        <stop stop-color="#6b451c"/><stop offset=".23" stop-color="#b6883c"/><stop offset=".47" stop-color="#ffedbc"/>
        <stop offset=".65" stop-color="#d5b16a"/><stop offset="1" stop-color="#75501f"/>
      </linearGradient>
      <linearGradient id="${id}-red" x2="1" y2="0">
        <stop stop-color="#481713"/><stop offset=".24" stop-color="#9b3126"/><stop offset=".48" stop-color="#f28a67"/>
        <stop offset=".73" stop-color="#a83e2f"/><stop offset="1" stop-color="#5e211d"/>
      </linearGradient>
      <g id="${id}-hole"><ellipse cy=".65" rx="3.48" ry="3.22" fill="#f9e9c1"/>
        <ellipse rx="3.42" ry="3.03" fill="#503921"/><ellipse cy="-.37" rx="2.95" ry="2.45" fill="#221b12"/></g>
    </defs>`;

    const hole = (point, attributes) =>
      `<use href="#${id}-hole" x="${point.x}" y="${point.y}" ${attributes}/>`;
    const blocks = [];
    const scoringHoles = [];
    for (const seat of seats) {
      const top = Math.min(...rows[seat]) - 9;
      for (let group = 0; group < 6; group++) {
        const x = stationX(group * 5) - 11;
        blocks.push(`<g data-counting-block="${seat}-${group + 1}">
          <rect x="${x - .65}" y="${top - .5}" width="82.3" height="37" rx="${rail ? 2.5 : 1.5}" fill="#27190e"/>
          <rect x="${x}" y="${top}" width="81" height="35" rx="${rail ? 2.1 : 1}"
            fill="${paint(rail ? "metal" : "maple")}" stroke="${rail ? "#eedbad" : "#eacd96"}" stroke-width=".8"/>
          <path d="M${x + 3} ${top + 1.7}h75" stroke="#fff6db" stroke-width=".7" opacity=".75"/>
        </g>`);
      }
      for (let score = 1; score <= 60; score++) {
        scoringHoles.push(hole(station(seat, score), `data-seat="${seat}" data-station="${score}"`));
      }
    }

    function peg(seat, score) {
      const p = station(seat, score);
      const gold = seat === "you";
      const metal = paint(gold ? "gold" : "red");
      return `<g transform="translate(${p.x} ${p.y})" data-peg="${seat}" data-score="${score}">
        <path d="M0 .5q3 2 11 -1l4 -2q.9 -.8 -1.2 -1.2Q7 -4 0 -2Z" fill="#25160c" opacity=".3"/>
        <g transform="rotate(-7)">
          <path d="M-1.2 .6L-2.65 -12.7 -3.2 -16h6.4l-.7 3.3L1.3 .6Z"
            fill="${metal}" stroke="${gold ? "#76552c" : "#602a1f"}" stroke-width=".65"/>
          <path d="M-2.5 -15.7h5M-2.2 -13.6h4.4" stroke="${gold ? "#634727" : "#63241c"}" stroke-width=".7"/>
          ${gold ? `<path d="M-5.6 -19.6v3.1q5.6 3.8 11.2 0v-3.1Z" fill="${metal}" stroke="#463016" stroke-width="1.4"/>
            <ellipse cy="-19.6" rx="5.6" ry="2.7" fill="#edc77d" stroke="#463016" stroke-width="1.5"/>
            <path d="M-3.5 -20q1.6 -1.2 4.2 -.9" fill="none" stroke="#fff0c2" stroke-width=".9" stroke-linecap="round"/>`
          : `<path d="M-4.6 -17.6q-.6 -6.7 4.4 -6.9 5 -.2 5.1 6.4Q.4 -13.8 -4.6 -17.6Z" fill="${metal}" stroke="#65281e" stroke-width=".7"/>
            <path d="M-2.9 -21.3q.6 -1.3 2.1 -1.4" fill="none" stroke="#f6a38a" stroke-width="1.05" stroke-linecap="round"/>`}
        </g>
      </g>`;
    }

    const parks = seats.map((seat) => {
      const y = rows[seat][0];
      return `<g><rect x="23" y="${y - 6.6}" width="34" height="13.2" rx="6.4" fill="#261a12" stroke="#a78452" stroke-width=".9"/>
        ${hole(station(seat, -1), 'data-parking="rear"')}${hole(station(seat, 0), 'data-parking="front"')}</g>`;
    }).join("");
    const pegs = seats.flatMap((seat) => players[seat].map((score) => ({ seat, score })))
      .sort((a, b) => station(a.seat, a.score).y - station(b.seat, b.score).y)
      .map(({ seat, score }) => peg(seat, score)).join("");
    const circuits = seats.map((seat) => Math.max(...players[seat]) > 60 ? "II" : "I");
    const inscription = circuits[0] === circuits[1] ? `CIRCUIT  ${circuits[0]}  OF  II`
      : `YOU  ·  ${circuits[0]}     /     ROSA  ·  ${circuits[1]}`;
    const screw = (x, y) => `<g transform="translate(${x} ${y})">
      <circle r="3" fill="${paint("metal")}" stroke="#533e22" stroke-width=".75"/>
      <path d="M-1.8 1.1l3.6 -2.2" stroke="#5d4b31" stroke-width=".9"/></g>`;
    const trim = rail
      ? `<g fill="none" stroke="#d5b47b"><rect x="12.5" y="22.5" width="635" height="140" rx="5" stroke-width="1.4"/>
          <path d="M17 33v-6h21m584 0h21v6M17 152v6h21m584 0h21v-6" stroke-width="1.3"/></g>
          ${screw(27, 30)}${screw(633, 30)}${screw(27, 155)}${screw(633, 155)}`
      : `<rect x="13.5" y="23" width="633" height="139" rx="18" fill="none" stroke="#ce9d66" stroke-opacity=".72" stroke-width="1"/>
         <rect x="16.5" y="26" width="627" height="133" rx="16" fill="none" stroke="#3e2115" stroke-width=".9"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 660 196" class="scoring-board"
        role="img" aria-label="Cribbage board. You at ${Math.max(...players.you)}, Rosa at ${Math.max(...players.rosa)}. Two circuits of 60 and a finish at 121.">
      ${defs}
      <rect x="6" y="22" width="648" height="158" rx="${radius + 1}" fill="#160f0b" opacity=".32"/>
      <rect x="6" y="19" width="648" height="158" rx="${radius}" fill="${paint("edge")}" stroke="#281a11" stroke-width="1.4"/>
      <g clip-path="${paint("face")}">
        <rect x="6" y="16" width="648" height="153" fill="${rail ? "#583723" : "#754322"}"/>
        <image href="${walnut}" x="6" y="16" width="648" height="153" preserveAspectRatio="xMidYMid slice"/>
        <rect x="6" y="16" width="648" height="153" fill="${paint("varnish")}"/>
      </g>
      <rect x="6" y="16" width="648" height="153" rx="${radius}" fill="none" stroke="#cfa474" stroke-width="1"/>
      ${trim}${blocks.join("")}${parks}${scoringHoles.join("")}
      <g fill="none" stroke="#e3c896" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
        <path d="M596 53h12a9 9 0 0 1 0 18h-10m4 -3.3 -4 3.3 4 3.3"/>
        <path d="M596 143h12a9 9 0 0 0 0 -18h-10m4 -3.3 -4 3.3 4 3.3"/>
      </g>
      <circle cx="33" cy="98" r="6.8" fill="#523421" stroke="#d2b177" stroke-width="1.3"/>
      ${hole(finish, 'data-finish="121"')}
      <g font-family="Georgia, serif" fill="#f3ddb3" font-variant-numeric="lining-nums">
        <text x="46" y="102.3" font-size="13" font-weight="bold">121</text>
        <text x="330" y="102.3" font-size="13.2" text-anchor="middle" letter-spacing="2.1">${inscription}</text>
        <text x="614" y="102.3" font-size="10.5" text-anchor="middle" letter-spacing=".4">30 / 90</text>
      </g>
      ${pegs}
    </svg>`;
  }
  window.drawBoard = drawBoard;
})();
