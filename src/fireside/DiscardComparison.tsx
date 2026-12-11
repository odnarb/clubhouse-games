import { useState } from "react";
import { cardName } from "../game/cards";
import type { DiscardChoice, DiscardReview } from "../game/discard-review";
import { CardChip } from "./cards";

const points = (n: number) => n.toFixed(1);
function Choice({
  title,
  option,
  ownCrib,
}: {
  title: string;
  option: DiscardChoice;
  ownCrib: boolean;
}) {
  return (
    <div className="fs-study-choice">
      <span>{title}</span>
      <div className="fs-study-pair" aria-label={option.cards.map(cardName).join(" and ")}>
        {option.cards.map((card) => (
          <CardChip key={card.id} card={card} />
        ))}
      </div>
      <small>
        Hand {points(option.hand)} · {ownCrib ? "Your crib" : "Their crib"} {points(option.crib)}
      </small>
    </div>
  );
}

export function DiscardComparison({ review }: { review: DiscardReview }) {
  const { chosen, alternative, ownCrib, favoredChoice } = review;
  const gap = Math.abs(chosen.net - alternative.net);
  const stronger = favoredChoice ? chosen : alternative;
  const weaker = favoredChoice ? alternative : chosen;
  const handGain = stronger.hand - weaker.hand;
  const cribGain = (stronger.crib - weaker.crib) * (ownCrib ? 1 : -1);
  const reason =
    handGain >= cribGain
      ? "the four kept cards score more on average"
      : ownCrib
        ? "the discard adds more to your crib on average"
        : "the discard gives their crib fewer points on average";
  const [details, setDetails] = useState(false);
  return (
    <section className="fs-study-comparison" aria-label="Discard comparison">
      <h3>
        {gap < 0.15
          ? "Two close choices"
          : favoredChoice
            ? "Your throw leads the comparison"
            : "Another throw to consider"}
      </h3>
      <div className="fs-study-choices">
        <Choice title="Your throw" option={chosen} ownCrib={ownCrib} />
        <Choice
          title={favoredChoice ? "Next choice" : "Model choice"}
          option={alternative}
          ownCrib={ownCrib}
        />
      </div>
      <p>
        {gap < 0.15
          ? "These throws are within 0.15 points on average. Board position can tip a close decision."
          : (favoredChoice ? "Your throw" : "The alternative") +
            " leads by " +
            points(gap) +
            " because " +
            reason +
            "."}
      </p>
      <button
        className="fs-study-text"
        type="button"
        aria-expanded={details}
        onClick={() => setDetails(!details)}
      >
        How the comparison works
      </button>
      {details && (
        <p className="fs-study-method">
          All 46 possible starters count equally. The opposing two crib cards are a random pair from
          the unseen cards.{" "}
          {ownCrib
            ? "Your average crib score adds to the hand average."
            : "Their average crib score is subtracted from the hand average."}{" "}
          Pegging, opponent strategy and board position can change the choice.
        </p>
      )}
    </section>
  );
}
