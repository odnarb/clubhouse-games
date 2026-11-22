import { useCallback, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import type {
  CreateTableInput,
  MatchRecord,
  Me,
  TableSnapshot,
  TableSummary,
} from "../../shared/protocol";
import { IconPlus } from "../fireside/icons";
import { ClubApi, failureMessage, requestId } from "./api";
import { ClubDialog, Empty, ErrorNotice, Initials, useRemote } from "./ui";
import { useRetryableAction } from "./useRetryableAction";
import { MEMBERSHIP_PLANS } from "../../shared/membership-plans";

export function TableList({
  api,
  onOpen,
  defaultSpectators,
}: {
  api: ClubApi;
  onOpen: (id: string) => void;
  defaultSpectators: boolean;
}) {
  const [view, setView] = useState<"public" | "mine">("public");
  const load = useCallback(
    (signal: AbortSignal) =>
      api.request<{ tables: TableSummary[] }>(`/api/tables?view=${view}`, { signal }),
    [api, view],
  );
  const remote = useRemote(load);
  const tables = remote.data?.tables.filter((table) => table.status !== "closed");
  const [creating, setCreating] = useState(false);
  const [code, setCode] = useState("");
  const lookup = useRetryableAction();
  const openCode = (value: string) =>
    lookup.run(
      () => api.request<TableSnapshot>(`/api/tables/${encodeURIComponent(value)}`),
      (table) => onOpen(table.id),
    );
  return (
    <section className="club-page">
      <div className="club-page-title">
        <h1>Tables</h1>
        <button className="fs-btn" onClick={() => setCreating(true)}>
          <IconPlus />
          New table
        </button>
      </div>
      <div className="club-segment" role="group" aria-label="Show tables">
        {(["public", "mine"] as const).map((value) => (
          <button key={value} aria-pressed={view === value} onClick={() => setView(value)}>
            {value === "public" ? "Open clubhouse" : "Your tables"}
          </button>
        ))}
      </div>
      <ErrorNotice
        message={lookup.error ?? remote.error}
        onRetry={
          lookup.error ? (lookup.canRetry ? () => void lookup.retry() : undefined) : remote.refresh
        }
      />
      <div className="club-list">
        {tables?.map((table) => (
          <TableRow key={table.id} table={table} onOpen={() => onOpen(table.id)} />
        ))}
      </div>
      {remote.loading && !remote.data && (
        <p className="club-muted" role="status">
          Finding tables…
        </p>
      )}
      {tables && !tables.length && (
        <Empty title={view === "mine" ? "Your next game starts here" : "The clubhouse is quiet"}>
          Open a table and invite someone to play.
        </Empty>
      )}
      <form
        className="club-inline-form"
        onSubmit={(event) => {
          event.preventDefault();
          void openCode(code.trim());
        }}
      >
        <label>
          Have a table code?
          <input
            value={code}
            maxLength={100}
            onChange={(event) => {
              setCode(event.target.value);
              lookup.clear();
            }}
            placeholder="Paste a shared table code"
            required
          />
        </label>
        <button className="fs-btn" disabled={lookup.busy || !code.trim()}>
          Open
        </button>
      </form>
      {creating && (
        <CreateTable
          api={api}
          defaultSpectators={defaultSpectators}
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            onOpen(id);
          }}
        />
      )}
    </section>
  );
}
export function TableRow({ table, onOpen }: { table: TableSummary; onOpen: () => void }) {
  return (
    <button className="club-table-row" onClick={onOpen}>
      <div>
        <h3>{table.name}</h3>
        <p>
          {table.players.you?.displayName ?? "Open seat"} ·{" "}
          {table.players.opp?.displayName ?? "Waiting for a partner"}
        </p>
        <span>
          {table.visibility} · to {table.target} ·{" "}
          {table.status === "playing"
            ? "In play"
            : table.status === "finished"
              ? "Finished"
              : "Open seat"}
        </span>
      </div>
      <strong>
        {table.status === "playing" || table.status === "finished"
          ? `${table.scores.you}–${table.scores.opp}`
          : "Join"}
      </strong>
    </button>
  );
}
function CreateTable({
  api,
  onClose,
  onCreated,
  defaultSpectators,
}: {
  api: ClubApi;
  onClose: () => void;
  onCreated: (id: string) => void;
  defaultSpectators: boolean;
}) {
  const [input, setInput] = useState<CreateTableInput>({
    name: "",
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
    <ClubDialog title="Open a table" onClose={onClose}>
      <form
        className="club-form"
        onSubmit={(event) => {
          event.preventDefault();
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
        }}
      >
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
          Table name
          <input
            autoFocus
            value={input.name}
            maxLength={28}
            required
            placeholder="An evening at the lodge"
            onChange={(event) => edit({ name: event.target.value })}
          />
        </label>
        <GameOptions value={input} onChange={edit} />
        <button className="fs-btn" disabled={busy || !input.name.trim()}>
          {busy ? "Opening…" : "Open the table"}
        </button>
      </form>
    </ClubDialog>
  );
}
function GameOptions({
  value,
  onChange,
}: {
  value: Pick<CreateTableInput, "target" | "visibility" | "spectators">;
  onChange: (patch: Partial<CreateTableInput>) => void;
}) {
  return (
    <>
      <label>
        Game length
        <select
          value={value.target}
          onChange={(event) => onChange({ target: Number(event.target.value) as 61 | 121 })}
        >
          <option value={121}>Full game · 121</option>
          <option value={61}>Short game · 61</option>
        </select>
      </label>
      <label>
        Who can join
        <select
          value={value.visibility}
          onChange={(event) =>
            onChange({ visibility: event.target.value as CreateTableInput["visibility"] })
          }
        >
          <option value="friends">Friends</option>
          <option value="public">Anyone in the clubhouse</option>
          <option value="private">Invited players only</option>
        </select>
      </label>
      <label className="club-check">
        <input
          type="checkbox"
          checked={value.spectators}
          onChange={(event) => onChange({ spectators: event.target.checked })}
        />
        Allow spectators
      </label>
    </>
  );
}

export function AccountSettings({
  api,
  me,
  onChange,
  onSignOut,
}: {
  api: ClubApi;
  me: Me;
  onChange: (me: Me) => void;
  onSignOut: () => void;
}) {
  const [name, setName] = useState(me.member.displayName);
  const [handle, setHandle] = useState(me.member.handle);
  const [bio, setBio] = useState(me.member.bio);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const load = useCallback(
    (signal: AbortSignal) => api.request<{ history: MatchRecord[] }>("/api/history", { signal }),
    [api],
  );
  const history = useRemote(load, 20000);
  const patch = async (body: unknown) => {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      onChange(await api.request<Me>("/api/me", { method: "PATCH", body }));
      setSaved(true);
    } catch (failure) {
      setError(failureMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  const exportData = async () => {
    setBusy(true);
    setExportError(null);
    setExportMessage(null);
    try {
      const data = await api.request<unknown>("/api/me/export");
      const json = JSON.stringify(data, null, 2);
      if (Capacitor.isNativePlatform()) {
        const file = await Filesystem.writeFile({
          path: "table121-my-data.json",
          data: json,
          directory: Directory.Cache,
          encoding: Encoding.UTF8,
        });
        await Share.share({
          title: "Your Table 121 data",
          files: [file.uri],
          dialogTitle: "Save or share your account data",
        });
        setExportMessage(
          "Your export was prepared. Choose where to save it in your device’s share menu.",
        );
      } else {
        const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `table121-my-data-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        setExportMessage("Your account data has been downloaded as JSON.");
      }
    } catch (failure) {
      setExportError(failureMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="club-page">
      <h1>Your seat</h1>
      <div className="club-membership">
        <Initials name={me.member.displayName} />
        <div>
          <h2>{me.member.displayName}</h2>
          <p>{MEMBERSHIP_PLANS[me.membership.tier].name} membership</p>
          <small>
            {me.membership.role === "member"
              ? "Member since " + new Date(me.membership.joinedAt).toLocaleDateString()
              : me.membership.role}
          </small>
        </div>
      </div>
      <div className="club-stats">
        <div>
          <strong>{me.stats.played}</strong>
          <span>Games</span>
        </div>
        <div>
          <strong>{me.stats.won}</strong>
          <span>Wins</span>
        </div>
        <div>
          <strong>
            {me.stats.played ? Math.round((me.stats.won / me.stats.played) * 100) : 0}%
          </strong>
          <span>Win rate</span>
        </div>
      </div>
      <form
        className="club-form"
        onSubmit={(event) => {
          event.preventDefault();
          void patch({
            displayName: name.trim(),
            handle: handle.trim().toLowerCase(),
            bio: bio.trim(),
          });
        }}
      >
        <h2>Profile</h2>
        <ErrorNotice message={error} />
        {saved && (
          <p className="club-notice" role="status">
            Your changes are saved.
          </p>
        )}
        <label>
          Display name
          <input
            value={name}
            maxLength={32}
            minLength={2}
            required
            onChange={(event) => {
              setName(event.target.value);
              setSaved(false);
            }}
          />
        </label>
        <label>
          Handle
          <input
            value={handle}
            minLength={3}
            maxLength={20}
            pattern="[a-z0-9_]{3,20}"
            required
            onChange={(event) => {
              setHandle(event.target.value.toLowerCase());
              setSaved(false);
            }}
          />
          <small>3–20 lowercase letters, numbers or underscores.</small>
        </label>
        <label>
          About you
          <textarea
            value={bio}
            maxLength={160}
            onChange={(event) => {
              setBio(event.target.value);
              setSaved(false);
            }}
          />
        </label>
        <button className="fs-btn" disabled={busy}>
          {busy ? "Saving…" : "Save profile"}
        </button>
      </form>
      <h2>At your table</h2>
      <div className="club-form">
        <label>
          Felt
          <select
            value={me.settings.felt}
            disabled={busy}
            onChange={(event) => {
              void patch({ settings: { felt: event.target.value } });
            }}
          >
            <option value="green">Fireside green</option>
            <option value="red">Oxblood</option>
            <option value="blue">Midnight blue</option>
          </select>
        </label>
        {(
          [
            ["hints", "Guided hints"],
            ["sound", "Sound effects"],
            ["haptics", "Haptic feedback"],
            ["voice", "Spoken counts"],
            ["allowWatch", "Allow spectators by default"],
            ["showOnline", "Show my presence"],
          ] as const
        ).map(([key, label]) => (
          <label className="club-check" key={key}>
            <input
              type="checkbox"
              disabled={busy}
              checked={me.settings[key]}
              aria-describedby={key === "hints" ? "guided-hints-description" : undefined}
              onChange={(event) => {
                void patch({ settings: { [key]: event.target.checked } });
              }}
            />
            <span>
              {label}
              {key === "hints" && (
                <small id="guided-hints-description" className="block club-muted">
                  Brass highlights show where to tap next.
                </small>
              )}
            </span>
          </label>
        ))}
        <p className="club-muted">
          Sound, vibration and spoken counts depend on your device. Your preferences also apply at
          online tables.
        </p>
      </div>
      <h2>Recent games</h2>
      <ErrorNotice message={history.error} onRetry={history.refresh} />
      <div className="club-list">
        {history.data?.history.slice(0, 10).map((record) => (
          <div key={record.id} className="club-history-row">
            <div>
              <strong>
                {record.won ? "Won" : "Lost"} against {record.opponent.displayName}
              </strong>
              <small>
                {new Date(record.completedAt).toLocaleDateString()}
                {record.reason === "forfeit" ? " · Forfeit" : ""}
              </small>
            </div>
            <strong>
              {record.you}–{record.them}
            </strong>
          </div>
        ))}
      </div>
      {history.data && !history.data.history.length && (
        <Empty title="Your story starts with a game">
          Your completed online games will appear here.
        </Empty>
      )}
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
    </section>
  );
}
