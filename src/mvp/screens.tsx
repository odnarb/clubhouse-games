import { useCallback, useEffect, useRef, useState } from "react";
import { isActiveTable } from "../../shared/active-table";
import { defaultTableName } from "../../shared/table-name";
import { exportAccountData } from "./account-export";
import { ClubAlertSettings } from "./club-alerts";
import { TableThemePicker } from "../fireside/TableThemePicker";
import type {
  CreateTableInput,
  Me,
  TableSnapshot,
  TableSummary,
} from "../../shared/protocol";
import { IconChair, IconChevronRight, IconEye, IconFlag, IconPlus, IconUser } from "../fireside/icons";
import { Avatar, AvatarPair, EmptyState, Field, memberPortrait, Meta, RowList, Sheet, VISIBILITY } from "../fireside/ui";
import { TableDirectory, TableSetupFields, type DirectoryView } from "../fireside/screens/TableDirectory";
import { OfflineModeSetting } from "../play-mode";
import { DevicePlaySettings } from "../display-settings";
import { SettingSwitch } from "../fireside/SettingSwitch";
import { BotDifficultySetting } from "../fireside/BotDifficultySetting";
import { TournamentRuleFields } from "../fireside/TournamentRuleFields";
import { describeTableRules } from "../../shared/table-rules";
import { DEFAULT_TURN_CLOCK, describeTurnClock } from "../../shared/turn-clock";
import { TurnClockFields } from "../fireside/table/TurnClockControls";
import { ClubApi, failureMessage, requestId } from "./api";
import { ErrorNotice, useRemote } from "./ui";
import { AccountDeletion } from "./AccountDeletion";
import { PlayerIdentityForm } from "./PlayerIdentityForm";
import { useSession } from "./session";
import { useRetryableAction } from "./useRetryableAction";


export type TableView = DirectoryView;
export type TableLaunch = "quick" | "create";

export function useQuickMatch(api: ClubApi, onOpen: (id: string) => void) {
  const quick = useRetryableAction();
  const quickId = useRef<string | null>(null);
  const startQuickMatch = () => {
    quickId.current ??= requestId();
    const body = { requestId: quickId.current };
    void quick.run(() => api.request<TableSnapshot>("/api/tables/quick-match", { method: "POST", body }), table => {
      quickId.current = null;
      onOpen(table.id);
    });
  };
  return { ...quick, startQuickMatch };
}

const atTable = (table: TableSummary, id: string) =>
  table.players.you?.id === id || table.players.opp?.id === id;

export function TableList({
  api,
  onOpen,
  defaultSpectators,
  member,
  view,
  onViewChange,
  initialAction,
  onActionHandled,
}: {
  api: ClubApi;
  onOpen: (id: string) => void;
  defaultSpectators: boolean;
  member: Me["member"];
  view: TableView;
  onViewChange: (view: TableView) => void;
  initialAction?: TableLaunch | null;
  onActionHandled?: () => void;
}) {
  const memberId = member.id;
  const queryView = view === "mine" ? "mine" : "public";
  const load = useCallback(
    (signal: AbortSignal) =>
      api.request<{ tables: TableSummary[] }>(`/api/tables?view=${queryView}`, { signal }),
    [api, queryView],
  );
  const remote = useRemote(load);
  const tables = remote.data?.tables;
  const seats = tables?.filter(table => table.status === "waiting" && !atTable(table, memberId));
  const live = tables?.filter(table => table.status === "playing" && table.spectators && !atTable(table, memberId));
  const rows = view === "public" ? seats : view === "live" ? live : tables?.filter(isActiveTable);
  const results = view === "live" ? tables?.filter(table => table.status === "finished" && !atTable(table, memberId)) : [];
  const [creating, setCreating] = useState(false);
  const [code, setCode] = useState("");
  const lookup = useRetryableAction();
  const quick = useQuickMatch(api, onOpen);
  useEffect(() => {
    if (!initialAction) return;
    // A cancelled or Strict Mode probe mount must not start a matchmaking request.
    const timer = window.setTimeout(() => {
      onActionHandled?.();
      if (initialAction === "create") setCreating(true);
      else quick.startQuickMatch();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialAction, onActionHandled, quick.startQuickMatch]);
  const openCode = (value: string) =>
    lookup.run(
      () => api.request<TableSnapshot>(`/api/tables/${encodeURIComponent(value)}`),
      (table) => onOpen(table.id),
    );
  return (
    <>
      <TableDirectory view={view} onViewChange={onViewChange}
        openCount={view === "mine" ? undefined : seats?.length} liveCount={view === "mine" ? undefined : live?.length}
        onCreate={() => setCreating(true)} onQuick={quick.startQuickMatch} quickBusy={quick.busy}
        codeForm={
          <form className="fs-panel mt-4 p-4" onSubmit={event => {
            event.preventDefault();
            void openCode(code.trim());
          }}>
            <label className="fs-label block" htmlFor="shared-table-code">Table code</label>
            <div className="mt-2 flex items-center gap-2">
              <input id="shared-table-code" className="fs-input min-w-0 flex-1" value={code} maxLength={100}
                onChange={event => { setCode(event.target.value); lookup.clear(); }}
                placeholder="Enter a code" required />
              <button className="fs-btn fs-btn-sm" disabled={lookup.busy || !code.trim()}>{lookup.busy ? 'Opening…' : 'Open table'}</button>
            </div>
            <ErrorNotice message={lookup.error} onRetry={lookup.canRetry ? () => void lookup.retry() : undefined} />
          </form>
        }>
        <ErrorNotice message={quick.error} onRetry={quick.canRetry ? () => void quick.retry() : undefined} />
        <ErrorNotice message={remote.error} onRetry={remote.refresh} />
        {remote.loading && !tables && <p className="italic text-ivory/65" role="status">Finding tables…</p>}
        {rows && (rows.length ? (
          <RowList>{rows.map(table => <TableRow key={table.id} table={table} memberId={memberId} onOpen={() => onOpen(table.id)} />)}</RowList>
        ) : view === "mine" ? (
            <EmptyState icon={IconUser} title="No active tables" body="Take an open seat or start a table of your own." />
        ) : view === "public" ? (
          <EmptyState icon={IconChair} title="No open seats" body="Open a table and invite a friend." />
        ) : (
          <EmptyState icon={IconEye} title="No games to watch" body="Spectator tables appear here while a game is underway." />
        ))}
        {!!results?.length && <Field label="Recent results" icon={IconFlag}>
          <RowList>{results.map(table => <TableRow key={table.id} table={table} memberId={memberId} onOpen={() => onOpen(table.id)} />)}</RowList>
        </Field>}
      </TableDirectory>
      {creating && (
        <CreateTable
          api={api}
          member={member}
          defaultSpectators={defaultSpectators}
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            onOpen(id);
          }}
        />
      )}
    </>
  );
}
export function TableRow({ table, memberId, onOpen }: { table: TableSummary; memberId: string; onOpen: () => void }) {
  const seated = atTable(table, memberId);
  const action = table.status === "finished" ? "Result" : table.status === "playing" ? (seated ? "Resume" : "Watch")
    : seated ? "Open" : "View seat";
  const left = table.players.you, right = table.players.opp;
  const visibility = VISIBILITY[table.visibility];
  return (
    <button type="button" className="fs-table-list-row flex w-full items-center gap-3 px-4 py-3 text-left active:bg-white/5" onClick={onOpen}
      aria-label={`${action} · ${table.name}`}>
      {left && right ? <AvatarPair a={memberPortrait(left)} b={memberPortrait(right)} size={38} />
        : <Avatar person={left ? memberPortrait(left) : right ? memberPortrait(right) : undefined} size={42} />}
      <span className="min-w-0 flex-1">
        <strong className="block truncate text-[18px] leading-tight">{table.name}</strong>
        <span className="block truncate text-[14px] italic text-ivory/65">
          {left?.displayName ?? "Open seat"} · {right?.displayName ?? "Open seat"}
        </span>
        <Meta items={[{ icon: IconFlag, text: `to ${table.target}` }, { icon: visibility.icon, text: visibility.label }]} />
        {table.rules && <span className="block text-sm text-brass">Tournament mode · {describeTableRules(table.rules)}</span>}
        {!!table.turnClock?.seconds && <span className="block text-sm text-ivory/65">{describeTurnClock(table.turnClock)}</span>}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {table.status !== "waiting" && <span className="fs-gilt font-garamond text-[20px] font-bold">{table.scores.you}–{table.scores.opp}</span>}
        <span className="flex items-center gap-1 text-[14px] font-semibold text-brass-hi">{action}<IconChevronRight className="size-3.5" /></span>
      </span>
    </button>
  );
}

export function CreateTable({
  api,
  member,
  onClose,
  onCreated,
  defaultSpectators,
}: {
  api: ClubApi;
  member: Me["member"];
  onClose: () => void;
  onCreated: (id: string) => void;
  defaultSpectators: boolean;
}) {
  const [input, setInput] = useState<CreateTableInput>({
    name: defaultTableName(member.handle, member.displayName),
    target: 121,
    visibility: "friends",
    spectators: defaultSpectators,
  });
  const creationId = useRef<string | null>(null);
  const operation = useRetryableAction();
  const { busy, error } = operation;
  const edit = (patch: Partial<CreateTableInput>) => {
    creationId.current = null;
    setInput((current) => ({ ...current, ...patch }));
    operation.clear();
  };
  return (
    <Sheet title="New table" icon={IconPlus} onClose={onClose} footer={
      <button type="button" className="fs-btn w-full" disabled={busy || !input.name.trim()} onClick={() => {
      creationId.current ??= requestId();
      const body = { ...input, requestId: creationId.current };
      void operation.run(
        () =>
          api.request<TableSnapshot>("/api/tables", {
            method: "POST",
            body,
          }),
        (table) => onCreated(table.id),
      );
      }}><IconChair className="size-4" />{busy ? "Creating…" : "Create table"}</button>
    }>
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
      <TableSetupFields value={input} onChange={edit} />
      <TournamentRuleFields rules={input.rules} onChange={rules => edit({ rules })} />
      <TurnClockFields value={input.turnClock ?? DEFAULT_TURN_CLOCK} onChange={turnClock => edit({ turnClock })} />
    </Sheet>
  );
}

export function AccountSettings({
  api,
  me,
  onChange,
  onSignOut,
  onHistory,
}: {
  api: ClubApi;
  me: Me;
  onChange: (me: Me) => void;
  onSignOut: () => void;
  onHistory: () => void;
}) {
  const { development, name: recoveryCode } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const patch = async (body: unknown) => {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const updated = await api.request<Me>("/api/me", { method: "PATCH", body });
      onChange(updated);
      setSaved(true);
      return updated;
    } catch (failure) {
      setError(failureMessage(failure));
      return null;
    } finally {
      setBusy(false);
    }
  };
  const exportData = async () => {
    setBusy(true);
    setExportError(null);
    setExportMessage(null);
    try {
      setExportMessage(await exportAccountData(api));
    } catch (failure) {
      setExportError(failureMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="club-page">
      <OfflineModeSetting />
      <ClubAlertSettings />
      <DevicePlaySettings soundEnabled={me.settings.sound} />
      <BotDifficultySetting />
      <PlayerIdentityForm api={api} me={me} onSave={onChange} disabled={busy} onBusyChange={setBusy} />
      <h2>At your table</h2>
      <ErrorNotice message={error} />
      {saved && <p className="club-notice" role="status">Your settings are saved.</p>}
      <div className="club-form">
        <TableThemePicker disabled={busy} onAccountChange={felt => patch({ settings: { felt } })} />
        <div className="club-table-preference-list">
          {([
            ["hints", "Guided hints"],
            ["sound", "Sound effects"],
            ["haptics", "Vibration"],
            ["voice", "Read hand scores aloud"],
            ["allowWatch", "Allow spectators by default"],
            ["showOnline", "Show when I’m online"],
          ] as const).map(([key, label]) => (
            <SettingSwitch key={key} title={label} disabled={busy} checked={me.settings[key]}
              detail={key === "hints" ? "Brass highlights show where to tap next." : undefined}
              onChange={checked => void patch({ settings: { [key]: checked } })} />
          ))}
        </div>
        <p className="club-muted">
          Sound, vibration and spoken counts depend on your device. Your preferences also apply at
          online tables.
        </p>
      </div>
      <h2>Playing record</h2>
      <button className="re-button-secondary" onClick={onHistory}>View match history</button>
      {!!me.blockedMemberIds.length && (
        <>
          <h2>Blocked members</h2>
          <p className="club-muted">
            You have {me.blockedMemberIds.length} blocked member
            {me.blockedMemberIds.length === 1 ? "" : "s"}.
          </p>
          {me.blockedMemberIds.map((id, index) => (
            <div className="club-history-row" key={id}>
              <span>
                {me.blockedMembers?.find((member) => member.id === id)?.displayName ??
                  `Blocked member ${index + 1}`}
              </span>
              <button
                className="club-text-button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await api.request(`/api/blocks/${encodeURIComponent(id)}`, {
                      method: "DELETE",
                    });
                    onChange(await api.request<Me>("/api/me"));
                  } catch (failure) {
                    setError(failureMessage(failure));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Unblock
              </button>
            </div>
          ))}
        </>
      )}
      <h2>Your account data</h2>
      {development && recoveryCode && <details className="club-form club-login-recovery">
        <summary>Use this profile on another device</summary>
        <label>Profile recovery code<input readOnly autoComplete="off" value={recoveryCode}
          onFocus={e => e.target.select()} /></label>
        <small>Keep this code private. Choose Restore profile on the other device to bring your games and membership with you.</small>
      </details>}
      <p className="club-muted">
        Download your profile, game history and messages you’ve sent. On Android, choose where to
        save your export.
      </p>
      <ErrorNotice message={exportError} />
      {exportMessage && (
        <p className="club-notice" role="status">
          {exportMessage}
        </p>
      )}
      <div className="club-toolbar">
        <button
          className="club-text-button"
          disabled={busy}
          onClick={() => {
            void exportData();
          }}
        >
          Export my data
        </button>
        <button className="club-danger" onClick={onSignOut}>
          Sign out
        </button>
      </div>
      {development && <AccountDeletion key={me.member.id} api={api} handle={me.member.handle} />}
    </section>
  );
}
