import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import type { Me, SocialSnapshot, TableSummary } from "../../shared/protocol";
import {
  IconLodge,
  IconTables,
  IconTrophy,
  IconFriends,
  IconUser,
  IconChevronRight,
} from "../fireside/icons";
import { configureFeedback, sounds } from "../fireside/audio";
import { useNotificationSound } from "../fireside/useNotificationSound";
import cabin from "../assets/fireside/cabin.webp";
import { ClubApi, failureMessage } from "./api";
import { onlineConfig, useSession } from "./session";
import { Empty, ErrorNotice, Initials, useRemote } from "./ui";
import { TableList, TableRow } from "./screens";
import { OnlineTable } from "./OnlineTable";
import { Friends, Profile } from "./PlayerScreens";
import { Tournaments } from "./TournamentScreens";
import { ScheduledTime } from "./TournamentSchedule";
import { MembershipScreen } from "./MembershipScreen";
import { AppDownloadPage, AppDownloadTeaser } from "./AppDownloads";
import { LocalServerSettings } from "./LocalServerSettings";

type Tab = "lodge" | "tables" | "tournaments" | "friends" | "profile";
const tabs = [
  ["lodge", "Lodge", IconLodge],
  ["tables", "Tables", IconTables],
  ["tournaments", "Tourneys", IconTrophy],
  ["friends", "Friends", IconFriends],
  ["profile", "You", IconUser],
] as const;
function savedTable() {
  try {
    return sessionStorage.getItem("table121.online.table");
  } catch {
    return null;
  }
}

export function MvpApp({ onPractice }: { onPractice: () => void }) {
  if (window.location.pathname === "/download") return <AppDownloadPage />;
  if (window.location.pathname === "/membership")
    return (
      <main className="club-app">
        <MembershipScreen onClose={() => window.location.assign("/download")} />
      </main>
    );
  return <Clubhouse onPractice={onPractice} />;
}
function InvitationSounds({ api, memberId }: { api: ClubApi; memberId: string }) {
  const load = useCallback(
    (signal: AbortSignal) => api.request<SocialSnapshot>("/api/social", { signal }),
    [api],
  );
  const remote = useRemote(load, 15000);
  const ids = useMemo(
    () =>
      remote.data
        ? [
            ...remote.data.invites.map((invite) => `invite:${invite.id}`),
            ...remote.data.incoming.map((request) => `friend:${request.id}`),
            ...(remote.data.tournamentInvites ?? []).map((invite) => `tournament:${invite.id}`),
          ]
        : undefined,
    [remote.data],
  );
  useNotificationSound(`online-invites:${memberId}`, ids, !remote.error);
  return null;
}
function Clubhouse({ onPractice }: { onPractice: () => void }) {
  const session = useSession();
  const [expired, setExpired] = useState(false);
  const api = useMemo(
    () => new ClubApi(onlineConfig.apiUrl, session.token, fetch, () => setExpired(true)),
    [session.token],
  );
  const loadMe = useCallback(
    (signal: AbortSignal) =>
      session.authenticated ? api.request<Me>("/api/me", { signal }) : Promise.resolve(null),
    [api, session.authenticated],
  );
  const remote = useRemote(loadMe, 20000);
  const [tab, setTab] = useState<Tab>("lodge");
  const [membership, setMembership] = useState(false);
  const [tournamentId, setTournamentId] = useState<string | null>(null);
  const [table, setTable] = useState<string | null>(savedTable);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [devName, setDevName] = useState("");
  const navigate = (next: Tab) => {
    setMembership(false);
    setTournamentId(null);
    setTab(next);
  };
  const openTournament = (id: string) => {
    setTournamentId(id);
    setTab("tournaments");
  };
  useEffect(() => {
    setExpired(false);
  }, [session.token]);
  const openTable = (id: string | null) => {
    setTable(id);
    try {
      if (id) sessionStorage.setItem("table121.online.table", id);
      else sessionStorage.removeItem("table121.online.table");
    } catch {
      /* Navigation still works without storage. */
    }
  };
  const signIn = async (signup = false) => {
    setBusy(true);
    setError(null);
    try {
      await session.signIn(signup);
    } catch (failure) {
      setError(failureMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  const signOut = async () => {
    setError(null);
    try {
      await session.signOut();
      setMembership(false);
      openTable(null);
      setTab("lodge");
    } catch (failure) {
      setError(failureMessage(failure));
    }
  };
  useLayoutEffect(() => {
    if (remote.data) configureFeedback(remote.data.settings);
  }, [remote.data?.settings.sound, remote.data?.settings.haptics]);
  useEffect(() => {
    const back = (event: Event) => {
      if (event.defaultPrevented) return;
      if (membership) {
        event.preventDefault();
        setMembership(false);
      } else if (table) {
        event.preventDefault();
        openTable(null);
      } else if (tab !== "lodge") {
        event.preventDefault();
        setTab("lodge");
      }
    };
    window.addEventListener("table121:back", back);
    return () => window.removeEventListener("table121:back", back);
  }, [table, tab, membership]);
  if (!session.authenticated)
    return (
      <main
        className="club-app club-welcome"
        onPointerDown={sounds.unlock}
        onKeyDown={sounds.unlock}
      >
        <div className="club-welcome-picture" style={{ backgroundImage: `url(${cabin})` }}>
          <div>
            <span className="club-eyebrow">The fireside lodge</span>
            <h1>
              Table<span>121</span>
            </h1>
            <p>Good cards. Better company.</p>
          </div>
        </div>
        <div className="club-welcome-copy">
          <span className="club-eyebrow">Pull up a chair</span>
          <h2>
            A place to play.
            <br />
            People to play with.
          </h2>
          <p>
            Traditional cribbage, a wooden board, and a familiar seat at the clubhouse. Play a
            friend or gather for a free tournament.
          </p>
          <AppDownloadTeaser />
          <ErrorNotice message={error ?? session.error} />
          {session.development ? (
            <form
              className="club-form"
              onSubmit={(event) => {
                event.preventDefault();
                session.setDevelopmentUser?.(devName);
              }}
            >
              <label>
                Local test player
                <input
                  value={devName}
                  onChange={(event) => setDevName(event.target.value)}
                  placeholder="alice"
                  pattern="(?:[a-zA-Z0-9_]|-){1,40}"
                  maxLength={40}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                />
              </label>
              <button className="fs-btn">Enter local clubhouse</button>
              <p className="club-muted">
                For this local test only. Choose a different name on each phone. Reuse your name to
                return to your saved games.
              </p>
            </form>
          ) : onlineConfig.ready ? (
            <div className="club-welcome-actions">
              <button
                className="fs-btn"
                disabled={busy || session.loading}
                onClick={() => {
                  void signIn(true);
                }}
              >
                Become a member · Free
              </button>
              <button
                className="club-text-button"
                disabled={busy || session.loading}
                onClick={() => {
                  void signIn();
                }}
              >
                Already a member? Sign in
              </button>
              <small>
                Email and password sign-in, account recovery, and verification open securely in your
                browser.
              </small>
            </div>
          ) : (
            <div className="club-setup">
              <h3>
                {onlineConfig.localNative
                  ? "Connect to your local clubhouse"
                  : "The online clubhouse is being prepared"}
              </h3>
              <p>
                {onlineConfig.localNative
                  ? "Choose Local server below and enter the address shown on your computer. You can also play a full game against the lodge bot offline."
                  : "Accounts and live tables will open when this build is connected to the clubhouse service. You can play a full game against the lodge bot now."}
              </p>
            </div>
          )}
          <button className="club-practice-link" onClick={onPractice}>
            Play offline practice <IconChevronRight />
          </button>
          <LocalServerSettings />
        </div>
      </main>
    );
  if (!remote.data)
    return (
      <main className="club-app">
        <section className="club-page club-loading">
          <span className="club-eyebrow">Table 121</span>
          <h1>{remote.error ? "Unable to open the clubhouse" : "Opening the clubhouse…"}</h1>
          <ErrorNotice message={remote.error} onRetry={remote.refresh} />
          {remote.error && (
            <button
              className="fs-btn"
              onClick={() => {
                void signIn();
              }}
            >
              Sign in again
            </button>
          )}
          <button className="club-text-button" onClick={onPractice}>
            Play offline practice
          </button>
          <LocalServerSettings />
        </section>
      </main>
    );
  const me = remote.data;
  const showNavigation = !table && !membership;
  const reimaginedPage = membership || (!table && ["friends", "profile", "tournaments"].includes(tab));
  return (
    <main
      className="club-app"
      data-navigation={showNavigation}
      onPointerDown={sounds.unlock}
      onKeyDown={sounds.unlock}
      data-felt={me.settings.felt}
    >
      <InvitationSounds key={me.member.id} api={api} memberId={me.member.id} />
      <div
        data-reimagined={reimaginedPage}
        className={`club-content ${table ? "has-table" : ""} ${membership ? "has-membership" : ""}`}
      >
        {expired && (
          <div className="club-session-expired" role="alert">
            <span>Sign in again to return to your saved game.</span>
            <button
              className="fs-btn"
              disabled={busy}
              onClick={() => {
                void signIn();
              }}
            >
              Sign in
            </button>
          </div>
        )}
        <ErrorNotice message={error} />
        {membership ? (
          <MembershipScreen currentTier={me.membership.tier} onClose={() => setMembership(false)} />
        ) : table ? (
          <OnlineTable
            key={table}
            id={table}
            api={api}
            me={me}
            onBack={() => openTable(null)}
            onProfileChange={remote.refresh}
          />
        ) : tab === "tables" ? (
          <TableList api={api} defaultSpectators={me.settings.allowWatch} onOpen={openTable} />
        ) : tab === "friends" ? (
          <Friends
            api={api}
            me={me}
            onOpen={openTable}
            onProfileChange={remote.refresh}
            onOpenTournament={openTournament}
            onMembership={() => setMembership(true)}
          />
        ) : tab === "profile" ? (
          <Profile
            key={me.member.id}
            api={api}
            me={me}
            onChange={remote.setData}
            onMembership={() => setMembership(true)}
            onSignOut={() => {
              void signOut();
            }}
          />
        ) : tab === "tournaments" ? (
          <Tournaments
            key={tournamentId ?? "list"}
            api={api}
            me={me}
            onOpenTable={openTable}
            initialTournamentId={tournamentId}
            onMembership={() => setMembership(true)}
          />
        ) : (
          <Lodge
            api={api}
            me={me}
            onOpen={openTable}
            onTab={navigate}
            onPractice={onPractice}
            onOpenTournament={openTournament}
          />
        )}
      </div>
      {showNavigation && (
        <nav className="club-navigation" aria-label="Clubhouse">
          {tabs.map(([id, label, Icon]) => (
            <button
              key={id}
              aria-current={tab === id ? "page" : undefined}
              onClick={() => navigate(id)}
            >
              <Icon />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      )}
      {session.development && !table && <span className="club-dev-marker">Local development</span>}
    </main>
  );
}

function Lodge({
  api,
  me,
  onOpen,
  onTab,
  onPractice,
  onOpenTournament,
}: {
  api: ClubApi;
  me: Me;
  onOpen: (id: string) => void;
  onTab: (tab: Tab) => void;
  onPractice: () => void;
  onOpenTournament: (id: string) => void;
}) {
  const load = useCallback(
    async (signal: AbortSignal) => {
      const [tables, social] = await Promise.all([
        api.request<{ tables: TableSummary[] }>("/api/tables?view=mine", { signal }),
        api.request<SocialSnapshot>("/api/social", { signal }),
      ]);
      return { tables: tables.tables, social };
    },
    [api],
  );
  const remote = useRemote(load);
  const active =
    remote.data?.tables.filter(
      (table) => table.status === "playing" || table.status === "waiting",
    ) ?? [];
  const invitationCount = remote.data
    ? remote.data.social.incoming.length +
      remote.data.social.invites.length +
      (remote.data.social.tournamentInvites?.length ?? 0)
    : 0;
  return (
    <section className="club-lodge">
      <header className="club-lodge-header">
        <div>
          <span className="club-eyebrow">The fireside lodge</span>
          <h1>
            Table<span>121</span>
          </h1>
        </div>
        <button
          className="club-member-identity"
          aria-label="Your profile"
          onClick={() => onTab("profile")}
        >
          <Initials name={me.member.displayName} />
        </button>
      </header>
      <div className="club-lodge-hero" style={{ backgroundImage: `url(${cabin})` }}>
        <div>
          <span className="club-eyebrow">Welcome back, {me.member.displayName}</span>
          <h2>
            The fire’s on.
            <br />
            Your seat is waiting.
          </h2>
          <button className="fs-btn" onClick={() => onTab("tables")}>
            Find a table <IconChevronRight />
          </button>
        </div>
      </div>
      <div className="club-lodge-body">
        <AppDownloadTeaser />
        <ErrorNotice message={remote.error} onRetry={remote.refresh} />
        {invitationCount > 0 && (
          <button className="club-invitation" onClick={() => onTab("friends")}>
            You have {invitationCount} invitation
            {invitationCount === 1 ? "" : "s"} waiting <IconChevronRight />
          </button>
        )}
        {!!remote.data?.social.tournamentInvites?.length && (
          <>
            <h2>Tournament invitations</h2>
            <div className="club-list">
              {remote.data.social.tournamentInvites.map((event) => (
                <button
                  className="club-table-row"
                  key={event.id}
                  onClick={() => onOpenTournament(event.id)}
                >
                  <div>
                    <h3>{event.name}</h3>
                    <p>
                      {event.entrants.length} of {event.size} players · Free entry
                    </p>
                    {event.scheduledStartAt && <p><ScheduledTime at={event.scheduledStartAt} /></p>}
                  </div>
                  <IconChevronRight />
                </button>
              ))}
            </div>
          </>
        )}
        <div className="club-section-title">
          <h2>Your tables</h2>
          <button className="club-text-button" onClick={() => onTab("tables")}>
            View all
          </button>
        </div>
        <div className="club-list">
          {active.slice(0, 3).map((table) => (
            <TableRow key={table.id} table={table} onOpen={() => onOpen(table.id)} />
          ))}
        </div>
        {remote.data && !active.length && (
          <Empty title="A fresh deck awaits">Open a table, invite a friend, and settle in.</Empty>
        )}
        <div className="club-lodge-links">
          <button onClick={() => onTab("tournaments")}>
            <IconTrophy />
            <div>
              <h3>A friendly tournament</h3>
              <p>Free entry · Four or eight players</p>
            </div>
            <IconChevronRight />
          </button>
          <button onClick={onPractice}>
            <IconTables />
            <div>
              <h3>A quiet practice game</h3>
              <p>Play the lodge bot · Works offline</p>
            </div>
            <IconChevronRight />
          </button>
        </div>
      </div>
    </section>
  );
}
