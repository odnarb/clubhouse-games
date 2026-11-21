import { useState, type ReactNode } from "react";
import { ClubDialog } from "./ui";
import "./membership.css";

function Mark({
  kind,
  className = "",
}: {
  kind: "key" | "ticket" | "tools" | "palette" | "history" | "chair" | "skill" | "back" | "clock";
  className?: string;
}) {
  const paths: Record<typeof kind, ReactNode> = {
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
    history: (
      <>
        <path d="M4 20V8m5 12V4m5 16v-9m5 9V6M3 21h18" />
      </>
    ),
    chair: (
      <>
        <path d="M6 11V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6M5 12h14v4H5zm1 4-1 5m13-5 1 5" />
      </>
    ),
    skill: (
      <>
        <path d="M4 17a9 9 0 1 1 16 0M12 12l4-4" />
        <circle cx="12" cy="12" r="1.5" />
      </>
    ),
    back: <path d="m14 5-7 7 7 7" />,
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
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

export function MembershipScreen({ onClose }: { onClose: () => void }) {
  const [selected, setSelected] = useState<"free" | "club">("club");
  const [review, setReview] = useState(false);
  return (
    <section className="re-page re-membership" aria-labelledby="membership-title">
      <header className="membership-top">
        <button className="membership-back" onClick={onClose}>
          <Mark kind="back" />
          Your seat
        </button>
        <span className="re-badge">Coming soon</span>
      </header>
      <div className="membership-scroll">
        <div className="membership-intro">
          <h1 className="re-title" id="membership-title">
            Membership
          </h1>
          <p className="re-subtitle">More ways to gather.</p>
          <p className="membership-availability">
            Club plans are being prepared. Prices and benefits below are proposed.
          </p>
        </div>
        <div className="membership-plans" role="group" aria-label="Membership plans">
          <button
            className="membership-free re-panel"
            aria-pressed={selected === "free"}
            onClick={() => setSelected("free")}
          >
            <span className="membership-radio" />
            <span className="membership-plan-copy">
              <span className="membership-plan-name">
                Free <span className="re-badge">Current plan</span>
              </span>
              <span>Everyday play &amp; free tournaments</span>
            </span>
            <strong>$0</strong>
          </button>
          <div className={`membership-club ${selected === "club" ? "is-selected" : ""}`}>
            <button
              className="membership-club-select"
              aria-pressed={selected === "club"}
              onClick={() => setSelected("club")}
            >
              <span className="membership-radio" />
              <span className="membership-medallion">
                <Mark kind="key" />
              </span>
              <span className="membership-club-name">
                Club<span>Planned membership</span>
              </span>
              <span className="membership-price">
                $7.99<small>USD / month</small>
              </span>
            </button>
            <ul className="membership-benefits">
              <li>
                <span className="membership-feature-icon">
                  <Mark kind="ticket" />
                </span>
                <div>
                  <strong>4 member-event entries</strong>
                  <span>Proposed monthly allowance · noncash events</span>
                </div>
                <span className="membership-tickets" aria-label="Four proposed entries">
                  {[0, 1, 2, 3].map((n) => (
                    <Mark kind="ticket" key={n} />
                  ))}
                </span>
              </li>
              <li>
                <span className="membership-feature-icon">
                  <Mark kind="tools" />
                </span>
                <div>
                  <strong>Advanced organizer tools</strong>
                  <span>Season &amp; scheduling tools</span>
                </div>
              </li>
              <li>
                <span className="membership-feature-icon">
                  <Mark kind="palette" />
                </span>
                <div>
                  <strong>Table themes</strong>
                  <span>Extra felts and card backs</span>
                </div>
                <span className="membership-swatches" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              </li>
              <li>
                <span className="membership-feature-icon">
                  <Mark kind="history" />
                </span>
                <div>
                  <strong>Deeper match history</strong>
                  <span>More ways to look back on your game</span>
                </div>
              </li>
            </ul>
          </div>
          <div className="membership-plus re-panel">
            <span className="membership-radio" />
            <div>
              <span className="membership-plan-name">
                Club Plus{" "}
                <span className="re-badge">
                  <Mark kind="clock" />
                  Planned
                </span>
              </span>
              <p>8 member-event entries / month</p>
            </div>
            <span className="membership-plus-price">
              $14.99<small>proposed / month</small>
            </span>
          </div>
        </div>
        <div className="membership-principles">
          <div className="re-panel">
            <h2>
              <Mark kind="chair" />
              Always free
            </h2>
            <p>Core play, private tables &amp; free events.</p>
          </div>
          <div className="re-panel">
            <h2>
              <Mark kind="skill" />
              Always earned
            </h2>
            <p>Membership never changes skill rating.</p>
          </div>
        </div>
      </div>
      <footer className="membership-footer">
        <button
          className="re-button"
          onClick={() => (selected === "free" ? onClose() : setReview(true))}
        >
          <Mark kind="key" />
          {selected === "free" ? "Keep my free membership" : "Preview Club · $7.99 / month"}
        </button>
        <p>No purchase is available. Your free membership stays active.</p>
        <button className="membership-continue-free" onClick={onClose}>
          Continue free
        </button>
      </footer>
      {review && (
        <ClubDialog
          title="Club membership preview"
          onClose={() => setReview(false)}
          footer={
            <button className="re-button" onClick={() => setReview(false)}>
              Back to memberships
            </button>
          }
        >
          <div className="membership-review">
            <span className="membership-medallion">
              <Mark kind="key" />
            </span>
            <h3>More ways to gather.</h3>
            <p>
              Club is planned at <strong>$7.99 USD per month</strong>, with four member-event
              entries, organizer tools, table themes and deeper history.
            </p>
            <p>
              Price, billing terms and the event schedule will be confirmed before memberships open.
              No subscription is created and no payment information is collected here.
            </p>
            <p>Your everyday games, private tables and free tournaments remain free.</p>
          </div>
        </ClubDialog>
      )}
    </section>
  );
}
