import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { MEMBERSHIP_PLANS, type MembershipPlanTier } from "../../shared/membership-plans";
import { secondaryHandle } from "../member-labels";
import type {
  Me,
  Member,
  MemberProfile,
  SocialSnapshot,
  CreateTableInput,
  TableSnapshot,
} from "../../shared/protocol";
import {
  IconChair,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconEye,
  IconFriends,
  IconFlame,
  IconMoon,
  IconHistory,
  IconHourglass,
  IconSend,
  IconShield,
  IconSliders,
  IconTrophy,
} from "../fireside/icons";
import { AppBar, Avatar, memberPortrait, RowList, SectionTitle as LodgeHeading, TextAction } from "../fireside/ui";
import { FriendRow } from "../fireside/screens/FriendRow";
import { ProfileCard, ProfileStats, ProfileTabs } from "../fireside/screens/ProfileCard";
import { CareerPanel } from "../fireside/CareerPanel";
import { availableFinish } from "../../shared/career";
import { ApiFailure, ClubApi, requestId } from "./api";
import { ConnectedInbox } from "./ConnectedInbox";
import { FindMemberSheet } from "./FindMemberSheet";
import { FindPlayersButton } from "../fireside/screens/FindPlayers";
import { AccountSettings } from "./screens";
import { MatchArchive } from "../fireside/MatchArchive";
import { MatchHistoryRow, type ArchiveEntry } from "../fireside/MatchHistoryRow";
import { ClubDialog, Empty, ErrorNotice, useRemote } from "./ui";
import { useRetryableAction } from "./useRetryableAction";
import { CoachNotebook } from "./CoachNotebook";
import { LocalServerSettings } from "./LocalServerSettings";
import { GameHomeShortcut } from "../GameHomeShortcut";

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

function Identity({
  member,
  heading = false,
  membership = "free",
}: {
  member: Member;
  heading?: boolean;
  membership?: MembershipPlanTier;
}) {
  const handle = secondaryHandle(member);
  return (
    <div className="ps-identity">
      <Avatar person={memberPortrait(member)} size={58} />
      <div className="ps-identity-copy">
        {heading ? <h2>{member.displayName}</h2> : <strong>{member.displayName}</strong>}
        <div className="ps-identity-meta">
          <MembershipBadge tier={membership} />
          {handle && <span>{handle}</span>}
          <span className="ps-presence">{member.online ? "Online" : "Offline"}</span>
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

type OpenArchive = (entry: ArchiveEntry | 'all') => void;

function PlayerOverview({ profile, onHistory }: { profile: MemberProfile; onHistory?: OpenArchive }) {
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
        {profile.relationship !== "self" && <><div className="ps-record">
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
          {stats.played} completed online {stats.played === 1 ? "game" : "games"}.
        </p></>}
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
        <SectionTitle icon={<IconHistory />} aside={onHistory && <TextAction onClick={() => onHistory('all')}>Match history</TextAction>}>Recent matches</SectionTitle>
        <div className="ps-ledger re-panel">
          {profile.recentMatches.length ? (
            profile.recentMatches.slice(0, 5).map(record => {
              const entry = { record, opponentName: record.opponent.displayName };
              return <MatchHistoryRow key={record.id} {...entry} onOpen={onHistory && (() => onHistory(entry))} />;
            })
          ) : (
            <div className="ps-inline-empty">
              <IconHistory />
              <p>No completed matches to show yet.</p>
            </div>
          )}
        </div>
      </section>
      <section className="ps-sportsmanship">
        <SectionTitle icon={<IconShield />}>Sportsmanship</SectionTitle>
        <p className="ps-feedback re-panel">Opponent feedback isn’t available yet.</p>
      </section>
    </div>
  );
}

function ProfileData({
  api,
  memberId,
  children,
  onHistory,
}: {
  api: ClubApi;
  memberId: string;
  children?: (profile: MemberProfile) => ReactNode;
  onHistory?: OpenArchive;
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
          <PlayerOverview profile={remote.data} onHistory={remote.data.relationship === 'self' ? onHistory : undefined} />
        </>
      )}
    </>
  );
}

type FriendsProps = {
  initialMember?: Member | null;
  api: ClubApi;
  me: Me;
  onOpen: (id: string) => void;
  onProfileChange: () => void;
  onOpenTournament: (id: string) => void;
  onMembership?: () => void;
};

export function Friends({ api, me, initialMember, onOpen, onProfileChange, onOpenTournament }: FriendsProps) {
  const load = useCallback(
    (signal: AbortSignal) => api.request<SocialSnapshot>("/api/social", { signal }),
    [api],
  );
  const remote = useRemote(load);
  const operation = useRetryableAction();
  const [finding, setFinding] = useState(false);
  const [member, setMember] = useState<Member | null>(initialMember ?? null);
  const pendingInvite = useRef<{ memberId: string; body: CreateTableInput } | null>(null);
  const [safety, setSafety] = useState(false);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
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
  const invitePlayer = (person: Member) => {
    if (operation.busy) return;
    // Keep the same intent if the response was lost and the player taps Invite again.
    if (pendingInvite.current?.memberId !== person.id) {
      pendingInvite.current = {
        memberId: person.id,
        body: { requestId: requestId(), inviteeId: person.id, name: "", target: 121,
          visibility: "private", spectators: me.settings.allowWatch },
      };
    }
    const { body } = pendingInvite.current;
    void operation.run(
      () => api.request<TableSnapshot>("/api/tables", { method: "POST", body }),
      table => {
        pendingInvite.current = null;
        if (!table.pendingInviteeIds?.includes(person.id) && !(table.status === "playing" && table.players.opp?.id === person.id))
          throw new ApiFailure(409, "INVITE_UNAVAILABLE", "This invitation is no longer open. Tap Invite to send a new one.");
        onOpen(table.id);
      },
    );
  };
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
                <button className="re-button" disabled={operation.busy} onClick={() => invitePlayer(member)}>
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
                {member.displayName} <span className="ps-muted">{secondaryHandle(member)}</span>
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
      </section>
    );
  const activity = remote.data;
  const hasActivity = Boolean(activity && (
    activity.incoming.length || activity.outgoing.length ||
    activity.invites.length || activity.tournamentInvites?.length
  ));
  return (
    <section className="re-page ps-page ps-friends-page fs-club-page">
      <AppBar title="Friends" />
      <FindPlayersButton handlesOnly onClick={() => setFinding(true)} />
      {finding && <FindMemberSheet api={api} memberId={me.member.id} blocked={me.blockedMemberIds} social={remote.data}
        onClose={() => setFinding(false)} onSent={() => { remote.refresh(); onProfileChange(); }}
        onProfile={person => { setFinding(false); openMember(person); }} />}
      <ErrorNotice message={operation.error ?? remote.error} onRetry={retry} />
      {notice && (
        <p className="club-notice" role="status">
          {notice}
        </p>
      )}
      <div className="ps-friends-columns" data-activity={hasActivity}>
        <div>
          <section>
            {[
              { title: "Online", icon: IconFlame, people: remote.data?.friends.filter(person => person.online) ?? [] },
              { title: "Offline", icon: IconMoon, people: remote.data?.friends.filter(person => !person.online) ?? [] },
            ].filter(group => group.people.length).map(group => <div key={group.title}>
              <LodgeHeading icon={group.icon}>{group.title} · {group.people.length}</LodgeHeading>
              <RowList>
                {group.people.map(person => <FriendRow key={person.id} person={memberPortrait(person)}
                  presence={person.online ? "online" : "offline"} onProfile={() => openMember(person)}
                  detail={<span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ivory/65">
                    {secondaryHandle(person)}
                    {person.skill?.value != null && <SkillToken value={person.skill.value} status={person.skill.status} showStatus={false} />}
                    {person.membershipTier && person.membershipTier !== "free" && <MembershipBadge tier={person.membershipTier} />}
                  </span>}
                  action={<button type="button" className="fs-btn fs-btn-sm" disabled={operation.busy}
                    aria-label={`Invite ${person.displayName} to play`} onClick={() => invitePlayer(person)}>
                    <IconSend className="size-3.5" />Invite
                  </button>} />)}
              </RowList>
            </div>)}
            {remote.loading && !remote.data && (
              <p className="ps-loading" role="status">
                Finding your circle…
              </p>
            )}
            {remote.data && !remote.data.friends.length && (
              <Empty title="No friends yet">
                Search for a friend’s handle to send a request.
              </Empty>
            )}
          </section>
          {remote.data?.friends.some(person => person.skill?.value != null) && <div className="ps-skill-legend re-panel" aria-label="Skill rating legend">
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
          </div>}
        </div>
        <aside className="ps-social-aside">
          {activity && <ConnectedInbox api={api} social={activity} showEmpty={false}
            onRefresh={() => { remote.refresh(); onProfileChange(); }} onOpenMember={openMember}
            onOpenTable={onOpen} onOpenTournament={onOpenTournament} />}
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
    </section>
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
  const [section, setSection] = useState<"overview" | "notebook" | "settings">("overview");
  const [archive, setArchive] = useState<ArchiveEntry | 'all' | null>(null);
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
  if (section === "notebook")
    return (
      <section className="re-page ps-page ps-notebook-page">
        <button className="ps-back" onClick={() => setSection("overview")}>
          <IconChevronLeft />
          Your seat
        </button>
        <CoachNotebook api={api} me={me} onMembership={onMembership} />
      </section>
    );
  return (
    <section className="re-page ps-page ps-own-profile fs-club-page" data-profile-view={section}>
      <AppBar title="Profile" right={onMembership && (
        <button className="fs-btn fs-btn-sm fs-btn-ghost" onClick={onMembership}>Membership</button>
      )} />
      <ProfileCard person={memberPortrait(me.member)} detail={secondaryHandle(me.member)}
        online={me.member.online} badge={<MembershipBadge tier={me.membership.tier} />} />
      <ProfileTabs value={section} onChange={setSection} />
      {section === "overview" ? (
        <>
          <ProfileStats stats={me.stats} />
          <CareerPanel xp={me.careerXp ?? 0} bestHand={me.bestHand} finish={availableFinish(me.settings.boardFinish, me.careerXp)}
            onChoose={async boardFinish => onChange(await api.request<Me>("/api/me", { method: "PATCH", body: { settings: { boardFinish } } }))} />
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
          <ProfileData api={api} memberId={me.member.id} onHistory={setArchive} />

        </>
      ) : (
        <div className="ps-settings-pane">
          <AccountSettings api={api} me={me} onChange={onChange} onSignOut={onSignOut} onHistory={() => setArchive('all')} />
          <GameHomeShortcut game="cribbage" />
          <LocalServerSettings />
        </div>
      )}
      {archive && <MatchArchive key={me.member.id + me.membership.tier} api={api}
        initialMatch={archive === 'all' ? undefined : archive} onClose={() => setArchive(null)} />}
    </section>
  );
}
