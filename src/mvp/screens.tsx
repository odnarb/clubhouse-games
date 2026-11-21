import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import type {
  CreateTableInput,
  CreateTournamentInput,
  MatchRecord,
  Me,
  Member,
  SocialSnapshot,
  TableSnapshot,
  TableSummary,
  Tournament,
} from "../../shared/protocol";
import { IconPlus, IconSearch, IconTrophy } from "../fireside/icons";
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
          lookup.error
            ? () => {
                void lookup.retry();
              }
            : remote.refresh
        }
      />
      <div className="club-list">
        {remote.data?.tables
          .filter((table) => table.status !== "closed")
          .map((table) => (
            <TableRow key={table.id} table={table} onOpen={() => onOpen(table.id)} />
          ))}
      </div>
      {remote.loading && !remote.data && (
        <p className="club-muted" role="status">
          Finding tables…
        </p>
      )}
      {remote.data && !remote.data.tables.filter((table) => table.status !== "closed").length && (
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

export function Friends({
  api,
  me,
  onOpen,
  onProfileChange,
  onOpenTournament,
}: {
  api: ClubApi;
  me: Me;
  onOpen: (id: string) => void;
  onProfileChange: () => void;
  onOpenTournament: (id: string) => void;
}) {
  const load = useCallback(
    (signal: AbortSignal) => api.request<SocialSnapshot>("/api/social", { signal }),
    [api],
  );
  const remote = useRemote(load);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Member[] | null>(null);
  const operation = useRetryableAction();
  const { busy, error } = operation;
  const [member, setMember] = useState<Member | null>(null);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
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
  const search = (value: string) =>
    operation.run(
      () => api.request<{ members: Member[] }>(`/api/members?q=${encodeURIComponent(value)}`),
      (result) => setResults(result.members.filter((person) => person.id !== me.member.id)),
    );
  return (
    <section className="club-page">
      <h1>Friends</h1>
      <p className="club-intro">Find your people. Save them a seat.</p>
      <form
        className="club-inline-form"
        onSubmit={(event) => {
          event.preventDefault();
          void search(query.trim());
        }}
      >
        <label>
          Find a member
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              operation.clear();
            }}
            placeholder="Member handle"
            maxLength={50}
            minLength={2}
            required
          />
        </label>
        <button className="fs-btn" disabled={busy || query.trim().length < 2}>
          <IconSearch />
          Search
        </button>
      </form>
      <ErrorNotice
        message={error ?? remote.error}
        onRetry={
          error
            ? operation.canRetry
              ? () => {
                  void operation.retry();
                }
              : undefined
            : remote.refresh
        }
      />
      {notice && (
        <p className="club-notice" role="status">
          {notice}
        </p>
      )}
      {results && (
        <>
          <h2>Search results</h2>
          <div className="club-list">
            {results.map((person) => {
              const friend = remote.data?.friends.some((value) => value.id === person.id);
              const pending = remote.data?.outgoing.some((value) => value.to.id === person.id);
              return (
                <div className="club-member-row" key={person.id}>
                  <button className="club-member-identity" onClick={() => setMember(person)}>
                    <Initials name={person.displayName} />
                    <span>
                      <strong>{person.displayName}</strong>
                      <small>@{person.handle}</small>
                    </span>
                  </button>
                  <button
                    className="fs-btn"
                    disabled={busy || friend || pending || me.blockedMemberIds.includes(person.id)}
                    onClick={() => {
                      void run("/api/friend-requests", { memberId: person.id });
                    }}
                  >
                    {friend ? "Friends" : pending ? "Requested" : "Add"}
                  </button>
                </div>
              );
            })}
          </div>
          {!results.length && (
            <Empty title="No members found">Try the beginning of their handle.</Empty>
          )}
        </>
      )}
      {!!remote.data?.invites.length && (
        <>
          <h2>Table invitations</h2>
          <div className="club-list">
            {remote.data.invites.map((invite) => (
              <div className="club-member-row" key={invite.id}>
                <div>
                  <strong>{invite.tableName}</strong>
                  <p>From {invite.from.displayName}</p>
                </div>
                <div className="club-row-actions">
                  <button
                    className="club-text-button"
                    disabled={busy}
                    onClick={() => {
                      void run(`/api/invites/${invite.id}/respond`, { accept: false });
                    }}
                  >
                    Decline
                  </button>
                  <button
                    className="fs-btn"
                    disabled={busy}
                    onClick={() => {
                      void operation.run(
                        () =>
                          api.request<TableSnapshot | null>(`/api/invites/${invite.id}/respond`, {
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
        </>
      )}
      {!!remote.data?.incoming.length && (
        <>
          <h2>Friend requests</h2>
          <div className="club-list">
            {remote.data.incoming.map((request) => (
              <div key={request.id} className="club-member-row">
                <button className="club-member-identity" onClick={() => setMember(request.from)}>
                  <Initials name={request.from.displayName} />
                  <strong>{request.from.displayName}</strong>
                </button>
                <div className="club-row-actions">
                  <button
                    className="club-text-button"
                    disabled={busy}
                    onClick={() => {
                      void run(`/api/friend-requests/${request.id}/respond`, { accept: false });
                    }}
                  >
                    Decline
                  </button>
                  <button
                    className="fs-btn"
                    disabled={busy}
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
        </>
      )}
      {!!remote.data?.tournamentInvites?.length && (
        <>
          <h2>Tournament invitations</h2>
          <div className="club-list">
            {remote.data.tournamentInvites.map((event) => (
              <button
                className="club-table-row"
                key={event.id}
                onClick={() => onOpenTournament(event.id)}
              >
                <div>
                  <h3>{event.name}</h3>
                  <p>
                    {event.entrants.length} of {event.size} players · to {event.target} · Free entry
                  </p>
                </div>
                <strong>View</strong>
              </button>
            ))}
          </div>
        </>
      )}
      <h2>Your circle</h2>
      <div className="club-list">
        {remote.data?.friends.map((person) => (
          <button key={person.id} className="club-member-row" onClick={() => setMember(person)}>
            <Initials name={person.displayName} />
            <span>
              <strong>{person.displayName}</strong>
              <small>@{person.handle}</small>
            </span>
            <span className="club-presence">{person.online ? "By the fire" : "Away"}</span>
          </button>
        ))}
      </div>
      {remote.data && !remote.data.friends.length && (
        <Empty title="A seat for someone you know">
          Search for a member and send your first friend request.
        </Empty>
      )}
      {!!remote.data?.outgoing.length && (
        <>
          <h2>Sent requests</h2>
          <div className="club-list">
            {remote.data.outgoing.map((request) => (
              <div className="club-member-row" key={request.id}>
                <div className="club-member-identity">
                  <Initials name={request.to.displayName} />
                  <span>
                    <strong>{request.to.displayName}</strong>
                    <small>@{request.to.handle} · Awaiting a reply</small>
                  </span>
                </div>
                <button
                  className="club-text-button"
                  disabled={busy}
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
        </>
      )}
      {member && (
        <ClubDialog
          title={member.displayName}
          onClose={() => {
            setMember(null);
            setReason("");
            operation.clear();
          }}
        >
          <p>@{member.handle}</p>
          <p>{member.bio || "A fellow player at the clubhouse."}</p>
          <div className="club-form">
            {remote.data?.friends.some((friend) => friend.id === member.id) && (
              <button
                className="club-text-button"
                disabled={busy}
                onClick={() => {
                  if (window.confirm(`Remove ${member.displayName} from your friends?`)) {
                    void run(`/api/friends/${member.id}`, undefined, "DELETE", () =>
                      setMember(null),
                    );
                  }
                }}
              >
                Remove friend
              </button>
            )}
            <button
              className="club-danger"
              disabled={busy}
              onClick={() => {
                if (
                  window.confirm(
                    `Block ${member.displayName}? They will not be able to contact you or join your tables.`,
                  )
                ) {
                  void run(`/api/blocks/${member.id}`, undefined, "POST", () => setMember(null));
                }
              }}
            >
              Block member
            </button>
            <label>
              Report a concern
              <textarea
                value={reason}
                maxLength={1000}
                onChange={(event) => {
                  setReason(event.target.value);
                  operation.clear();
                }}
                placeholder="Tell the moderation team what happened."
              />
            </label>
            <button
              className="fs-btn"
              disabled={busy || reason.trim().length < 5}
              onClick={() => {
                const body = { memberId: member.id, reason: reason.trim() };
                void operation.run(
                  () =>
                    api.request("/api/reports", {
                      method: "POST",
                      body,
                    }),
                  () => {
                    setNotice("Your report was sent to the moderation team.");
                    setMember(null);
                    setReason("");
                  },
                  { retryable: false },
                );
              }}
            >
              Send report
            </button>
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
        </ClubDialog>
      )}
    </section>
  );
}

export function Profile({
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

export function Tournaments({
  api,
  me,
  onOpenTable,
  initialTournamentId = null,
}: {
  api: ClubApi;
  me: Me;
  onOpenTable: (id: string) => void;
  initialTournamentId?: string | null;
}) {
  const [selected, setSelected] = useState<string | null>(initialTournamentId);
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
  const [creating, setCreating] = useState(false);
  const [input, setInput] = useState<CreateTournamentInput>({
    name: "",
    visibility: "public",
    target: 121,
    size: 4,
    spectators: me.settings.allowWatch,
    entryFee: 0,
  });
  const operation = useRetryableAction();
  const { busy, error } = operation;
  const editCreation = (patch: Partial<CreateTournamentInput>) => {
    creationId.current = null;
    setInput((current) => ({ ...current, ...patch }));
    operation.clear();
  };
  const [friends, setFriends] = useState<Member[]>([]);
  const [invite, setInvite] = useState("");
  useEffect(() => {
    operation.clear();
  }, [selected, operation.clear]);
  useEffect(() => {
    if (selected)
      void api
        .request<SocialSnapshot>("/api/social")
        .then((value) => setFriends(value.friends))
        .catch(() => {});
  }, [selected, api]);
  useEffect(() => {
    if (!selected) return;
    const back = (event: Event) => {
      event.preventDefault();
      setSelected(null);
    };
    window.addEventListener("table121:back", back, true);
    return () => window.removeEventListener("table121:back", back, true);
  }, [selected]);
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
  return (
    <section className="club-page">
      {selected && (
        <button className="club-text-button" onClick={() => setSelected(null)}>
          Back to tournaments
        </button>
      )}
      <div className="club-page-title">
        <h1>{tournament?.name ?? "Tournaments"}</h1>
        {!selected && (
          <button
            className="fs-btn"
            onClick={() => {
              creationId.current = null;
              operation.clear();
              setCreating(true);
            }}
          >
            <IconPlus />
            Host
          </button>
        )}
      </div>
      <ErrorNotice
        message={error ?? remote.error}
        onRetry={
          error
            ? () => {
                void operation.retry();
              }
            : remote.refresh
        }
      />
      {!selected ? (
        <>
          <p className="club-intro">
            A friendly bracket. A seat for everyone. All events are free to enter.
          </p>
          <div className="club-list">
            {remote.data?.tournaments.map((event) => (
              <button
                className="club-table-row"
                key={event.id}
                onClick={() => setSelected(event.id)}
              >
                <div>
                  <h3>{event.name}</h3>
                  <p>
                    {event.entrants.length}/{event.size} players · to {event.target} · Free
                  </p>
                  <span>
                    {event.status === "registering"
                      ? "Registration open"
                      : event.status === "running"
                        ? "In play"
                        : event.status === "cancelled"
                          ? "Cancelled"
                          : "Complete"}
                    {event.status === "registering" &&
                    event.invitedMemberIds.includes(me.member.id) &&
                    !event.entrants.some((person) => person.id === me.member.id)
                      ? " · You’re invited"
                      : ""}
                  </span>
                </div>
                <IconTrophy />
              </button>
            ))}
          </div>
          {remote.data && !remote.data.tournaments.length && (
            <Empty title="Host the first gathering">
              Open a four- or eight-player tournament and invite your friends.
            </Empty>
          )}
        </>
      ) : (
        tournament && (
          <>
            {tournament.status === "cancelled" && (
              <p className="club-notice" role="status">
                This tournament was cancelled by its host. Registration is closed.
              </p>
            )}
            <p className="club-intro">
              {tournament.entrants.length} of {tournament.size} players · to {tournament.target} ·
              Free entry
            </p>
            {tournament.champion && (
              <div className="club-champion">
                <IconTrophy />
                <h2>{tournament.champion.displayName} wins</h2>
              </div>
            )}
            {tournament.status === "registering" && (
              <div className="club-toolbar">
                {tournament.canRegister && (
                  <button
                    className="fs-btn"
                    disabled={busy}
                    onClick={() => {
                      void mutate(tournament.id, "register");
                    }}
                  >
                    Take a seat
                  </button>
                )}
                {tournament.entrants.some((person) => person.id === me.member.id) &&
                  tournament.hostId !== me.member.id && (
                    <button
                      className="club-text-button"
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
                      className="fs-btn"
                      disabled={busy || !tournament.canStart}
                      onClick={() => {
                        void mutate(tournament.id, "start");
                      }}
                    >
                      {tournament.canStart
                        ? "Start tournament"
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
                        ) {
                          void mutate(tournament.id, "cancel");
                        }
                      }}
                    >
                      Cancel tournament
                    </button>
                  </>
                )}
              </div>
            )}
            <h2>Players</h2>
            <div className="club-player-chips">
              {tournament.entrants.map((person) => (
                <span key={person.id}>
                  <Initials name={person.displayName} />
                  {person.id === me.member.id ? "You" : person.displayName}
                </span>
              ))}
            </div>
            {tournament.status === "registering" && tournament.hostId === me.member.id && (
              <form
                className="club-inline-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void mutate(tournament.id, "invites", { memberId: invite }, () => setInvite(""));
                }}
              >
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
                <button className="fs-btn" disabled={busy || !invite}>
                  Invite
                </button>
              </form>
            )}
            {tournament.rounds.map((round, index) => (
              <section key={index} className="club-bracket-round">
                <h2>
                  {round.length === 1
                    ? "Final"
                    : round.length === 2
                      ? "Semifinals"
                      : "Quarterfinals"}
                </h2>
                <div className="club-list">
                  {round.map((match) => (
                    <button
                      className="club-table-row"
                      key={match.id}
                      disabled={
                        !tournament.spectators &&
                        !match.players.some((person) => person.id === me.member.id)
                      }
                      onClick={() => onOpenTable(match.tableId)}
                    >
                      <div>
                        <h3>
                          {match.players
                            .map((person) =>
                              person.id === me.member.id ? "You" : person.displayName,
                            )
                            .join(" vs ")}
                        </h3>
                        <span>
                          {match.winnerId
                            ? `${match.players.find((person) => person.id === match.winnerId)?.displayName} won`
                            : match.players.some((person) => person.id === me.member.id)
                              ? "Open your match"
                              : "Watch match"}
                        </span>
                      </div>
                      <strong>
                        {match.scores ? `${match.scores[0]}–${match.scores[1]}` : "Play"}
                      </strong>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </>
        )
      )}
      {creating && (
        <ClubDialog
          title="Host a tournament"
          onClose={() => {
            creationId.current = null;
            setCreating(false);
            operation.clear();
          }}
        >
          <form
            className="club-form"
            onSubmit={(event) => {
              event.preventDefault();
              creationId.current ??= requestId();
              const body = { ...input, requestId: creationId.current };
              void operation.run(
                () =>
                  api.request<Tournament>("/api/tournaments", {
                    method: "POST",
                    body,
                  }),
                (created) => {
                  setCreating(false);
                  setSelected(created.id);
                  remote.refresh();
                },
              );
            }}
          >
            <ErrorNotice
              message={error}
              onRetry={() => {
                void operation.retry();
              }}
            />
            <label>
              Event name
              <input
                value={input.name}
                minLength={3}
                maxLength={40}
                required
                onChange={(event) => editCreation({ name: event.target.value })}
              />
            </label>
            <label>
              Players
              <select
                value={input.size}
                onChange={(event) => editCreation({ size: Number(event.target.value) as 4 | 8 })}
              >
                <option value={4}>Four players</option>
                <option value={8}>Eight players</option>
              </select>
            </label>
            <GameOptions value={input} onChange={editCreation} />
            <p className="club-muted">
              Free entry. Your seat is included. Start the bracket once every seat is filled.
            </p>
            <button className="fs-btn" disabled={busy || !input.name.trim()}>
              {busy ? "Opening…" : "Open registration"}
            </button>
          </form>
        </ClubDialog>
      )}
    </section>
  );
}
