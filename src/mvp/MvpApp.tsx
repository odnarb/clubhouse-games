import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Me, Member, SocialSnapshot, TournamentAssignments, TournamentSeat } from "../../shared/protocol";
import { useTournamentSeat } from "../useTournamentSeat";
import { useClubActivity } from "./club-alerts";
import { configureFeedback } from "../fireside/audio";
import { FiresideShell } from "../fireside/FiresideShell";
import { IconFriends, IconLodge, IconTables, IconTrophy, IconUser } from "../fireside/icons";
import type { TableReturnAction } from "../fireside/table/panels";
import { useClubhouseFelt, useDeviceTheme } from "../display-settings";
import { memberTheme } from "../fireside/device-theme";
import { useNotificationSound } from "../fireside/useNotificationSound";
import type { Tab } from "../online/world";
import { ClubApi, failureMessage } from "./api";
import { availableFinish } from "../../shared/career";
import { BoardFinishContext } from "../fireside/board-finishes";
import { HiddenMemberContext } from "../fireside/ui";
import { onlineConfig, useSession } from "./session";
import { ErrorNotice, useRemote } from "./ui";
import { TableList, type TableLaunch, type TableView } from "./screens";
import { OnlineTable } from "./OnlineTable";
import { Friends, Profile } from "./PlayerScreens";
import { Tournaments } from "./TournamentScreens";
import { MembershipScreen } from "./MembershipScreen";
import { AppDownloadPage } from "./AppDownloads";
import { ConnectedLodge } from "./ConnectedLodge";
import { LodgeEntry } from "./LodgeEntry";
import { PlayerIdentityForm } from "./PlayerIdentityForm";
import { GameSwitch } from "../GameSwitch";
import { TableLinkPreview } from "./TableLinkEntry";
import type { TableLink } from "./table-link";

const tableReturnActions: Record<Tab, TableReturnAction> = {
  lodge: { label: "Back to the lodge", icon: <IconLodge /> },
  tables: { label: "Back to tables", icon: <IconTables /> },
  tourneys: { label: "Back to tournaments", icon: <IconTrophy /> },
  friends: { label: "Back to friends", icon: <IconFriends /> },
  you: { label: "Back to your profile", icon: <IconUser /> },
};
function savedTable() {
  try {
    return sessionStorage.getItem("table121.online.table");
  } catch {
    return null;
  }
}
function savedBracket() {
  try {
    return savedTable() ? sessionStorage.getItem("table121.online.bracket") : null;
  } catch {
    return null;
  }
}

// The browser sign-in flow reloads the app before the member reaches their table.
const launchKey = "table121.afterSignIn";
function savedLaunch(): TableLaunch | null {
  try {
    const value = sessionStorage.getItem(launchKey);
    return value === "quick" || value === "create" ? value : null;
  } catch {
    return null;
  }
}
function rememberLaunch(action: TableLaunch | null) {
  try {
    if (action) sessionStorage.setItem(launchKey, action);
    else sessionStorage.removeItem(launchKey);
  } catch {
    // In-session navigation still works when this storage is unavailable.
  }
}
type InvitationProps = { invitation: TableLink | null; onInvitationClose: () => void };
export function MvpApp(props: InvitationProps) {
  if (window.location.pathname === "/download") return <AppDownloadPage />;
  if (window.location.pathname === "/membership")
    return (
      <main className="club-app">
        <MembershipScreen onClose={() => window.location.assign("/download")} />
      </main>
    );
  return <Clubhouse {...props} />;
}
function useClubSocial(api: ClubApi, memberId?: string) {
  const load = useCallback(
    (signal: AbortSignal) => api.request<SocialSnapshot>("/api/social", { signal }),
    [api],
  );
  const remote = useRemote(memberId ? load : null, 15000);
  const ids = useMemo(
    () =>
      remote.data
        ? [
            ...remote.data.invites.map((invite) => `invite:${invite.id}:${invite.offerId ?? invite.createdAt}`),
            ...remote.data.incoming.map((request) => `friend:${request.id}`),
            ...(remote.data.tournamentInvites ?? []).map((invite) => `tournament:${invite.id}`),
          ]
        : undefined,
    [remote.data],
  );
  useNotificationSound(`online-invites:${memberId}`, ids, !remote.error);
  return remote;
}
function Clubhouse({ invitation, onInvitationClose }: InvitationProps) {
  const session = useSession();
  const getTheme = useDeviceTheme()?.getTheme;
  const [expired, setExpired] = useState(false);
  const api = useMemo(
    () => new ClubApi(onlineConfig.apiUrl, session.token, fetch, () => setExpired(true)),
    [session.token],
  );
  const loadMe = useCallback(
    async (signal: AbortSignal) => {
      if (!session.authenticated) return null;
      const account = await api.request<Me>("/api/me", { signal });
      const cached = getTheme?.();
      if (!cached?.chosen) return account;
      const pending = memberTheme(cached, account.settings.felt, account.membership.tier, account.member.id);
      if (!pending.chosen) return account;
      try {
        return await api.request<Me>("/api/me", { method: "PATCH", body: { settings: { felt: pending.felt } }, signal });
      } catch (error) {
        if (signal.aborted) throw error;
        return account; // Keep the offline selection and retry on the next account refresh.
      }
    },
    [api, session.authenticated, getTheme],
  );
  const remote = useRemote(loadMe, 20000);
  const [launch, setLaunch] = useState<TableLaunch | null>(savedLaunch);
  const [tab, setTab] = useState<Tab>(() => savedBracket() ? "tourneys" : launch ? "tables" : "lodge");
  const [tableView, setTableView] = useState<TableView>("public");
  const [membership, setMembership] = useState(false);
  const [tournamentId, setTournamentId] = useState<string | null>(savedBracket);
  const [table, setTable] = useState<string | null>(savedTable);
  const [watchOnly, setWatchOnly] = useState(() => {
    try { return !!savedTable() && sessionStorage.getItem("table121.online.watch") === savedTable(); }
    catch { return false; }
  });
  const [watchedTable, setWatchedTable] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [friend, setFriend] = useState<Member | null>(null);
  const social = useClubSocial(api, remote.data?.needsHandle ? undefined : remote.data?.member.id);
  const clearLaunch = useCallback(() => {
    setLaunch(null);
    rememberLaunch(null);
  }, []);
  const navigate = (next: Tab, view?: TableView) => {
    clearLaunch();
    if (view) setTableView(view);
    setMembership(false);
    setTournamentId(null);
    setFriend(null);
    setTab(next);
  };
  const openTournament = (id: string) => {
    setTournamentId(id);
    setTab("tourneys");
  };
  useEffect(() => {
    setExpired(false);
  }, [session.token]);
  const openTable = useCallback((id: string | null, bracketId?: string, watch = false) => {
    setWatchedTable(null);
    setWatchOnly(watch);
    setTable(id);
    try {
      if (id && watch) sessionStorage.setItem("table121.online.watch", id);
      else sessionStorage.removeItem("table121.online.watch");
      if (id) sessionStorage.setItem("table121.online.table", id);
      else sessionStorage.removeItem("table121.online.table");
      if (bracketId) sessionStorage.setItem("table121.online.bracket", bracketId);
      else sessionStorage.removeItem("table121.online.bracket");
    } catch {
      /* Navigation still works without storage. */
    }
  }, []);
  const memberId = remote.data?.needsHandle || expired || !session.authenticated ? null : remote.data?.member.id;
  const [inboxArrival, setInboxArrival] = useState(0);
  useClubActivity(api, memberId ?? null, session.token, notice => {
    if (notice.kind === "turn" || notice.kind === "ping") {
      navigate("tables"); openTable(notice.target); return;
    }
    openTable(null);
    if (["tournament-invite", "upcoming", "friend-host"].includes(notice.kind)) {
      navigate("tourneys"); openTournament(notice.target);
    } else {
      social.refresh();
      navigate("lodge"); setInboxArrival(n => n + 1);
    }
  });
  const [awaitingMatch, setAwaitingMatch] = useState(false);
  const loadSeats = useCallback((signal: AbortSignal) =>
    api.request<TournamentAssignments>("/api/me/tournament-seats", { signal }), [api]);
  const occupiedTable = table === watchedTable ? null : table;
  const seats = useRemote(memberId && !occupiedTable ? loadSeats : null, awaitingMatch ? 4000 : 20000);
  useEffect(() => {
    if (seats.data) setAwaitingMatch(seats.data.hasActiveRegistration);
  }, [seats.data]);
  const enterTournamentSeat = useCallback((seat: TournamentSeat) => {
    clearLaunch();
    setMembership(false);
    setTab("tourneys");
    setTournamentId(seat.tournamentId);
    openTable(seat.tableId, seat.tournamentId);
  }, [clearLaunch, openTable]);
  useTournamentSeat(memberId && !invitation && !watchOnly ? `online:${onlineConfig.apiUrl}:${memberId}` : null,
    seats.error ? null : seats.data?.seats ?? null, occupiedTable, enterTournamentSeat);
  const signIn = async (signup = false) => {
    setBusy(true);
    setError(null);
    try {
      if (session.development && session.authenticated) {
        setExpired(false);
        remote.refresh();
      } else await session.signIn(signup);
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
      if (remote.data?.needsHandle) return;
      if (membership) {
        event.preventDefault();
        setMembership(false);
      } else if (table) {
        event.preventDefault();
        openTable(null);
      } else if (tab !== "lodge") {
        event.preventDefault();
        clearLaunch();
        setTab("lodge");
      }
    };
    window.addEventListener("table121:back", back);
    return () => window.removeEventListener("table121:back", back);
  }, [table, tab, membership, clearLaunch, remote.data?.needsHandle]);
  const me = remote.data;
  const felt = useClubhouseFelt(me, !session.loading && !session.authenticated);
  const loadingPlayer = session.loading || (session.authenticated && remote.loading && !remote.error);
  const opened = useRef(false);
  const opening = !me && loadingPlayer && !error && !session.error;
  useLayoutEffect(() => { if (!opening) opened.current = true; }, [opening]);
  // Keep the first-paint pegs visible until the initial club screen or its recovery action is ready.
  // A later profile retry leaves the controls on screen.
  if (!opened.current && opening) return null;
  const atTable = Boolean(me && !me.needsHandle && table);
  const atMembership = Boolean(me && !me.needsHandle && membership);
  const auxiliary = Boolean(
    me && (atMembership || (!atTable && ["friends", "you", "tourneys"].includes(tab))),
  );
  const navigationVisible = !me?.needsHandle && !atTable && !atMembership;
  const inbox = social.data
    ? social.data.invites.length +
      social.data.incoming.length +
      (social.data.tournamentInvites?.length ?? 0)
    : 0;
  return (
    <div className="connected-fireside">
      <HiddenMemberContext.Provider value={me?.settings.showOnline === false ? me.member.id : null}>
      <BoardFinishContext.Provider value={availableFinish(me?.settings.boardFinish, me?.careerXp)}>
      <FiresideShell
        felt={felt}
        tab={tab}
        onNavigate={navigationVisible ? navigate : undefined}
        badges={{ lodge: inbox, friends: social.data?.incoming.length ?? 0 }}
      >
        <main
          key={atTable ? table : atMembership ? "membership" : tab}
          data-screen={atTable ? "table" : atMembership ? "membership" : tab}
          data-reimagined={auxiliary}
          className={`club-content fs-scroll relative min-h-0 flex-1 ${atTable ? "has-table" : "fs-lodge fs-screen-in"} ${auxiliary ? "club-app" : ""} ${atMembership ? "has-membership" : ""}`}
        >
          {me && expired && (
            <div className="club-session-expired" role="alert">
              <span>Sign in again to return to your game.</span>
              <button className="fs-btn" disabled={busy} onClick={() => void signIn()}>
                Sign in
              </button>
            </div>
          )}
          {me && <ErrorNotice message={error} />}
          {!me ? (
            <LodgeEntry
              tab={tab}
              navigate={navigate}
              onRequestTable={(action) => {
                navigate("tables");
                openTable(null);
                setLaunch(action);
                rememberLaunch(action);
              }}
              loading={loadingPlayer}
              error={error ?? session.error ?? remote.error}
              onRetry={remote.refresh}
              onSignIn={(signup) => void signIn(signup)}
              onSignOut={() => void signOut()}
              busy={busy}
            />
          ) : me.needsHandle ? (
            <section className="club-account-entry mx-auto w-full max-w-xl px-5 py-5">
              <GameSwitch to="poker" />
              <PlayerIdentityForm key={me.member.id} setup api={api} me={me} onSave={updated => {
                remote.setData(current => current?.member.id === updated.member.id ? updated : current);
                remote.refresh();
              }} />
              <button type="button" className="club-text-button" onClick={() => void signOut()}>Sign out</button>
            </section>
          ) : membership ? (
            <MembershipScreen
              currentTier={me.membership.tier}
              onClose={() => setMembership(false)}
            />
          ) : table ? (
            <OnlineTable
              key={table + (watchOnly ? "-watch" : "-seat")}
              id={table}
              watchOnly={watchOnly}
              api={api}
              me={me}
              onBack={() => openTable(null)}
              onWatching={setWatchedTable}
              returnAction={tableReturnActions[tab]}
              onOpenBracket={(id) => { openTable(null); openTournament(id); }}
              onSettingsChange={(updated) => {
                remote.setData((current) =>
                  current?.member.id === updated.member.id
                    ? { ...current, settings: updated.settings }
                    : current,
                );
                remote.refresh();
              }}
              onProfileChange={remote.refresh}
            />
          ) : tab === "tables" ? (
            <TableList
              api={api}
              defaultSpectators={me.settings.allowWatch}
              onOpen={openTable}
              initialAction={launch}
              onActionHandled={clearLaunch}
              member={me.member}
              view={tableView}
              onViewChange={setTableView}
            />
          ) : tab === "friends" ? (
            <Friends
              initialMember={friend}
              api={api}
              me={me}
              onOpen={openTable}
              onProfileChange={remote.refresh}
              onOpenTournament={openTournament}
              onMembership={() => setMembership(true)}
            />
          ) : tab === "you" ? (
            <Profile
              key={me.member.id}
              api={api}
              me={me}
              onChange={(updated) =>
                remote.setData((current) =>
                  current?.member.id === updated.member.id ? updated : current,
                )
              }
              onMembership={() => setMembership(true)}
              onSignOut={() => {
                void signOut();
              }}
            />
          ) : tab === "tourneys" ? (
            <Tournaments
              key={tournamentId ?? "list"}
              api={api}
              me={me}
              onOpenTable={(tableId, tournamentId) => enterTournamentSeat({ tableId, tournamentId })}
              onRegistrationChange={seats.refresh}
              onStarted={event => {
                const match = event.rounds.flat().find(match => !match.winnerId &&
                  match.players.some(player => player.id === me.member.id));
                if (match) enterTournamentSeat({ tournamentId: event.id, tableId: match.tableId });
              }}
              initialTournamentId={tournamentId}
              onMembership={() => setMembership(true)}
            />
          ) : (
            <ConnectedLodge
              inboxArrival={inboxArrival}
              onInboxConsumed={() => setInboxArrival(0)}
              api={api}
              me={me}
              onOpen={openTable}
              onTab={navigate}
              social={social.data}
              socialError={social.error}
              onRetrySocial={social.refresh}
              onOpenTournament={openTournament}
              onOpenFriend={(member) => {
                navigate("friends");
                setFriend(member);
              }}
            />
          )}
        </main>
        {invitation && memberId && <TableLinkPreview key={invitation.tableId + invitation.purpose}
          api={api} link={invitation} onClose={onInvitationClose} onOpen={watch => {
            navigate("tables"); openTable(invitation.tableId, undefined, watch); onInvitationClose();
          }} />}
      </FiresideShell>
      </BoardFinishContext.Provider>
      </HiddenMemberContext.Provider>
    </div>
  );
}
