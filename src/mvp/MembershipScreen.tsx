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
      title: "Guided interaction hints",
      detail: "Optional brass highlights help you find the next control",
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
      title: `${MONTHLY_COACH_ALLOWANCE.plus} AI assistant analyses / month`,
      detail: "Discard and pegging guidance in non-tournament games",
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
      icon: "coach",
      title: `${MONTHLY_COACH_ALLOWANCE.pro} AI assistant analyses / month`,
      detail: "Five times the Plus allowance for non-tournament games",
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
  plus: `${MONTHLY_COACH_ALLOWANCE.plus} coach analyses / month`,
  pro: `${MONTHLY_COACH_ALLOWANCE.pro} coach analyses / month`,
};
const descriptions: Record<MembershipPlanTier, string> = {
  free: "A seat at the table, always.",
  club: "More ways to gather.",
  plus: "A little guidance for your next hand.",
  pro: "More room to study your game.",
};
function priceLabel(tier: MembershipPlanTier) {
  const price = MEMBERSHIP_PLANS[tier].monthlyPriceUsd;
  return price === null ? "Price to come" : price === 0 ? "$0" : `$${price.toFixed(2)}`;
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
          Your seat
        </button>
        <span className="re-badge">Plans in preview</span>
      </header>
      <div className="membership-scroll">
        <div className="membership-intro">
          <h1 className="re-title" id="membership-title">
            Membership
          </h1>
          <p className="re-subtitle">A place to play. A way to grow.</p>
          <p className="membership-availability">
            Paid memberships aren’t open yet. Compare proposed plans; your current membership stays
            unchanged.
          </p>
          <p className="membership-current">
            Your plan <strong>{MEMBERSHIP_PLANS[currentTier].name}</strong>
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
                  <small>
                    {tier === "free"
                      ? "always"
                      : tier === "pro"
                        ? "proposed plan"
                        : "proposed USD / month"}
                  </small>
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
                <strong>Your hand. Your decision.</strong>
                <p>
                  The AI assistant uses the cribbage engine to explain legal options from your own
                  hand and public cards. It never plays a card for you. Each new analysis uses one
                  monthly allowance; usage resets monthly in UTC.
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
              No AI assistance in any tournament, on any plan. Membership never changes skill
              rating.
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
          {isCurrent
            ? `Keep my ${plan.name} membership`
            : selected === "free"
              ? "Continue with my current plan"
              : `Preview ${plan.name}`}
        </button>
        <p>No payment or plan change is made here.</p>
        <button className="membership-continue-free" onClick={onClose}>
          Back to your seat
        </button>
      </footer>
      {review && (
        <ClubDialog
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
                <strong>Non-tournament games only.</strong> The engine-based AI assistant offers
                tactical guidance, not a live chat or a guaranteed best move. Tournament coaching is
                disabled for every plan.
              </p>
            )}
            <p>
              Prices, allowances and billing terms will be confirmed before memberships open. This
              preview doesn’t create a subscription, change your plan or collect payment
              information.
            </p>
          </div>
        </ClubDialog>
      )}
    </section>
  );
}
