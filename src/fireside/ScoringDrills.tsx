import { useId, useState } from "react";
import { newDeck } from "../game/cards";
import { PlayingCard } from "./cards";

const deck = newDeck();
const lessons = [
  {
    title: "Discard to your crib",
    cards: ["5H", "5D", "7S", "9C", "12D", "13H"],
    question: "Which throw guarantees a pair in your crib?",
    answers: ["5♥ and 5♦", "9♣ and K♥", "7♠ and Q♦"],
    correct: 0,
    why: "Two fives already score a pair for two. A pair you throw to the other player scores for them instead.",
  },
  {
    title: "Peg to 31",
    cards: ["5D", "7S", "8C"],
    question: "The running count is 24. Which card makes 31?",
    answers: ["5♦", "7♠", "8♣"],
    correct: 1,
    why: "24 plus 7 is exactly 31. Score two and reset the count. The 8 would take the count past 31.",
  },
  {
    title: "Hand or crib flush",
    cards: ["2C", "4C", "8C", "12C"],
    starter: "9H",
    question: "The four clubs are in the crib. How many flush points do they earn?",
    answers: ["Four", "Five", "Zero"],
    correct: 2,
    why: "The crib needs all five cards to match suits. In an ordinary hand, the same four clubs would score four flush points.",
  },
  {
    title: "Claim missed points",
    cards: ["5S", "5H", "11C", "12D"],
    starter: "2S",
    question: "Muggins is on. Your opponent declares eight. How many points can you claim?",
    answers: ["Two", "Four", "Ten"],
    correct: 0,
    why: "Each five makes fifteen with either court card, for eight points. The pair of fives adds two. The hand is worth ten, leaving two to claim.",
  },
];
export function ScoringDrills() {
  const id = useId();
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<number | null>(null);
  const lesson = lessons[index];
  const card = (value: string) => deck.find((c) => c.id === value)!;
  return (
    <details className="fs-drills">
      <summary>Practice a scoring rule</summary>
      <div className="fs-study">
        <label htmlFor={id}>Choose a drill</label>
        <select
          className="fs-input"
          id={id}
          value={index}
          onChange={(e) => {
            setIndex(Number(e.target.value));
            setAnswer(null);
          }}
        >
          {lessons.map((row, i) => (
            <option key={row.title} value={i}>
              {row.title}
            </option>
          ))}
        </select>
        <div className="fs-drill-cards">
          <div className="fs-drill-hand">
            {lesson.cards.map((c) => (
              <PlayingCard key={c} card={card(c)} width="var(--drill-card)" />
            ))}
          </div>
          {lesson.starter && (
            <figure>
              <PlayingCard card={card(lesson.starter)} width="var(--drill-card)" />
              <figcaption>Starter</figcaption>
            </figure>
          )}
        </div>
        <p>{lesson.question}</p>
        <div role="group" className="fs-drill-answers" aria-label="Choose an answer">
          {lesson.answers.map((label, i) => (
            <button
              type="button"
              key={label}
              disabled={answer !== null}
              aria-pressed={answer === i}
              onClick={() => setAnswer(i)}
            >
              {label}
            </button>
          ))}
        </div>
        {answer !== null && (
          <>
            <p role="status">
              <strong>
                {answer === lesson.correct
                  ? "Correct."
                  : "The answer is " + lesson.answers[lesson.correct] + "."}
              </strong>{" "}
              {lesson.why}
            </p>
            <button type="button" className="fs-study-text" onClick={() => setAnswer(null)}>
              Try again
            </button>
          </>
        )}
      </div>
    </details>
  );
}
