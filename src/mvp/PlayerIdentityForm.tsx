import { useEffect, useId, useRef, useState } from "react";
import type { Me } from "../../shared/protocol";
import { ApiFailure, ClubApi, failureMessage } from "./api";
import { ErrorNotice } from "./ui";

type HandleCheck = { handle: string; state: "available" | "taken" | "error" };

export function PlayerIdentityForm({ api, me, onSave, setup = false, disabled = false, onBusyChange }: {
  api: ClubApi;
  me: Me;
  onSave: (player: Me) => void;
  setup?: boolean;
  disabled?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [handle, setHandle] = useState(setup ? "" : me.member.handle);
  const [name, setName] = useState(me.fullName ?? "");
  const [bio, setBio] = useState(me.member.bio);
  const [check, setCheck] = useState<HandleCheck | null>(null);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const formId = useId();
  const valid = /^[a-z0-9_]{3,20}$/.test(handle);
  const currentHandle = !setup && handle === me.member.handle;
  const state = check?.handle === handle ? check.state : currentHandle ? "current" : "checking";

  useEffect(() => {
    if (!valid || currentHandle) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const { available } = await api.request<{ available: boolean }>(
          "/api/handles/availability?handle=" + encodeURIComponent(handle), { signal: controller.signal },
        );
        if (!controller.signal.aborted) setCheck({ handle, state: available ? "available" : "taken" });
      } catch {
        if (!controller.signal.aborted) setCheck({ handle, state: "error" });
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [api, currentHandle, handle, retry, valid]);

  const canSave = valid && (state === "current" || state === "available");
  const handleStatus = !handle ? "" : !valid ? "Use 3–20 letters, numbers or underscores."
    : state === "checking" ? "Checking availability…"
    : state === "available" ? `@${handle} is available.`
    : state === "taken" ? `@${handle} is taken. Try another handle.`
    : state === "error" ? "Availability check failed." : "";
  async function save() {
    if (saving || disabled || !canSave) return;
    setSaving(true);
    onBusyChange?.(true);
    setError(null);
    setSaved(false);
    try {
      const updated = await api.request<Me>("/api/me", {
        method: "PATCH", body: { handle, fullName: name.trim(), ...(!setup && { bio: bio.trim() }) },
      });
      onSave(updated);
      setSaved(true);
    } catch (failure) {
      if (failure instanceof ApiFailure && failure.code === "HANDLE_TAKEN") {
        setCheck({ handle, state: "taken" });
        requestAnimationFrame(() => input.current?.focus());
      } else setError(failureMessage(failure));
    } finally {
      setSaving(false);
      onBusyChange?.(false);
    }
  }
  return <form className="club-form club-identity-form" onSubmit={event => { event.preventDefault(); void save(); }}
    onChange={() => { setSaved(false); setError(null); }}>
    {setup ? <h1>Choose your handle</h1> : <h2>Profile</h2>}
    <div className="grid gap-1.5">
    <label htmlFor={formId + "-handle"}>Player handle</label>
    <input id={formId + "-handle"} ref={input} value={handle} required maxLength={20}
      autoCapitalize="none" autoComplete="off" autoCorrect="off" spellCheck={false}
      aria-describedby={formId + "-help " + formId + "-status"}
      aria-invalid={Boolean(handle) && (!valid || state === "taken")}
      disabled={saving} onChange={e => {
        const next = e.target.value.trim().replace(/^@/, "").toLowerCase();
        if (handle !== next) { setHandle(next); setCheck(null); }
      }} />
    <small id={formId + "-help"}>Choose 3–20 letters, numbers or underscores. Friends can find you by your @handle.</small>
    <div id={formId + "-status"} role="status" aria-live="polite" className="flex flex-wrap items-center gap-x-3 empty:hidden">
      {handleStatus}
      {state === "error" && valid && <button type="button" className="club-text-button"
        onClick={() => { setCheck(null); setRetry(n => n + 1); }}>Check again</button>}
    </div>
    </div>
    <div className="grid gap-1.5">
    <label htmlFor={formId + "-name"}>Full name (optional)</label>
    <input id={formId + "-name"} value={name} maxLength={32} autoComplete="name"
      aria-describedby={formId + "-name-note"} disabled={saving} onChange={e => setName(e.target.value)} />
    <small id={formId + "-name-note"}>Other players see this name. Leave it blank to use your @handle.</small>
    </div>
    {!setup && <label>About you<textarea value={bio} maxLength={160} disabled={saving}
      onChange={e => setBio(e.target.value)} /></label>}
    <ErrorNotice message={error} />
    {saved && <p className="club-notice" role="status">Your profile is saved.</p>}
    <button className="fs-btn" disabled={saving || disabled || !canSave}>{saving ? "Saving…" : setup ? "Join clubhouse" : "Save profile"}</button>
  </form>;
}
