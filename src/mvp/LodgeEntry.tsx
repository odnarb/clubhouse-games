import { useState } from "react";
import { IconBell, IconChevronLeft, IconSliders } from "../fireside/icons";
import { LodgeLayout } from "../fireside/LodgeLayout";
import { AppBar, Sheet } from "../fireside/ui";
import type { Tab } from "../online/world";
import { OfflineModeSetting } from "../play-mode";
import { DevicePlaySettings } from "../display-settings";
import { TableThemePicker } from "../fireside/TableThemePicker";
import { BotDifficultySetting } from "../fireside/BotDifficultySetting";
import { AppDownloadTeaser } from "./AppDownloads";
import { LocalServerSettings } from "./LocalServerSettings";
import { GameHomeShortcut } from "../GameHomeShortcut";
import type { TableLaunch } from "./screens";
import { onlineConfig, useSession } from "./session";
import { ErrorNotice } from "./ui";
import { failureMessage } from "./api";

export function LodgeEntry({
  tab,
  navigate,
  onRequestTable,
  loading,
  error,
  onRetry,
  onSignIn,
  onSignOut,
  busy,
}: {
  tab: Tab;
  navigate: (tab: Tab) => void;
  onRequestTable: (action: TableLaunch) => void;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onSignIn: (signup?: boolean) => void;
  onSignOut: () => void;
  busy: boolean;
}) {
  const session = useSession();
  const [code, setCode] = useState("");
  const [returning, setReturning] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [inboxOpen, setInboxOpen] = useState(false);
  const canSignIn = !session.development && onlineConfig.ready;
  const accountAction = session.development ? "Join clubhouse" : canSignIn ? "Sign in" : "Settings";
  const openAccount = () => session.development ? session.createLocalPlayer?.() : canSignIn ? onSignIn() : navigate("you");
  const closeRecovery = () => { if (!restoring) { setReturning(false); setCode(""); setRestoreError(null); } };
  async function restore() {
    if (restoring || !session.restoreLocalProfile) return;
    setRestoring(true);
    setRestoreError(null);
    try {
      await session.restoreLocalProfile(code);
      if (tab === "you") navigate("lodge");
    } catch (failure) { setRestoreError(failureMessage(failure)); }
    finally { setRestoring(false); }
  }
  const recoverySheet = returning && <Sheet title="Restore profile" onClose={closeRecovery}>
    <form className="club-form club-login-recovery" onSubmit={event => { event.preventDefault(); void restore(); }}>
      <label>Profile recovery code
        <input value={code} onChange={event => { setCode(event.target.value); setRestoreError(null); }}
          autoComplete="off" pattern="(?:[a-zA-Z0-9_]|-){1,40}" maxLength={40}
          title="Use letters, numbers, underscores or hyphens" aria-describedby="clubhouse-player-help"
          autoCapitalize="none" autoCorrect="off" spellCheck={false} required disabled={restoring} />
      </label>
      <p id="clubhouse-player-help" className="text-[16px]">
        Find your code in profile settings on your other device. Older profiles can use their original sign-in.
      </p>
      <ErrorNotice message={restoreError} />
      <button type="submit" className="fs-btn" disabled={restoring || !code.trim()}>
        {restoring ? "Restoring…" : "Restore profile"}
      </button>
    </form>
  </Sheet>;
  const settingsButton = (
    <button
      type="button"
      className="fs-icon-btn bg-black/30"
      aria-label="Settings"
      onClick={() => navigate("you")}
    >
      <IconSliders className="size-5" />
    </button>
  );
  if (tab === "lodge")
    return (
      <LodgeLayout
        inbox={0}
        onInbox={() => setInboxOpen(true)}
        profileButton={settingsButton}
        quickDetail="Live player · 121 points"
        onQuickMatch={() => onRequestTable("quick")}
        onCreate={() => onRequestTable("create")}
      >
        <ErrorNotice message={error} onRetry={onRetry} />
        {loading && (
          <p className="mt-4 text-center text-[16px] italic text-ivory/70" role="status">
            Finding your seat…
          </p>
        )}
        {!loading && !error && (
          <div className="mt-6">
            <p className="mb-3 text-[18px] text-ivory/75">
              {session.development ? "Join your Wi-Fi clubhouse to play with friends."
                : canSignIn ? "Sign in to join live tables and find your friends."
                : "Connect to a clubhouse to play with friends, or play against a bot offline."}
            </p>
            <button type="button" className="fs-btn" disabled={canSignIn && busy} onClick={openAccount}>
              {accountAction}
            </button>
            {session.development && <button type="button" className="club-text-button ml-3" onClick={() => setReturning(true)}>Restore profile</button>}
          </div>
        )}
        <AppDownloadTeaser />
        {recoverySheet}
        {inboxOpen && <Sheet title="Inbox" icon={IconBell} onClose={() => setInboxOpen(false)}>
          <p className="mb-4 text-[18px] text-ivory/75">
            {session.development || onlineConfig.ready ? "Join the clubhouse to see your invitations and friend requests." : "Connect to your clubhouse to see your inbox."}
          </p>
          <button type="button" className="fs-btn" disabled={canSignIn && busy} onClick={() => { setInboxOpen(false); openAccount(); }}>
            {accountAction}
          </button>
        </Sheet>}
      </LodgeLayout>
    );
  const title =
    tab === "you"
      ? "Settings"
      : tab === "tables"
        ? "Tables"
        : tab === "friends"
          ? "Friends"
          : "Tournaments";
  return (
    <section className="club-account-entry pb-6">
      <AppBar title={title} />
      <div className="mx-auto w-full max-w-xl space-y-5 px-5 pt-4">
        <button
          type="button"
          className="flex min-h-12 items-center gap-1 text-brass-hi"
          onClick={() => navigate("lodge")}
        >
          <IconChevronLeft className="size-4" /> Lodge
        </button>
        <ErrorNotice message={error} onRetry={onRetry} />
        {session.authenticated ? (
          error ? (
            session.development ? <button className="club-text-button" disabled={busy} onClick={onSignOut}>Sign out</button>
              : <button className="fs-btn" disabled={busy} onClick={() => onSignIn()}>Sign in again</button>
          ) : (
            <p role="status">Finding your seat…</p>
          )
        ) : session.development ? (
          <div className="club-form">
            <button type="button" className="fs-btn" onClick={() => session.createLocalPlayer?.()}>
              Choose your handle
            </button>
            <button type="button" className="fs-btn fs-btn-ghost" onClick={() => setReturning(true)}>
              Restore profile
            </button>
          </div>
        ) : onlineConfig.ready ? (
          <div className="flex flex-wrap gap-3">
            <button
              className="fs-btn"
              disabled={busy || session.loading}
              onClick={() => onSignIn()}
            >
              Sign in
            </button>
            <button
              className="fs-btn fs-btn-ghost"
              disabled={busy || session.loading}
              onClick={() => onSignIn(true)}
            >
              Create an account
            </button>
          </div>
        ) : (
          <p className="text-[18px] text-ivory/75">
            {onlineConfig.localNative
              ? "Connect to the clubhouse on your Wi-Fi to play with friends."
              : "Live tables aren’t connected yet. You can play the lodge bots offline."}
          </p>
        )}
        {recoverySheet}
        {tab === "you" ? (
          <>
            <div className="fs-panel px-4">
              <OfflineModeSetting />
              <DevicePlaySettings />
              <BotDifficultySetting />
            </div>
            <TableThemePicker guest />
            <GameHomeShortcut game="cribbage" />
            <LocalServerSettings />
          </>
        ) : (
          <>
            {!onlineConfig.ready && !session.development && <LocalServerSettings showUpdates={false} />}
            <button type="button" className="fs-btn fs-btn-ghost" onClick={() => navigate("you")}>
              <IconSliders className="size-4" /> Settings
            </button>
          </>
        )}
      </div>
    </section>
  );
}
