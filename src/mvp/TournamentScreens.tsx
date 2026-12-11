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
import { AppBar, Avatar, Field, memberPortrait, Segmented, TournamentCard, VISIBILITY } from "../fireside/ui";
import { ClubApi, requestId } from "./api";
import { DEFAULT_TOURNAMENT_RULES, describeTableRules } from "../../shared/table-rules";
import { defaultTournamentName, eliminationLabel } from "../../shared/tournament-bracket";
import { HostTournamentSheet } from "../fireside/screens/HostTournamentSheet";
import { TournamentHeading } from "../fireside/screens/TournamentHeading";
import { SeatRecoveryNotice } from "./SeatRecoveryNotice";
import { TournamentRoundList } from "../fireside/screens/TournamentRoundList";
import { TournamentSettingsEditor } from "../fireside/screens/TournamentSettingsEditor";
import { canScheduleTournament } from "../../shared/membership-plans";
import { EditTournamentSchedule, ScheduledTime, StartTimeField } from "./TournamentSchedule";
import { ClubDialog, Empty, ErrorNotice, useRemote } from "./ui";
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
          {eliminationLabel(event.elimination)} <IconFlag />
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
      title={paid ? "Paid entry preview" : "Member entry preview"}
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
        </div>
      }
    >
      <div className="tour-preview-band">
        <IconHourglass />
        Entry preview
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
          <p>8 players · To 121</p>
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
        These are sample terms. Registration and payments are closed.
      </p>
    </ClubDialog>
  );
}

export function Tournaments({
  api,
  me,
  onOpenTable,
  onStarted,
  onRegistrationChange,
  initialTournamentId = null,
  onMembership,
}: {
  api: ClubApi;
  me: Me;
  onOpenTable: (tableId: string, tournamentId: string) => void;
  onStarted?: (event: Tournament) => void;
  onRegistrationChange?: () => void;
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
  const [startAt, setStartAt] = useState("");
  const canSchedule = canScheduleTournament(me.membership.tier);
  const [input, setInput] = useState<CreateTournamentInput>({
    name: "",
    visibility: "public",
    target: 121,
    size: 4,
    elimination: "single",
    spectators: me.settings.allowWatch,
    rules: DEFAULT_TOURNAMENT_RULES,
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
    if (!selected || creating || reviewId || preview) return;
    const back = (event: Event) => {
      event.preventDefault();
      setSelected(null);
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
        if (action === "start") onStarted?.(updated);
        if (action === "register" || action === "withdraw" || action === "cancel") onRegistrationChange?.();
        success?.();
      },
    );
  const tournament = selected
    ? remote.data?.tournaments.find((event) => event.id === selected)
    : null;
  const reviewEvent = remote.data?.tournaments.find((event) => event.id === reviewId);
  const myLosses = tournament?.elimination === "double" && tournament.status === "running"
    ? tournament.rounds.flat().filter(match => match.winnerId && match.winnerId !== me.member.id
      && match.players.some(player => player.id === me.member.id)).length : 0;
  const closeCreate = () => {
    if (busy) return;
    setCreating(false);
    operation.clear();
  };

  const hostSheet = creating && (
    <HostTournamentSheet name={input.name} onName={name => editCreation({ name })}
      elimination={input.elimination ?? "single"} onElimination={elimination => editCreation({ elimination })}
      target={input.target} onTarget={target => editCreation({ target })} spectators={input.spectators}
      onSpectators={spectators => editCreation({ spectators })} rules={input.rules ?? DEFAULT_TOURNAMENT_RULES}
      onRules={rules => editCreation({ rules })} onClose={closeCreate} busy={busy}
      error={<ErrorNotice message={error} onRetry={operation.canRetry ? () => void operation.retry() : undefined} />}
      players={<Field label="Players" icon={IconBracket}>
        <Segmented label="Players" value={input.size} onChange={size => editCreation({ size })}
          options={[{ value: 4, label: "4 players" }, { value: 8, label: "8 players" }]} />
      </Field>}
      onSubmit={() => {
        creationId.current ??= requestId();
        const body = { ...input, requestId: creationId.current, scheduledStartAt: canSchedule && startAt ? startAt : null };
        void operation.run(() => api.request<Tournament>("/api/tournaments", { method: "POST", body }), created => {
          creationId.current = null;
          setCreating(false);
          setInput(current => ({ ...current, name: "" }));
          setStartAt("");
          setSelected(created.id);
          onRegistrationChange?.();
          remote.refresh();
        });
      }}>
      <Field label="Who can join" icon={IconFriends}>
        <Segmented label="Who can join" value={input.visibility} onChange={visibility => editCreation({ visibility })}
          options={(['public', 'friends', 'private'] as const).map(value => ({ value, label: VISIBILITY[value].label }))} />
      </Field>
      {canSchedule && <StartTimeField value={startAt}
        onChange={value => { creationId.current = null; operation.clear(); setStartAt(value); }} />}
      <div className="fs-panel mt-5 p-4">
        <div className="flex items-center gap-3">
          {input.elimination === "double" ? <span className="tour-medallion"><IconTrophy /></span> : <BracketMini size={input.size} />}
          <div><strong>Free entry</strong>
            <p className="text-[15px] italic text-ivory/65">Your seat is included. Start the bracket when all {input.size} players are ready.</p></div>
        </div>
      </div>
    </HostTournamentSheet>
  );

  const actions = (event: Tournament): ReactNode => {
    if (event.status === "registering" && event.canRegister)
      return (
        <button
          className="fs-btn fs-btn-sm"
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
        <button className="fs-btn fs-btn-ghost fs-btn-sm" disabled>
          Full
        </button>
      );
    return (
      <button className="fs-btn fs-btn-ghost fs-btn-sm" onClick={() => setSelected(event.id)}>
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
    <section className="re-page tour-page fs-club-page" aria-label="Tournaments">
      {selected ? (
        <TournamentHeading name={tournament?.name ?? "Tournament"} elimination={tournament?.elimination} onBack={() => setSelected(null)} />
      ) : <AppBar title="Tournaments" right={
        <button className="fs-btn fs-btn-sm" onClick={() => {
          operation.clear();
          setInput(current => current.name ? current : { ...current, name: defaultTournamentName(me.member.handle) });
          setCreating(true);
        }}><IconPlus className="size-4" />Host</button>
      } />}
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
          <div className="tour-event-list mt-3">
            {events.map(event => <TournamentCard key={event.id} name={event.name} format={eliminationLabel(event.elimination)}
              size={event.size} target={event.target} spectators={event.spectators} status={event.status}
              people={event.entrants.map(person => ({ id: person.id, name: person.displayName }))}
              description={event.status === "registering" && event.scheduledStartAt
                ? <>Scheduled for <ScheduledTime at={event.scheduledStartAt} /></> : undefined}
              caption={event.champion ? `${event.champion.displayName} won` : `${event.entrants.length} of ${event.size} seats`}
              badges={<AccessBadges rated={event.matchType === "rated"} />} onOpen={() => setSelected(event.id)} action={actions(event)} />)}
          </div>
          {remote.data && !events.length && (
            <Empty title="Host the first gathering">
              Open a four- or eight-player tournament and invite your friends.
            </Empty>
          )}
          {onMembership && <button className="tour-manage" onClick={onMembership}>Membership<IconChevronRight /></button>}
          <section className="tour-upcoming">
            <button
              className="tour-upcoming-toggle"
              aria-expanded={formatsOpen}
              onClick={() => setFormatsOpen((value) => !value)}
            >
              Upcoming formats
              <IconChevronRight />
            </button>
            {formatsOpen && (
              <div>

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
                {eliminationLabel(tournament.elimination)} · To {tournament.target}
              </p>
              {tournament.rules && <p><IconFlag />{describeTableRules(tournament.rules)}</p>}
              {myLosses > 0 && <p><IconBracket />
                {myLosses === 1 ? "One loss. You’re still in the tournament." : "Two losses. Your tournament run is over."}
              </p>}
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
                tournament.hostId === me.member.id && (
                  <TournamentSettingsEditor key={`rules-${tournament.id}`} rules={tournament.rules}
                    revision={tournament.revision} onSave={async settings => {
                      try {
                        const updated = await api.request<Tournament>(`/api/tournaments/${tournament.id}/rules`, { method: "POST", body: settings });
                        remote.setData({ tournaments: [updated] });
                      } finally { remote.refresh(); }
                    }} />
                )}
              {tournament.status === "registering" &&
                tournament.hostId === me.member.id &&
                (canSchedule || tournament.scheduledStartAt) && (
                  <EditTournamentSchedule
                    key={`schedule-${tournament.id}`}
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
                  <Avatar person={memberPortrait(person)} size={36} />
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
                {tournament.elimination === "double" ? <span className="tour-medallion"><IconTrophy /></span> : <BracketMini size={tournament.size} />}
                <h2>The bracket is waiting</h2>
                <p>Matchups appear when the host starts the full field.</p>
              </div>
            )}
            <TournamentRoundList size={tournament.size} elimination={tournament.elimination} rounds={tournament.rounds}
              renderMatch={match => (<>
                  <button
                    className="re-panel tour-match"
                    key={match.id}
                    disabled={
                      !tournament.spectators &&
                      !match.players.some((person) => person.id === me.member.id)
                    }
                    onClick={() => onOpenTable(match.tableId, tournament.id)}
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
                  {match.recovery && <SeatRecoveryNotice key={match.recovery.absent + ":" + match.recovery.deadline}
                    api={api} tableId={match.tableId} recovery={match.recovery} missing={match.players[match.recovery.absent === "you" ? 0 : 1].displayName}
                    present={match.players[match.recovery.absent === "you" ? 1 : 0].displayName} onRefresh={remote.refresh} />}
              </>)} />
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
          <p className="tour-fine-print">If you lose contact, return to your table within five minutes. Your opponent or the host can award the match after the grace period.</p>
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
      {hostSheet}
      {preview && <FutureEntryPreview kind={preview} onClose={() => setPreview(null)} />}
    </section>
  );
}
