import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { MEMBERSHIP_PLANS, type MembershipPlanTier } from "../../shared/membership-plans";
import type {
  Me,
  Member,
  MemberProfile,
  SocialSnapshot,
  TableSnapshot,
  TableSummary,
} from "../../shared/protocol";
import {
  IconChair,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconEye,
  IconFriends,
  IconHistory,
  IconHourglass,
  IconSearch,
  IconSend,
  IconShield,
  IconSliders,
  IconTrophy,
  IconUser,
} from "../fireside/icons";
import { ClubApi } from "./api";
import { ScheduledTime } from "./TournamentSchedule";
import { AccountSettings } from "./screens";
import { MatchHistory } from "./MatchHistory";
import { ClubDialog, Empty, ErrorNotice, Initials, useRemote } from "./ui";
import { useRetryableAction } from "./useRetryableAction";
import { CoachNotebook } from "./CoachNotebook";
import { LocalServerSettings } from "./LocalServerSettings";

type SkillState = "established" | "provisional" | "unrated";
export function SkillToken({
  value = null,
  status = "unrated",
  showStatus = true,
}: {
  value?: number | null;
  status?: SkillState;
  showStatus?: boolean;
}) {
  const label =
    status === "established"
      ? "Established"
      : status === "provisional"
        ? "Provisional"
        : "Not rated yet";
  return (
    <span className="ps-skill-line">
      <span className={`ps-skill-token is-${status}`}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          {status === "unrated" ? <path d="M4 8h8" /> : <path d="m8 2 6 6-6 6-6-6Z" />}
        </svg>
        <span>Skill</span>
        {value !== null && <strong>{value.toLocaleString()}</strong>}
      </span>
      {showStatus && (
        <span className="ps-rating-status">
          {status === "established" ? (
            <IconCheck />
          ) : status === "provisional" ? (
            <IconHourglass />
          ) : null}
          {label}
        </span>
      )}
    </span>
  );
}

export function MembershipBadge({ tier = "free" }: { tier?: MembershipPlanTier }) {
  return (
    <span className={`ps-membership-badge ${tier === "free" ? "is-free" : "is-club"}`}>
      {tier !== "free" && (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="7" cy="10" r="4" />
          <path d="M11 10h10m-3 0v4m-3-4v3" />
        </svg>
      )}
      {MEMBERSHIP_PLANS[tier].name}
    </span>
  );
}

function Presence({ online }: { online: boolean }) {
  return (
    <span className={`ps-presence ${online ? "is-online" : ""}`}>
      <span aria-hidden="true" />
      {online ? "Online" : "Away"}
    </span>
  );
}

function Identity({
  member,
  heading = false,
  membership = "free",
}: {
  member: Member;
  heading?: boolean;
  membership?: MembershipPlanTier;
}) {
  return (
    <div className="ps-identity">
      <span className="ps-avatar-wrap">
        <Initials name={member.displayName} />
        <i className={member.online ? "is-online" : ""} aria-hidden="true" />
      </span>
      <div className="ps-identity-copy">
        {heading ? <h2>{member.displayName}</h2> : <strong>{member.displayName}</strong>}
        <div className="ps-identity-meta">
          <MembershipBadge tier={membership} />
          <span>@{member.handle}</span>
          <Presence online={member.online} />
        </div>
      </div>
    </div>
  );
}

function SectionTitle({
  children,
  icon,
  aside,
}: {
  children: ReactNode;
  icon?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="ps-section-title">
      <h3>
        {icon}
        {children}
      </h3>
      {aside && <span>{aside}</span>}
    </div>
  );
}

function PlayerOverview({ profile }: { profile: MemberProfile }) {
  const stats = profile.stats;
  const winRate = stats.played ? Math.round((stats.won / stats.played) * 1000) / 10 : 0;
  return (
    <div className="ps-overview-grid">
      <section className="ps-rating-panel re-felt-panel" aria-labelledby="player-skill-heading">
        <h3 id="player-skill-heading">Skill rating</h3>
        <div className="ps-rating-value">
          <strong>
            {profile.skill.value === null ? "—" : Number(profile.skill.value).toLocaleString()}
          </strong>
          <span>Not rated yet</span>
        </div>
        <p className="ps-rating-unavailable">Skill ratings are not active yet.</p>
        <div className="ps-record">
          <div>
            <strong>{stats.won}</strong>
            <span>Wins</span>
          </div>
          <div>
            <strong>{stats.lost}</strong>
            <span>Losses</span>
          </div>
          <div>
            <strong>{winRate}%</strong>
            <span>Win rate</span>
          </div>
        </div>
        <div className="ps-record-bar" aria-hidden="true">
          <span style={{ width: `${winRate}%` }} />
        </div>
        <p className="ps-record-context">
          From {stats.played} completed online {stats.played === 1 ? "game" : "games"}. Offline
          practice is not counted.
        </p>
      </section>
      <div className="ps-achievements re-panel">
        <IconTrophy />
        <div>
          <h3>Tournament achievements</h3>
          <p>
            {profile.tournamentStats.played}{" "}
            {profile.tournamentStats.played === 1 ? "tournament" : "tournaments"}{" "}
            <span aria-hidden="true">·</span> {profile.tournamentStats.won}{" "}
            {profile.tournamentStats.won === 1 ? "win" : "wins"}
          </p>
        </div>
        {profile.tournamentStats.won > 0 && (
          <span className="ps-win-mark">
            <IconTrophy />
            <strong>{profile.tournamentStats.won}</strong>
          </span>
        )}
      </div>
      <section className="ps-history">
        <SectionTitle icon={<IconHistory />}>Recent matches</SectionTitle>
        <div className="ps-ledger re-panel">
          {profile.recentMatches.length ? (
            profile.recentMatches.slice(0, 5).map((match) => (
              <div className="ps-match" key={match.id}>
                <span className={`ps-result ${match.won ? "is-win" : ""}`}>
                  {match.won ? "W" : "L"}
                </span>
                <div>
                  <strong>
                    {match.won ? "Win" : "Loss"}{" "}
                    {match.opponent.displayName === "Former member"
                      ? "against a former member"
                      : `vs ${match.opponent.displayName}`}
                  </strong>
                  <small>
                    {new Date(match.completedAt).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    })}{" "}
                    <span aria-hidden="true">·</span>{" "}
                    {match.reason === "forfeit" ? "Forfeit" : "Online game"}
                  </small>
                </div>
                <span className="ps-match-score">
                  {match.you}–{match.them}
                </span>
              </div>
            ))
          ) : (
            <div className="ps-inline-empty">
              <IconHistory />
              <p>No completed matches to show yet.</p>
            </div>
          )}
        </div>
        <p className="ps-privacy-note">Only games you can access appear here.</p>
      </section>
      <section className="ps-sportsmanship">
        <SectionTitle icon={<IconShield />}>Sportsmanship</SectionTitle>
        <div className="ps-feedback re-panel">
          <div>
            <span>
              <IconShield />
              Respectful play
            </span>
            <strong>Not available</strong>
          </div>
          <div>
            <span>
              <IconFriends />
              Would play again
            </span>
            <strong>Not available</strong>
          </div>
          <p>
            Verified opponent feedback is coming later. Feedback will stay separate from skill
            rating.
          </p>
        </div>
      </section>
    </div>
  );
}

function ProfileData({
  api,
  memberId,
  children,
}: {
  api: ClubApi;
  memberId: string;
  children?: (profile: MemberProfile) => ReactNode;
}) {
  const load = useCallback(
    (signal: AbortSignal) =>
      api.request<MemberProfile>(`/api/members/${encodeURIComponent(memberId)}/profile`, {
        signal,
      }),
    [api, memberId],
  );
  const remote = useRemote(load, 20000);
  return (
    <>
      <ErrorNotice message={remote.error} onRetry={remote.refresh} />
      {remote.loading && !remote.data && (
        <p className="ps-loading" role="status">
          Opening the player’s record…
        </p>
      )}
      {remote.data && (
        <>
          {children?.(remote.data)}
          <PlayerOverview profile={remote.data} />
        </>
      )}
    </>
  );
}

type FriendsProps = {
  api: ClubApi;
  me: Me;
  onOpen: (id: string) => void;
  onProfileChange: () => void;
  onOpenTournament: (id: string) => void;
  onMembership?: () => void;
};

export function Friends({ api, me, onOpen, onProfileChange, onOpenTournament }: FriendsProps) {
  const load = useCallback(
    (signal: AbortSignal) => api.request<SocialSnapshot>("/api/social", { signal }),
    [api],
  );
  const remote = useRemote(load);
  const operation = useRetryableAction();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Member[] | null>(null);
  const [member, setMember] = useState<Member | null>(null);
  const [invite, setInvite] = useState<Member | null>(null);
  const [safety, setSafety] = useState(false);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const previousScroll = useRef(0);
  const run = (
    path: string,
    body?: unknown,
    method: "POST" | "DELETE" = "POST",
    success?: () => void,
  ) =>
    operation.run(
      () => api.request(path, { method, body }),
      () => {
        remote.refresh();
        onProfileChange();
        success?.();
      },
    );
  const closeMember = useCallback(() => {
    setMember(null);
    setSafety(false);
    setReason("");
    operation.clear();
    requestAnimationFrame(() => {
      const scroll = document.querySelector(".club-content");
      if (scroll) scroll.scrollTop = previousScroll.current;
    });
  }, [operation.clear]);
  const openMember = (person: Member) => {
    previousScroll.current = document.querySelector(".club-content")?.scrollTop ?? 0;
    setMember(person);
    operation.clear();
    requestAnimationFrame(() => document.querySelector(".club-content")?.scrollTo({ top: 0 }));
  };
  useEffect(() => {
    if (!member) return;
    const back = (event: Event) => {
      if (event.defaultPrevented || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closeMember();
    };
    window.addEventListener("table121:back", back, true);
    return () => window.removeEventListener("table121:back", back, true);
  }, [member, closeMember]);
  const retry = operation.error
    ? operation.canRetry
      ? () => {
          void operation.retry();
        }
      : undefined
    : remote.refresh;
  const friend = (person: Member) =>
    Boolean(remote.data?.friends.some((value) => value.id === person.id));
  const pending = (person: Member) =>
    Boolean(remote.data?.outgoing.some((value) => value.to.id === person.id));
  const invitationSheet = invite && (
    <InvitePlayer
      api={api}
      me={me}
      member={invite}
      onClose={() => setInvite(null)}
      onSent={(name) => {
        setNotice(`Invitation sent to ${name}.`);
        setInvite(null);
        remote.refresh();
      }}
    />
  );
  if (member)
    return (
      <section className="re-page ps-page ps-player-detail">
        <div className="ps-profile-toolbar">
          <button className="ps-back" onClick={closeMember}>
            <IconChevronLeft />
            Friends
          </button>
          <span>Player profile</span>
          <button
            className="ps-icon-button"
            aria-label={`Options for ${member.displayName}`}
            onClick={() => setSafety(true)}
          >
            <IconSliders />
          </button>
        </div>
        <Identity member={member} heading membership={member.membershipTier ?? "free"} />
        {member.bio && <p className="ps-bio">{member.bio}</p>}
        {notice && (
          <p className="club-notice" role="status">
            {notice}
          </p>
        )}
        <ErrorNotice message={operation.error} onRetry={retry} />
        <ProfileData api={api} memberId={member.id}>
          {(profile) => (
            <div className="ps-profile-actions">
              {friend(member) ? (
                <button className="re-button" onClick={() => setInvite(member)}>
                  <IconChair />
                  Invite to table
                </button>
              ) : (
                <button
                  className="re-button"
                  disabled={
                    operation.busy || pending(member) || me.blockedMemberIds.includes(member.id)
                  }
                  onClick={() => {
                    void run("/api/friend-requests", { memberId: member.id });
                  }}
                >
                  <IconFriends />
                  {pending(member) ? "Request sent" : "Add friend"}
                </button>
              )}
              {profile.watchTableId && (
                <button
                  className="re-button-secondary"
                  onClick={() => onOpen(profile.watchTableId!)}
                >
                  <IconEye />
                  Watch game
                </button>
              )}
            </div>
          )}
        </ProfileData>
        {safety && (
          <ClubDialog
            title="Member options"
            onClose={() => {
              setSafety(false);
              setReason("");
              operation.clear();
            }}
          >
            <div className="ps-safety club-form">
              <p>
                {member.displayName} <span className="ps-muted">@{member.handle}</span>
              </p>
              {friend(member) && (
                <button
                  className="re-button-secondary"
                  disabled={operation.busy}
                  onClick={() => {
                    if (window.confirm(`Remove ${member.displayName} from your friends?`))
                      void run(`/api/friends/${member.id}`, undefined, "DELETE", closeMember);
                  }}
                >
                  Remove friend
                </button>
              )}
              <button
                className="club-danger"
                disabled={operation.busy}
                onClick={() => {
                  if (
                    window.confirm(
                      `Block ${member.displayName}? They will not be able to contact you or join your tables.`,
                    )
                  )
                    void run(`/api/blocks/${member.id}`, undefined, "POST", closeMember);
                }}
              >
                Block member
              </button>
              <label>
                Report a concern
                <textarea
                  value={reason}
                  maxLength={1000}
                  placeholder="Tell the moderation team what happened."
                  onChange={(event) => {
                    setReason(event.target.value);
                    operation.clear();
                  }}
                />
              </label>
              <button
                className="re-button"
                disabled={operation.busy || reason.trim().length < 5}
                onClick={() => {
                  void operation.run(
                    () =>
                      api.request("/api/reports", {
                        method: "POST",
                        body: { memberId: member.id, reason: reason.trim() },
                      }),
                    () => {
                      setNotice("Your report was sent to the moderation team.");
                      closeMember();
                    },
                    { retryable: false },
                  );
                }}
              >
                Send report
              </button>
              <ErrorNotice
                message={operation.error}
                onRetry={
                  operation.canRetry
                    ? () => {
                        void operation.retry();
                      }
                    : undefined
                }
              />
            </div>
          </ClubDialog>
        )}
        {invitationSheet}
      </section>
    );
  const activity = remote.data;
  const hasActivity = Boolean(activity && (
    activity.incoming.length || activity.outgoing.length ||
    activity.invites.length || activity.tournamentInvites?.length
  ));
  return (
    <section className="re-page ps-page ps-friends-page">
      <header className="re-header ps-header">
        <div>
          <h1 className="re-title">Friends</h1>
          <p className="re-subtitle">Find your people. Save them a seat.</p>
        </div>
        <button
          className="ps-icon-button"
          aria-label="Find a friend"
          onClick={() => searchRef.current?.focus()}
        >
          <IconFriends />
        </button>
      </header>
      <form
        className="ps-search"
        onSubmit={(event) => {
          event.preventDefault();
          void operation.run(
            () =>
              api.request<{ members: Member[] }>(
                `/api/members?q=${encodeURIComponent(query.trim())}`,
              ),
            (result) => setResults(result.members.filter((person) => person.id !== me.member.id)),
          );
        }}
      >
        <label className="ps-search-field">
          <IconSearch />
          <span className="ps-visually-hidden">Find a member</span>
          <input
            ref={searchRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              operation.clear();
            }}
            placeholder="Find a member by handle"
            maxLength={50}
            minLength={2}
            required
          />
        </label>
        <button className="re-button" disabled={operation.busy || query.trim().length < 2}>
          Search
        </button>
      </form>
      <ErrorNotice message={operation.error ?? remote.error} onRetry={retry} />
      {notice && (
        <p className="club-notice" role="status">
          {notice}
        </p>
      )}
      <div className="ps-friends-columns" data-activity={hasActivity}>
        <div>
          {results && (
            <section>
              <SectionTitle icon={<IconSearch />}>Search results</SectionTitle>
              <div className="ps-ledger re-panel">
                {results.map((person) => (
                  <div className="ps-search-result" key={person.id}>
                    <button className="ps-person-link" onClick={() => openMember(person)}>
                      <Initials name={person.displayName} />
                      <span>
                        <strong>{person.displayName}</strong>
                        <small>@{person.handle}</small>
                      </span>
                    </button>
                    <button
                      className="re-button-secondary"
                      disabled={
                        operation.busy ||
                        friend(person) ||
                        pending(person) ||
                        me.blockedMemberIds.includes(person.id)
                      }
                      onClick={() => {
                        void run("/api/friend-requests", { memberId: person.id });
                      }}
                    >
                      {friend(person) ? "Friends" : pending(person) ? "Requested" : "Add"}
                    </button>
                  </div>
                ))}
              </div>
              {!results.length && (
                <Empty title="No members found">Try the beginning of their handle.</Empty>
              )}
            </section>
          )}
          <section>
            <SectionTitle icon={<IconFriends />} aside="Tap a name for their profile">
              Your circle
            </SectionTitle>
            <div className="ps-friend-list re-panel" data-single={remote.data?.friends.length === 1}>
              {remote.data?.friends.map((person) => (
                <div key={person.id} className="ps-friend-row">
                  <button className="ps-friend-profile" onClick={() => openMember(person)}>
                    <span className="ps-avatar-wrap">
                      <Initials name={person.displayName} />
                      <i className={person.online ? "is-online" : ""} aria-hidden="true" />
                    </span>
                    <span className="ps-friend-copy">
                      <strong>
                        {person.displayName}
                        <IconChevronRight />
                      </strong>
                      <SkillToken
                        value={person.skill?.value ?? null}
                        status={person.skill?.status ?? "unrated"}
                      />
                      <span className="ps-friend-meta">
                        <Presence online={person.online} />
                        <MembershipBadge tier={person.membershipTier ?? "free"} />
                      </span>
                    </span>
                  </button>
                  <button
                    className={
                      person.online
                        ? "re-button ps-row-action"
                        : "re-button-secondary ps-row-action"
                    }
                    onClick={() => (person.online ? setInvite(person) : openMember(person))}
                  >
                    {person.online ? <IconSend /> : <IconUser />}
                    {person.online ? "Invite" : "Profile"}
                  </button>
                </div>
              ))}
            </div>
            {remote.loading && !remote.data && (
              <p className="ps-loading" role="status">
                Finding your circle…
              </p>
            )}
            {remote.data && !remote.data.friends.length && (
              <Empty title="A seat for someone you know">
                Search for a member and send your first friend request.
              </Empty>
            )}
          </section>
          <div className="ps-skill-legend re-panel" aria-label="Skill rating legend">
            <div>
              <SkillToken status="established" showStatus={false} />
              <span>
                <IconCheck />
                Established
              </span>
            </div>
            <div>
              <SkillToken status="provisional" showStatus={false} />
              <span>
                <IconHourglass />
                Provisional
              </span>
            </div>
            <div>
              <SkillToken showStatus={false} />
              <span>Not rated yet</span>
            </div>
            <p>Skill ratings are not active yet. Membership will never change a player’s rating.</p>
          </div>
        </div>
        <aside className="ps-social-aside">
          {!!remote.data?.incoming.length && (
            <section>
              <SectionTitle>Friend requests</SectionTitle>
              <div className="ps-ledger re-panel">
                {remote.data.incoming.map((request) => (
                  <div className="ps-request" key={request.id}>
                    <button className="ps-person-link" onClick={() => openMember(request.from)}>
                      <Initials name={request.from.displayName} />
                      <strong>{request.from.displayName}</strong>
                    </button>
                    <div className="ps-request-actions">
                      <button
                        className="re-button-secondary"
                        disabled={operation.busy}
                        onClick={() => {
                          void run(`/api/friend-requests/${request.id}/respond`, { accept: false });
                        }}
                      >
                        Decline
                      </button>
                      <button
                        className="re-button"
                        disabled={operation.busy}
                        onClick={() => {
                          void run(`/api/friend-requests/${request.id}/respond`, { accept: true });
                        }}
                      >
                        Accept
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
          {!!remote.data?.invites.length && (
            <section>
              <SectionTitle>Table invitations</SectionTitle>
              <div className="ps-ledger re-panel">
                {remote.data.invites.map((item) => (
                  <div className="ps-request" key={item.id}>
                    <div>
                      <strong>{item.tableName}</strong>
                      <p>From {item.from.displayName}</p>
                    </div>
                    <div className="ps-request-actions">
                      <button
                        className="re-button-secondary"
                        disabled={operation.busy}
                        onClick={() => {
                          void run(`/api/invites/${item.id}/respond`, { accept: false });
                        }}
                      >
                        Decline
                      </button>
                      <button
                        className="re-button"
                        disabled={operation.busy}
                        onClick={() => {
                          void operation.run(
                            () =>
                              api.request<TableSnapshot | null>(`/api/invites/${item.id}/respond`, {
                                method: "POST",
                                body: { accept: true },
                              }),
                            (table) => {
                              remote.refresh();
                              if (table) onOpen(table.id);
                            },
                          );
                        }}
                      >
                        Join
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
          {!!remote.data?.tournamentInvites?.length && (
            <section>
              <SectionTitle>Tournament invitations</SectionTitle>
              <div className="ps-ledger re-panel">
                {remote.data.tournamentInvites.map((event) => (
                  <button
                    className="ps-event-invite"
                    key={event.id}
                    onClick={() => onOpenTournament(event.id)}
                  >
                    <IconTrophy />
                    <span>
                      <strong>{event.name}</strong>
                      <small>
                        {event.entrants.length} of {event.size} players · to {event.target} · Free
                        entry
                      </small>
                      {event.scheduledStartAt && <small><ScheduledTime at={event.scheduledStartAt} /></small>}
                    </span>
                    <IconChevronRight />
                  </button>
                ))}
              </div>
            </section>
          )}
          {!!remote.data?.outgoing.length && (
            <section>
              <SectionTitle>Sent requests</SectionTitle>
              <div className="ps-ledger re-panel">
                {remote.data.outgoing.map((request) => (
                  <div className="ps-search-result" key={request.id}>
                    <div>
                      <strong>{request.to.displayName}</strong>
                      <p className="ps-muted">Awaiting a reply</p>
                    </div>
                    <button
                      className="re-button-secondary"
                      disabled={operation.busy}
                      aria-label={`Cancel request to ${request.to.displayName}`}
                      onClick={() => {
                        void run(`/api/friends/${request.to.id}`, undefined, "DELETE");
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>
      {invitationSheet}
    </section>
  );
}

function InvitePlayer({
  api,
  me,
  member,
  onClose,
  onSent,
}: {
  api: ClubApi;
  me: Me;
  member: Member;
  onClose: () => void;
  onSent: (name: string) => void;
}) {
  const load = useCallback(
    (signal: AbortSignal) =>
      api.request<{ tables: TableSummary[] }>("/api/tables?view=mine", { signal }),
    [api],
  );
  const remote = useRemote(load);
  const [tableId, setTableId] = useState("");
  const operation = useRetryableAction();
  const tables =
    remote.data?.tables.filter(
      (table) => table.hostId === me.member.id && table.status === "waiting" && !table.players.opp,
    ) ?? [];
  const selected = tableId || tables[0]?.id || "";
  return (
    <ClubDialog title={`Invite ${member.displayName}`} onClose={onClose}>
      <div className="ps-invite club-form">
        <p>Save them the other seat at your table.</p>
        <ErrorNotice
          message={operation.error ?? remote.error}
          onRetry={
            operation.error
              ? operation.canRetry
                ? () => {
                    void operation.retry();
                  }
                : undefined
              : remote.refresh
          }
        />
        {remote.loading && !remote.data ? (
          <p role="status">Finding your open tables…</p>
        ) : tables.length ? (
          <>
            <label>
              Choose a table
              <select
                value={selected}
                onChange={(event) => {
                  setTableId(event.target.value);
                  operation.clear();
                }}
              >
                {tables.map((table) => (
                  <option key={table.id} value={table.id}>
                    {table.name} · to {table.target}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="re-button"
              disabled={operation.busy || !selected}
              onClick={() => {
                void operation.run(
                  () =>
                    api.request(`/api/tables/${encodeURIComponent(selected)}/invites`, {
                      method: "POST",
                      body: { memberId: member.id },
                    }),
                  () => onSent(member.displayName),
                );
              }}
            >
              <IconSend />
              Send invitation
            </button>
          </>
        ) : (
          <Empty title="Save a seat first">
            Open a table in Tables, then come back to invite {member.displayName}.
          </Empty>
        )}
      </div>
    </ClubDialog>
  );
}

export function Profile({
  api,
  me,
  onChange,
  onSignOut,
  onMembership,
}: {
  api: ClubApi;
  me: Me;
  onChange: (me: Me) => void;
  onSignOut: () => void;
  onMembership?: () => void;
}) {
  const [section, setSection] = useState<"overview" | "notebook" | "settings" | "history">("overview");
  useEffect(() => {
    if (section === "overview") return;
    const back = (event: Event) => {
      if (event.defaultPrevented || document.querySelector("dialog[open]")) return;
      if (section === "notebook" && document.querySelector(".notebook-decision, .notebook-review"))
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setSection("overview");
    };
    window.addEventListener("table121:back", back, true);
    return () => window.removeEventListener("table121:back", back, true);
  }, [section]);
  if (section === "notebook" || section === "history")
    return (
      <section className="re-page ps-page ps-notebook-page">
        <button className="ps-back" onClick={() => setSection("overview")}>
          <IconChevronLeft />
          Your seat
        </button>
        {section === "notebook" ? <CoachNotebook api={api} me={me} onMembership={onMembership} />
          : <MatchHistory key={me.member.id + me.membership.tier} api={api} />}
      </section>
    );
  return (
    <section className="re-page ps-page ps-own-profile">
      <header className="re-header">
        <h1 className="re-title">Your seat</h1>
        {onMembership && (
          <button className="re-button-secondary" onClick={onMembership}>
            Membership
            <IconChevronRight />
          </button>
        )}
      </header>
      <Identity member={me.member} heading membership={me.membership.tier} />
      <div className="ps-profile-tabs" role="group" aria-label="Your profile view">
        <button aria-pressed={section === "overview"} onClick={() => setSection("overview")}>
          <IconUser />
          Overview
        </button>
        <button aria-pressed={section === "settings"} onClick={() => setSection("settings")}>
          <IconSliders />
          Settings
        </button>
      </div>
      {section === "overview" ? (
        <>
          <button
            className="ps-membership-link re-panel ps-notebook-link"
            onClick={() => setSection("notebook")}
          >
            <div>
              <strong>Coaching notebook</strong>
              <span>Revisit decisions and keep your own notes.</span>
            </div>
            <IconChevronRight />
          </button>
          <ProfileData api={api} memberId={me.member.id} />
          <button className="re-button-secondary" onClick={() => setSection("history")}>
            Full match history <IconChevronRight />
          </button>
          {onMembership && (
            <button className="ps-membership-link re-panel" onClick={onMembership}>
              <div>
                <strong>Make more of your membership</strong>
                <span>Explore what’s planned for the club.</span>
              </div>
              <IconChevronRight />
            </button>
          )}
        </>
      ) : (
        <div className="ps-settings-pane">
          <LocalServerSettings />
          <AccountSettings api={api} me={me} onChange={onChange} onSignOut={onSignOut} onHistory={() => setSection("history")} />
        </div>
      )}
    </section>
  );
}
