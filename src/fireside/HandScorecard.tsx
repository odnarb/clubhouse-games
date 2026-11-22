import type { HandLedger } from "../game/scorecard";

export function HandScorecard({ rows }: { rows: HandLedger[] }) {
  if (!rows.length) return null;
  return (
    <details className="hand-scorecard">
      <summary>Hand-by-hand scorecard</summary>
      <table>
        <caption>
          Points pegged in each hand
          {rows[0].number > 1 ? `, recorded from hand ${rows[0].number}` : ""}
        </caption>
        <thead>
          <tr>
            {["Deal", "Player", "Play", "Hand", "Crib", "Heels"].map((label) => (
              <th key={label} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        {rows.map((row) => (
          <tbody key={row.number}>
            {(["you", "opp"] as const).map((seat) => (
              <tr key={seat}>
                {seat === "you" && (
                  <th scope="rowgroup" rowSpan={2}>
                    {row.number}
                  </th>
                )}
                <th scope="row">
                  {seat === "you" ? "You" : "Rival"}
                  {row.dealer === seat && <small>Dealer</small>}
                </th>
                <td>{row[seat].pegging}</td>
                <td>{row[seat].hand}</td>
                <td>{row[seat].crib}</td>
                <td>{row[seat].heels}</td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </details>
  );
}
