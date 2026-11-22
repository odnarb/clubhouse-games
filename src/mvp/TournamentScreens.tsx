import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type {
  CreateTournamentInput,
  Me,
  Member,
  SocialSnapshot,
  Tournament,
} from "../../shared/protocol";
import {
  IconBracket,
  IconChair,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconClock,
  IconEye,
  IconFlag,
  IconFriends,
  IconHourglass,
  IconLock,
  IconPlus,
  IconRefresh,
  IconShield,
  IconStar,
  IconTrophy,
} from "../fireside/icons";
import { ClubApi, requestId } from "./api";
import { canScheduleTournament } from "../../shared/membership-plans";
import { EditTournamentSchedule, ScheduledTime, StartTimeField } from "./TournamentSchedule";
import { ClubDialog, Empty, ErrorNotice, Initials, useRemote } from "./ui";
import { useRetryableAction } from "./useRetryableAction";

function Ticket({ used = false }: { used?: boolean }) {
  return (
    <svg className={`tour-ticket${used ? " is-used" : ""}`} viewBox="0 0 32 20" aria-hidden="true">
      <path d="M3 2h26v5a3 3 0 0 0 0 6v5H3v-5a3 3 0 0 0 0-6V2Z" />
      <path className="ticket-fold" d="M23 4v2m0 3v2m0 3v2" />
      <path
        className="ticket-star"
        d="m12 5 1.4 3 3.3.4-2.4 2.3.6 3.3-2.9-1.6L9.1 14l.6-3.3-2.4-2.3 3.3-.4L12 5Z"
      />
    </svg>
  );
}

function SeatPips({ size, taken }: { size: number; taken: number }) {
  const left = Math.max(0, size - taken);
  return (
    <span className="tour-seats">
      <span className="tour-pips" aria-hidden="true">
        {Array.from({ length: size }, (_, i) => (
          <i className={i < taken ? "taken" : ""} key={i} />
        ))}
      </span>
      <span>{left ? `${left} of ${size} seats left` : `Full · ${size} of ${size}`}</span>
    </span>
  );
}

function AccessBadges({ rated = false }: { rated?: boolean }) {
  return (
    <span className="tour-badges">
      <span className="re-badge tour-free">
        <IconChair />
        Free
      </span>
      <span className="re-badge">
        <IconStar />
        {rated ? "Rated" : "Casual"}
      </span>
    </span>
  );
}

function BracketMini({ size }: { size: 4 | 8 }) {
  const rows = size === 8 ? [7, 19, 31, 43, 55, 67, 79, 91] : [19, 43, 67, 91];
  return (
    <svg className="tour-bracket-mini" viewBox="0 0 100 100" aria-hidden="true">
      {rows.map((y) => (
        <g key={y}>
          <circle cx="7" cy={y} r="3.5" />
          <path d={`M11 ${y}h13`} />
        </g>
      ))}
      {rows
        .filter((_, i) => i % 2 === 0)
        .map((y, i) => (
          <path key={y} d={`M24 ${y}v${rows[i * 2 + 1] - y}m0 ${-(rows[i * 2 + 1] - y) / 2}h22`} />
        ))}
      <path
        d={size === 8 ? "M46 13v24m0-12h22M46 61v24m0-12h22M68 25v48m0-24h22" : "M46 31v48m0-24h44"}
      />
      <path d="M87 43h10v8c0 5-10 5-10 0v-8Zm5 12v7m-5 0h10" />
    </svg>
  );
}

function EventSummary({ event }: { event: Tournament }) {
  return (
    <div className="tour-entry-event">
      <span className="tour-medallion">
        <IconTrophy />
      </span>
      <div>
        <h3>{event.name}</h3>
        <p>
          <IconFriends />
          {event.size} players · {Math.max(0, event.size - event.entrants.length)} seats left
        </p>
        <p>
          <IconBracket />
          Single elimination <IconFlag />
          To {event.target}
        </p>
      </div>
    </div>
  );
}

function FutureEntryPreview({ kind, onClose }: { kind: "member" | "paid"; onClose: () => void }) {
  const paid = kind === "paid";
  return (
    <ClubDialog
      className="tour-entry-dialog"
      title={paid ? "Review entry" : "Use 1 member entry?"}
      onClose={onClose}
      footer={
        <div className="tour-review-footer">
          <button className="re-button-secondary" onClick={onClose}>
            Close preview
          </button>
          <button className="re-button" disabled>
            <IconLock />
            {paid ? "Confirm $5 entry" : "Join with 1 entry"}
          </button>
          <p>Preview only · {paid ? "paid entry" : "member events"} is not available.</p>
        </div>
      }
    >
      <div className="tour-preview-band">
        <IconHourglass />
        Future concept · Not available
      </div>
      <div className="tour-entry-event">
        <span className="tour-medallion">
          <IconTrophy />
        </span>
        <div>
          <h3>{paid ? "Fireside Open" : "Lodge Cup"}</h3>
          <span className="re-badge">
            {paid ? (
              "Separate entry"
            ) : (
              <>
                <Ticket />
                Member event
              </>
            )}
          </span>
          <p>Illustrative event · 8 players · To 121</p>
        </div>
      </div>
      {paid ? (
        <div className="tour-receipt">
          <p className="tour-receipt-title">Illustrative entry receipt · USD</p>
          <dl>
            <div>
              <dt>Prize contribution</dt>
              <dd>$4.00</dd>
            </div>
            <div>
              <dt>Platform fee</dt>
              <dd>$1.00</dd>
            </div>
            <div className="receipt-total">
              <dt>Total entry</dt>
              <dd>$5.00</dd>
            </div>
            <div className="receipt-pool">
              <dt>Prize pool at 8 entries</dt>
              <dd>$32</dd>
            </div>
          </dl>
          <div className="tour-prize-bar" aria-hidden="true">
            <span />
          </div>
          <div className="tour-prize-split">
            <span>
              <IconTrophy />
              Winner $24
            </span>
            <span>Runner-up $8</span>
          </div>
        </div>
      ) : (
        <div className="re-felt-panel tour-ticket-change">
          <h3>Example member entries</h3>
          <div>
            <div>
              <span className="ticket-pair">
                <Ticket />
                <Ticket />
              </span>
              <p>
                <strong>2</strong> available
              </p>
            </div>
            <IconChevronRight />
            <div>
              <span className="ticket-pair">
                <Ticket />
                <Ticket used />
              </span>
              <p>
                <strong>1</strong> remaining
              </p>
            </div>
          </div>
          <p className="tour-no-payment">
            <IconCheck />
            No extra payment in this example
          </p>
        </div>
      )}
      {paid ? (
        <ul className="tour-assurances">
          <li>
            <IconFriends />
            No membership required in this proposal.
          </li>
          <li>
            <IconTrophy />
            Same placement, same payout for every player.
          </li>
          <li>
            <IconStar />
            Paid entry never buys a skill advantage.
          </li>
          <li>
            <IconShield />
            Proposed full refund if the field does not fill.
          </li>
        </ul>
      ) : (
        <>
          <div className="tour-preview-detail">
            <IconTrophy />
            <p>
              <strong>Proposed rewards</strong>Digital trophy and cosmetic card back
            </p>
          </div>
          <div className="tour-preview-detail">
            <IconRefresh />
            <p>
              <strong>If plans change</strong>Proposed rule: withdraw before the start to restore
              the entry.
            </p>
          </div>
        </>
      )}
      <p className="tour-fine-print">
        Prices, allowances, rewards and refund rules are illustrative. This preview does not reserve
        a seat, spend an entry or make a payment.
      </p>
    </ClubDialog>
  );
}

function ChoiceGroup<T extends string | number>({
  label,
  value,
  choices,
  onChange,
}: {
  label: string;
  value: T;
  choices: { value: T; label: string; disabled?: boolean }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="tour-choice-field">
      <legend>{label}</legend>
      <div className="tour-choice">
        {choices.map((choice) => (
          <button
            type="button"
            key={choice.value}
            aria-pressed={value === choice.value}
            disabled={choice.disabled}
            onClick={() => onChange(choice.value)}
          >
            {choice.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function Tournaments({
  api,
  me,
  onOpenTable,
  initialTournamentId = null,
  onMembership,
}: {
  api: ClubApi;
  me: Me;
  onOpenTable: (id: string) => void;
  initialTournamentId?: string | null;
  onMembership?: () => void;
}) {
  const [selected, setSelected] = useState<string | null>(initialTournamentId);
  const [creating, setCreating] = useState(false);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [preview, setPreview] = useState<"member" | "paid" | null>(null);
  const [formatsOpen, setFormatsOpen] = useState(false);
  const load = useCallback(
    (signal: AbortSignal) =>
      selected
        ? api
            .request<Tournament>(`/api/tournaments/${selected}`, { signal })
            .then((tournament) => ({ tournaments: [tournament] }))
        : api.request<{ tournaments: Tournament[] }>("/api/tournaments", { signal }),
    [api, selected],
  );
  const remote = useRemote(load, 5000);
  const creationId = useRef<string | null>(null);
  const [startLocal, setStartLocal] = useState("");
  const canSchedule = canScheduleTournament(me.membership.tier);
  const [input, setInput] = useState<CreateTournamentInput>({
    name: "",
    visibility: "public",
    target: 121,
    size: 4,
    spectators: me.settings.allowWatch,
    entryFee: 0,
    matchType: "casual",
  });
  const operation = useRetryableAction();
  const { busy, error } = operation;
  const [friends, setFriends] = useState<Member[]>([]);
  const [invite, setInvite] = useState("");
  const [friendsError, setFriendsError] = useState<string | null>(null);
  const loadFriends = useCallback(() => {
    setFriendsError(null);
    void api
      .request<SocialSnapshot>("/api/social")
      .then((value) => setFriends(value.friends))
      .catch(() => setFriendsError("Your friends could not load. Try again."));
  }, [api]);
  useEffect(() => {
    operation.clear();
  }, [selected, operation.clear]);
  useEffect(() => {
    if (selected) loadFriends();
  }, [selected, loadFriends]);
  useEffect(() => {
    if ((!selected && !creating) || reviewId || preview) return;
    const back = (event: Event) => {
      event.preventDefault();
      if (creating) {
        setCreating(false);
        operation.clear();
      } else setSelected(null);
    };
    window.addEventListener("table121:back", back, true);
    return () => window.removeEventListener("table121:back", back, true);
  }, [selected, creating, reviewId, preview, operation.clear]);
  const editCreation = (patch: Partial<CreateTournamentInput>) => {
    creationId.current = null;
    setInput((current) => ({ ...current, ...patch }));
    operation.clear();
  };
  const mutate = (
    id: string,
    action: string,
    body: unknown = { requestId: requestId() },
    success?: () => void,
  ) =>
    operation.run(
      () => api.request<Tournament>(`/api/tournaments/${id}/${action}`, { method: "POST", body }),
      (updated) => {
        remote.setData((previous) =>
          previous
            ? {
                tournaments: previous.tournaments.map((event) =>
                  event.id === updated.id ? updated : event,
                ),
              }
            : { tournaments: [updated] },
        );
        remote.refresh();
        success?.();
      },
    );
  const tournament = selected
    ? remote.data?.tournaments.find((event) => event.id === selected)
    : null;
  const reviewEvent = remote.data?.tournaments.find((event) => event.id === reviewId);
  const closeCreate = () => {
    creationId.current = null;
    setCreating(false);
    operation.clear();
  };

  if (creating)
    return (
      <section className="re-page tour-host" aria-labelledby="host-title">
        <header className="tour-host-header">
          <button className="tour-back" onClick={closeCreate}>
            <IconChevronLeft />
            Tournaments
          </button>
          <h1 id="host-title" className="re-title">
            Host a tournament
          </h1>
        </header>
        <form
          className="tour-host-form"
          id="host-tournament-form"
          onSubmit={(event) => {
            event.preventDefault();
            creationId.current ??= requestId();
            const body = {
              ...input,
              requestId: creationId.current,
              scheduledStartAt:
                canSchedule && startLocal ? new Date(startLocal).toISOString() : null,
            };
            void operation.run(
              () => api.request<Tournament>("/api/tournaments", { method: "POST", body }),
              (created) => {
                setCreating(false);
                setSelected(created.id);
                remote.refresh();
              },
            );
          }}
        >
          <div className="tour-host-intro">
            <div className="tour-host-types">
              <div className="re-felt-panel tour-host-type selected">
                <h2>
                  <IconTrophy />
                  Single event
                  <IconCheck />
                </h2>
                <span className="re-badge tour-free">
                  <IconChair />
                  Free
                </span>
                <p>Basic hosting is free.</p>
              </div>
              <div className="re-panel tour-host-type planned">
                <h2>
                  <IconClock />
                  Season
                  <IconLock />
                </h2>
                <span className="re-badge">Club · Planned</span>
                <p>Organize a series of events.</p>
              </div>
            </div>
            <div className="re-felt-panel tour-host-summary">
              <BracketMini size={input.size} />
              <div>
                <strong>Free entry · Tournament honours</strong>
                <p>
                  {input.size} players, single elimination, to {input.target}. Your seat is
                  included. The host starts the bracket.
                </p>
              </div>
            </div>
          </div>
          <div className="re-panel tour-host-fields">
            <ErrorNotice
              message={error}
              onRetry={
                operation.canRetry
                  ? () => {
                      void operation.retry();
                    }
                  : undefined
              }
            />
            <label>
              Event name
              <input
                value={input.name}
                minLength={3}
                maxLength={40}
                required
                placeholder="An evening at the lodge"
                onChange={(event) => editCreation({ name: event.target.value })}
              />
            </label>
            {canSchedule && (
              <StartTimeField
                value={startLocal}
                onChange={(value) => {
                  creationId.current = null;
                  operation.clear();
                  setStartLocal(value);
                }}
              />
            )}
            <div className="tour-host-pairs">
              <ChoiceGroup
                label="Players"
                value={input.size}
                choices={[
                  { value: 4, label: "4" },
                  { value: 8, label: "8" },
                ]}
                onChange={(size) => editCreation({ size })}
              />
              <ChoiceGroup
                label="Game length"
                value={input.target}
                choices={[
                  { value: 61, label: "61" },
                  { value: 121, label: "121" },
                ]}
                onChange={(target) => editCreation({ target })}
              />
            </div>
            <ChoiceGroup
              label="Match type"
              value={input.matchType ?? "casual"}
              choices={[
                { value: "casual", label: "Casual" },
                { value: "rated", label: "Rated · Planned", disabled: true },
              ]}
              onChange={(matchType) => editCreation({ matchType })}
            />
            <p className="tour-field-note">
              Skill ratings are being prepared. These matches do not change a rating.
            </p>
            <label>
              Who can join
              <select
                value={input.visibility}
                onChange={(event) =>
                  editCreation({
                    visibility: event.target.value as CreateTournamentInput["visibility"],
                  })
                }
              >
                <option value="public">Anyone in the clubhouse</option>
                <option value="friends">Friends</option>
                <option value="private">Invited players only</option>
              </select>
            </label>
            <label className="tour-switch">
              <span>
                <IconEye />
                Allow spectators
              </span>
              <input
                type="checkbox"
                checked={input.spectators}
                onChange={(event) => editCreation({ spectators: event.target.checked })}
              />
            </label>
          </div>
        </form>
        <footer className="tour-host-footer">
          <button className="re-button-secondary" onClick={closeCreate}>
            Cancel
          </button>
          <button
            className="re-button"
            type="submit"
            form="host-tournament-form"
            disabled={busy || input.name.trim().length < 3}
          >
            <IconFlag />
            {busy ? "Opening…" : "Open registration"}
          </button>
        </footer>
      </section>
    );

  const actions = (event: Tournament): ReactNode => {
    if (event.status === "registering" && event.canRegister)
      return (
        <button
          className="re-button tour-join"
          disabled={busy}
          onClick={() => {
            operation.clear();
            setReviewId(event.id);
          }}
        >
          <IconChair />
          Join free
        </button>
      );
    if (
      event.status === "registering" &&
      event.entrants.length >= event.size &&
      !event.entrants.some((person) => person.id === me.member.id)
    )
      return (
        <button className="re-button-secondary" disabled>
          Full
        </button>
      );
    return (
      <button className="re-button-secondary" onClick={() => setSelected(event.id)}>
        {event.status === "running"
          ? "View bracket"
          : event.status === "complete"
            ? "View results"
            : event.entrants.some((person) => person.id === me.member.id)
              ? "Your event"
              : "View event"}
        <IconChevronRight />
      </button>
    );
  };
  const order = { registering: 0, running: 1, complete: 2, cancelled: 3 };
  const events = [...(remote.data?.tournaments ?? [])].sort(
    (a, b) => order[a.status] - order[b.status],
  );
  return (
    <section className="re-page tour-page" aria-label="Tournaments">
      {selected && (
        <button className="tour-back" onClick={() => setSelected(null)}>
          <IconChevronLeft />
          Back to tournaments
        </button>
      )}
      <header className="re-header tour-page-heading">
        <div>
          <h1 className="re-title">{tournament?.name ?? "Tournaments"}</h1>
          {!selected && <p className="re-subtitle">A friendly bracket. A seat for everyone.</p>}
        </div>
        {!selected && (
          <button
            className="re-button tour-host-button"
            onClick={() => {
              creationId.current = null;
              setStartLocal("");
              operation.clear();
              setCreating(true);
            }}
          >
            <IconPlus />
            Host
          </button>
        )}
      </header>
      <ErrorNotice
        message={error ?? remote.error}
        onRetry={
          error && operation.canRetry
            ? () => {
                void operation.retry();
              }
            : remote.refresh
        }
      />
      {remote.loading && !remote.data && (
        <p className="tour-loading" role="status">
          Finding the next gathering…
        </p>
      )}
      {!selected ? (
        <>
          <div className="re-panel tour-allowance">
            <div>
              <strong>Free play. Open to everyone.</strong>
              <p>
                <Ticket used />
                Member-event entries are planned.
              </p>
            </div>
            {onMembership && (
              <button className="tour-manage" onClick={onMembership}>
                Membership
                <IconChevronRight />
              </button>
            )}
          </div>
          <div className="tour-list-heading">
            <h2 className="re-section-title">Clubhouse events</h2>
            <span>
              {events.length} {events.length === 1 ? "event" : "events"}
            </span>
          </div>
          <div className="tour-event-list">
            {events.map((event) => (
              <article className={`re-panel tour-event tour-event-${event.status}`} key={event.id}>
                <div className="tour-event-heading">
                  <button className="tour-event-title" onClick={() => setSelected(event.id)}>
                    <h3>{event.name}</h3>
                  </button>
                  <AccessBadges rated={event.matchType === "rated"} />
                </div>
                <div className="tour-event-meta">
                  <span>
                    <IconClock />
                    {event.status === "registering"
                      ? "Registration open"
                      : event.status === "running"
                        ? "In play"
                        : event.status === "complete"
                          ? "Complete"
                          : "Cancelled"}
                  </span>
                  <SeatPips size={event.size} taken={event.entrants.length} />
                </div>
                {event.scheduledStartAt && event.status === "registering" && (
                  <p className="tour-scheduled-line">
                    <IconClock /> Scheduled for <ScheduledTime at={event.scheduledStartAt} />
                  </p>
                )}
                <div className="tour-event-footer">
                  <p>
                    <IconTrophy />
                    {event.champion
                      ? `${event.champion.displayName} won`
                      : event.status === "cancelled"
                        ? "Registration closed"
                        : `Single elimination · To ${event.target}`}
                  </p>
                  {actions(event)}
                </div>
              </article>
            ))}
          </div>
          {remote.data && !events.length && (
            <Empty title="Host the first gathering">
              Open a four- or eight-player tournament and invite your friends.
            </Empty>
          )}
          <p className="tour-free-note">
            <IconCheck />
            Free events never use member entries.
          </p>
          <section className="tour-upcoming">
            <button
              className="tour-upcoming-toggle"
              aria-expanded={formatsOpen}
              onClick={() => setFormatsOpen((value) => !value)}
            >
              Upcoming event formats
              <IconChevronRight />
            </button>
            {formatsOpen && (
              <div>
                <p>
                  Explore the planned entry designs. These previews cannot accept registrations or
                  payments.
                </p>
                <div className="tour-preview-links">
                  <button className="re-button-secondary" onClick={() => setPreview("member")}>
                    <Ticket />
                    Member entry preview
                  </button>
                  <button className="re-button-secondary" onClick={() => setPreview("paid")}>
                    <IconLock />
                    Paid entry preview
                  </button>
                </div>
              </div>
            )}
          </section>
        </>
      ) : tournament ? (
        <div className="tour-detail-layout">
          <div>
            <div className="re-panel tour-detail-summary">
              <AccessBadges rated={tournament.matchType === "rated"} />
              <SeatPips size={tournament.size} taken={tournament.entrants.length} />
              <p>
                <IconBracket />
                Single elimination · To {tournament.target}
              </p>
              <p>
                <IconEye />
                {tournament.spectators ? "Spectators welcome" : "Players only"}
              </p>
              {tournament.scheduledStartAt && (
                <p className="tour-scheduled-line">
                  <IconClock />
                  Scheduled for <ScheduledTime at={tournament.scheduledStartAt} />
                </p>
              )}
              {tournament.status === "cancelled" && (
                <p className="club-notice" role="status">
                  This tournament was cancelled by its host. Registration is closed.
                </p>
              )}
              {tournament.champion && (
                <div className="tour-champion">
                  <IconTrophy />
                  <h2>{tournament.champion.displayName} wins</h2>
                </div>
              )}
              {tournament.status === "registering" && (
                <div className="tour-detail-actions">
                  {tournament.canRegister && (
                    <button
                      className="re-button"
                      disabled={busy}
                      onClick={() => {
                        operation.clear();
                        setReviewId(tournament.id);
                      }}
                    >
                      <IconChair />
                      Join free
                    </button>
                  )}
                  {tournament.entrants.some((person) => person.id === me.member.id) &&
                    tournament.hostId !== me.member.id && (
                      <button
                        className="re-button-secondary"
                        disabled={busy}
                        onClick={() => {
                          void mutate(tournament.id, "withdraw");
                        }}
                      >
                        Withdraw
                      </button>
                    )}
                  {tournament.hostId === me.member.id && (
                    <>
                      <button
                        className="re-button"
                        disabled={busy || !tournament.canStart}
                        onClick={() => {
                          void mutate(tournament.id, "start");
                        }}
                      >
                        {tournament.canStart
                          ? "Start tournament"
                          : tournament.entrants.length === tournament.size
                            ? "Waiting for start time"
                            : `Waiting for ${tournament.size - tournament.entrants.length} players`}
                      </button>
                      <button
                        className="club-danger"
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Cancel “${tournament.name}”? Registration will close for all ${tournament.entrants.length} players. This cannot be undone.`,
                            )
                          )
                            void mutate(tournament.id, "cancel");
                        }}
                      >
                        Cancel tournament
                      </button>
                    </>
                  )}
                </div>
              )}
              {tournament.status === "registering" &&
                tournament.hostId === me.member.id &&
                (canSchedule || tournament.scheduledStartAt) && (
                  <EditTournamentSchedule
                    key={tournament.id}
                    tournament={tournament}
                    eligible={canSchedule}
                    busy={busy}
                    clearError={operation.clear}
                    save={(body, done) => {
                      void mutate(tournament.id, "schedule", body, done);
                    }}
                  />
                )}
            </div>
            <h2 className="re-section-title tour-section-gap">Players</h2>
            <div className="tour-players">
              {tournament.entrants.map((person) => (
                <div key={person.id}>
                  <Initials name={person.displayName} />
                  <span>{person.id === me.member.id ? "You" : person.displayName}</span>
                </div>
              ))}
            </div>
            {tournament.status === "registering" && tournament.hostId === me.member.id && (
              <form
                className="tour-invite-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void mutate(tournament.id, "invites", { memberId: invite }, () => setInvite(""));
                }}
              >
                <ErrorNotice message={friendsError} onRetry={loadFriends} />
                <label>
                  Invite a friend
                  <select
                    value={invite}
                    required
                    onChange={(event) => {
                      setInvite(event.target.value);
                      operation.clear();
                    }}
                  >
                    <option value="">Choose a friend</option>
                    {friends
                      .filter(
                        (person) =>
                          !tournament.entrants.some((entrant) => entrant.id === person.id) &&
                          !tournament.invitedMemberIds.includes(person.id),
                      )
                      .map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.displayName}
                        </option>
                      ))}
                  </select>
                </label>
                <button className="re-button" disabled={busy || !invite}>
                  Invite
                </button>
              </form>
            )}
          </div>
          <div className="tour-rounds">
            {tournament.rounds.length === 0 && (
              <div className="re-felt-panel tour-bracket-waiting">
                <BracketMini size={tournament.size} />
                <h2>The bracket is waiting</h2>
                <p>Matchups appear when the host starts the full field.</p>
              </div>
            )}
            {tournament.rounds.map((round, index) => (
              <section key={index} className="tour-round">
                <h2 className="re-section-title">
                  {round.length === 1
                    ? "Final"
                    : round.length === 2
                      ? "Semifinals"
                      : "Quarterfinals"}
                </h2>
                {round.map((match) => (
                  <button
                    className="re-panel tour-match"
                    key={match.id}
                    disabled={
                      !tournament.spectators &&
                      !match.players.some((person) => person.id === me.member.id)
                    }
                    onClick={() => onOpenTable(match.tableId)}
                  >
                    <span className="tour-match-players">
                      {match.players.map((person, seat) => (
                        <span key={person.id}>
                          <span>{person.id === me.member.id ? "You" : person.displayName}</span>
                          <strong>{match.scores?.[seat] ?? "—"}</strong>
                        </span>
                      ))}
                    </span>
                    <span className="tour-match-status">
                      {match.winnerId
                        ? `${match.players.find((person) => person.id === match.winnerId)?.displayName} won`
                        : match.players.some((person) => person.id === me.member.id)
                          ? "Open your match"
                          : "Watch match"}
                      <IconChevronRight />
                    </span>
                  </button>
                ))}
              </section>
            ))}
          </div>
        </div>
      ) : !remote.loading && !remote.error ? (
        <Empty title="This event is not available">
          Return to tournaments to find another gathering.
        </Empty>
      ) : null}
      {reviewEvent && (
        <ClubDialog
          className="tour-entry-dialog"
          title="Join this free event?"
          onClose={() => {
            setReviewId(null);
            operation.clear();
          }}
          footer={
            <div className="tour-review-footer">
              <button
                className="re-button"
                disabled={busy || !reviewEvent.canRegister}
                onClick={() => {
                  const id = reviewEvent.id;
                  void mutate(id, "register", { requestId: requestId() }, () => {
                    setReviewId(null);
                    setSelected(id);
                  });
                }}
              >
                <IconChair />
                {busy ? "Joining…" : "Join free"}
              </button>
              <button
                className="re-button-secondary"
                onClick={() => {
                  setReviewId(null);
                  operation.clear();
                }}
              >
                Not now
              </button>
            </div>
          }
        >
          <EventSummary event={reviewEvent} />
          <div className="re-felt-panel tour-free-entry">
            <IconChair />
            <div>
              <h3>Free entry</h3>
              <p>No payment. No member entry used.</p>
            </div>
            <strong>$0</strong>
          </div>
          <div className="tour-preview-detail">
            <IconBracket />
            <p>
              <strong>When play begins</strong>
              {reviewEvent.scheduledStartAt ? (
                <>
                  Scheduled for <ScheduledTime at={reviewEvent.scheduledStartAt} />. The host starts
                  once all {reviewEvent.size} seats fill and that time arrives.
                </>
              ) : (
                <>The host starts the tournament once all {reviewEvent.size} seats are filled.</>
              )}
            </p>
          </div>
          <div className="tour-preview-detail">
            <IconRefresh />
            <p>
              <strong>If plans change</strong>You can withdraw before the host starts.
            </p>
          </div>
          <ErrorNotice
            message={error}
            onRetry={
              operation.canRetry
                ? () => {
                    void operation.retry();
                  }
                : undefined
            }
          />
          {!reviewEvent.canRegister && !busy && (
            <p className="club-notice" role="status">
              Registration is no longer available. Close this review to see the latest event.
            </p>
          )}
        </ClubDialog>
      )}
      {preview && <FutureEntryPreview kind={preview} onClose={() => setPreview(null)} />}
    </section>
  );
}
