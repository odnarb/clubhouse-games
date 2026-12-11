import { useState, type ReactNode } from "react";
import {
  MEMBERSHIP_PLAN_ORDER,
  MEMBERSHIP_PLANS,
  MONTHLY_COACH_ALLOWANCE,
  type MembershipPlanTier,
} from "../../shared/membership-plans";
import { ClubDialog } from "./ui";

type MarkKind =
  | "key"
  | "ticket"
  | "tools"
  | "palette"
  | "history"
  | "chair"
  | "skill"
  | "back"
  | "coach";
function Mark({ kind, className = "" }: { kind: MarkKind; className?: string }) {
  const paths: Record<MarkKind, ReactNode> = {
    key: (
      <>
        <circle cx="8" cy="10" r="4" />
        <path d="M12 10h9m-3 0v4m-3-4v3" />
      </>
    ),
    ticket: (
      <>
        <path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4V6Z" />
        <path d="M15 6v2m0 3v2m0 3v2" />
      </>
    ),
    tools: (
      <>
        <path d="M4 6h16M4 12h16M4 18h16" />
        <circle cx="8" cy="6" r="2" />
        <circle cx="16" cy="12" r="2" />
        <circle cx="10" cy="18" r="2" />
      </>
    ),
    palette: (
      <>
        <path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-4 2 2 0 0 1 1-4h3c4 0 3-10-6-10Z" />
        <circle cx="7" cy="9" r=".6" />
        <circle cx="11" cy="6" r=".6" />
        <circle cx="16" cy="8" r=".6" />
      </>
    ),
    history: <path d="M4 20V8m5 12V4m5 16v-9m5 9V6M3 21h18" />,
    chair: <path d="M6 11V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6M5 12h14v4H5zm1 4-1 5m13-5 1 5" />,
    skill: (
      <>
        <path d="M4 17a9 9 0 1 1 16 0M12 12l4-4" />
        <circle cx="12" cy="12" r="1.5" />
      </>
    ),
    back: <path d="m14 5-7 7 7 7" />,
    coach: (
      <>
        <path d="M4 4h16v12H9l-5 4V4Z" />
        <path d="M8 8h8M8 12h5" />
      </>
    ),
  };
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[kind]}
    </svg>
  );
}

type Feature = { icon: MarkKind; title: string; detail: string };
const features: Record<MembershipPlanTier, readonly Feature[]> = {
  free: [
    {
      icon: "chair",
      title: "Everyday cribbage",
      detail: "Offline practice, private tables and free tournaments",
    },
    {
      icon: "history",
      title: "Your playing record",
      detail: "Profile, recent results and tournament achievements",
    },
    {
      icon: "skill",
      title: "Guided hints",
      detail: "A brass glow shows where to play next",
    },
  ],
  club: [
    {
      icon: "ticket",
      title: "4 member-event entries",
      detail: "Proposed monthly allowance for noncash events",
    },
    { icon: "tools", title: "Tournament scheduling", detail: "Set or change a start time while registration is open" },
    { icon: "palette", title: "More table styles", detail: "Spruce and plum felts with matching club card backs" },
    {
      icon: "history",
      title: "Deeper match history",
      detail: "Browse your personal results beyond the latest 50 games",
    },
  ],
  plus: [
    {
      icon: "coach",
      title: `${MONTHLY_COACH_ALLOWANCE.plus} AI coach tips a month`,
      detail: "Get help with discards and pegging in casual games",
    },
    {
      icon: "ticket",
      title: "8 member-event entries",
      detail: "Proposed monthly allowance for noncash events",
    },
    {
      icon: "key",
      title: "All Club benefits",
      detail: "Organizer tools, extra table styles and deeper history",
    },
  ],
  pro: [
    {
      icon: "palette",
      title: "Three signature card rooms",
      detail: "Midnight Marquetry, Prairie Card Room, and Celadon & Honey, each with its own board and deck",
    },
    {
      icon: "coach",
      title: `${MONTHLY_COACH_ALLOWANCE.pro} AI coach tips a month`,
      detail: "Five times the Plus allowance for casual games",
    },
    {
      icon: "history",
      title: "A coaching notebook",
      detail: "Revisit saved advice, bookmark decisions and keep private notes",
    },
    {
      icon: "tools",
      title: "Casual game review",
      detail: "Compare recorded choices with advice after a casual game",
    },
    {
      icon: "key",
      title: "All Club and Plus features",
      detail: "Member-event allowance and price to be confirmed",
    },
  ],
};
const summaries: Record<MembershipPlanTier, string> = {
  free: "Core play & free events",
  club: "4 proposed member entries",
  plus: `${MONTHLY_COACH_ALLOWANCE.plus} coach tips a month`,
  pro: `${MONTHLY_COACH_ALLOWANCE.pro} coach tips a month`,
};
const descriptions: Record<MembershipPlanTier, string> = {
  free: "Play casual games and enter free tournaments.",
  club: "Host scheduled tournaments and choose more table designs.",
  plus: "Get discard and pegging advice in casual games.",
  pro: "Study saved hands and play in three signature rooms.",
};
function priceLabel(tier: MembershipPlanTier) {
  const price = MEMBERSHIP_PLANS[tier].monthlyPriceUsd;
  return price === null ? "Price pending" : price === 0 ? "$0" : `$${price.toFixed(2)}`;
}

export function MembershipScreen({
  onClose,
  currentTier = "free",
}: {
  onClose: () => void;
  currentTier?: MembershipPlanTier;
}) {
  const [selected, setSelected] = useState<MembershipPlanTier>(
    currentTier === "free" ? "plus" : currentTier,
  );
  const [review, setReview] = useState(false);
  const plan = MEMBERSHIP_PLANS[selected];
  const hasCoach = MONTHLY_COACH_ALLOWANCE[selected] > 0;
  const isCurrent = selected === currentTier;
  return (
    <section className="re-page re-membership" aria-labelledby="membership-title">
      <header className="membership-top">
        <button className="membership-back" onClick={onClose}>
          <Mark kind="back" />
          Back
        </button>
      </header>
      <div className="membership-scroll">
        <div className="membership-intro">
          <h1 className="re-title" id="membership-title">
            Membership
          </h1>
          <p className="membership-availability">
            Paid plans are coming soon. Everyday play is free.
          </p>
        </div>
        <div className="membership-plan-area">
          <div className="membership-choices" role="group" aria-label="Compare membership plans">
            {MEMBERSHIP_PLAN_ORDER.map((tier) => (
              <button
                key={tier}
                className={`membership-choice ${tier === "pro" ? "is-pro" : ""}`}
                aria-pressed={selected === tier}
                aria-controls="membership-plan-detail"
                onClick={() => setSelected(tier)}
              >
                <span className="membership-choice-heading">
                  <span className="membership-radio" />
                  <strong>{MEMBERSHIP_PLANS[tier].name}</strong>
                </span>
                <span className="membership-choice-price">
                  {priceLabel(tier)}
                  {MEMBERSHIP_PLANS[tier].monthlyPriceUsd !== null && (
                    <small>{tier === "free" ? "per month" : "USD / month · proposed"}</small>
                  )}
                </span>
                <span className="membership-choice-summary">{summaries[tier]}</span>
                {tier === currentTier && (
                  <span className="membership-current-tag">Current plan</span>
                )}
              </button>
            ))}
          </div>
          <section
            className={`membership-detail membership-detail-${selected}`}
            id="membership-plan-detail"
            aria-labelledby="membership-detail-title"
          >
            <div className="membership-detail-heading">
              <span className="membership-medallion">
                <Mark kind={hasCoach ? "coach" : selected === "free" ? "chair" : "key"} />
              </span>
              <div>
                <h2 id="membership-detail-title">{plan.name}</h2>
                <p>{descriptions[selected]}</p>
              </div>
              <span className="re-badge">{selected === "free" ? "Available" : "Proposed"}</span>
            </div>
            <ul className="membership-benefits">
              {features[selected].map((feature) => (
                <li key={feature.title}>
                  <span className="membership-feature-icon">
                    <Mark kind={feature.icon} />
                  </span>
                  <div>
                    <strong>{feature.title}</strong>
                    <span>{feature.detail}</span>
                  </div>
                </li>
              ))}
            </ul>
            {hasCoach && (
              <div className="membership-coach-note">
                <strong>How coaching works</strong>
                <p>
                  The coach can see your hand and the cards on the table. Each time you ask for advice
                  uses one of your monthly tips. Your allowance resets on the first of the month (UTC).
                </p>
              </div>
            )}
          </section>
        </div>
        <div className="membership-principles">
          <div>
            <h2>
              <Mark kind="chair" />
              Always free
            </h2>
            <p>Core play, private tables and free events.</p>
          </div>
          <div>
            <h2>
              <Mark kind="skill" />
              Fair tournament play
            </h2>
            <p>
              Coaching is off during rated games and tournaments. Your rating comes from your results.
            </p>
          </div>
        </div>
      </div>
      <footer className="membership-footer">
        <button
          className="re-button"
          onClick={() => (isCurrent || selected === "free" ? onClose() : setReview(true))}
        >
          <Mark kind={hasCoach ? "coach" : "key"} />
          {isCurrent || selected === "free" ? "Done" : `Preview ${plan.name}`}
        </button>
      </footer>
      {review && (
        <ClubDialog
          className="membership-review-dialog"
          title={`${plan.name} membership preview`}
          onClose={() => setReview(false)}
          footer={
            <button className="re-button" onClick={() => setReview(false)}>
              Back to memberships
            </button>
          }
        >
          <div className="membership-review">
            <div className="membership-review-heading">
              <span className="membership-medallion">
                <Mark kind={hasCoach ? "coach" : "key"} />
              </span>
              <div>
                <h3>{plan.name}</h3>
                <p>
                  {plan.monthlyPriceUsd === null
                    ? "Price to be confirmed"
                    : `${priceLabel(selected)} USD / month · proposed`}
                </p>
              </div>
            </div>
            <p>{descriptions[selected]}</p>
            <ul>
              {features[selected].map((feature) => (
                <li key={feature.title}>{feature.title}</li>
              ))}
            </ul>
            {hasCoach && (
              <p>
                The coach suggests discards and pegging plays in casual games.
              </p>
            )}
            <p>
              Prices and allowances may change before memberships open.
            </p>
          </div>
        </ClubDialog>
      )}
    </section>
  );
}
