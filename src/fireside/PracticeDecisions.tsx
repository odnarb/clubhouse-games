import { cardName } from "../game/cards";
import type { PracticeHand } from "../online/practice-review";

export function PracticeDecisions({ hands }: { hands: PracticeHand[] }) {
  return (
    <details className="hand-scorecard practice-decisions">
      <summary>Your cards and choices</summary>
      {hands.map((hand) => (
        <details key={hand.number}>
          <summary>
            Hand {hand.number} · {hand.ownCrib ? "Your crib" : "Rival’s crib"}
          </summary>
          <dl>
            <dt>Kept</dt>
            <dd>{hand.kept.map(cardName).join(", ")}</dd>
            <dt>Discarded</dt>
            <dd>{hand.discarded.map(cardName).join(", ")}</dd>
            {hand.starter && (
              <>
                <dt>Starter</dt>
                <dd>{cardName(hand.starter)}</dd>
              </>
            )}
          </dl>
          {hand.turns.length > 0 && (
            <ol aria-label="Your pegging choices">
              {hand.turns.map((turn, i) => (
                <li key={i}>
                  At {turn.count} · {turn.card ? cardName(turn.card) : "Go"}
                </li>
              ))}
            </ol>
          )}
        </details>
      ))}
    </details>
  );
}
