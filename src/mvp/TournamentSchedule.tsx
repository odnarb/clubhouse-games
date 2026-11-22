import { useState } from "react";
import type { Tournament, TournamentScheduleInput } from "../../shared/protocol";

function localMinute(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function ScheduledTime({ at }: { at: string }) {
  return (
    <time dateTime={at}>
      {new Date(at).toLocaleString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      })}
    </time>
  );
}

export function StartTimeField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label>
      Start time (optional)
      <input
        type="datetime-local"
        value={value}
        min={localMinute(new Date())}
        max="9999-12-31T23:59"
        onChange={(event) => {
          const field = event.currentTarget;
          const date = new Date(field.value);
          const valid =
            !field.value || (Number.isFinite(date.getTime()) && localMinute(date) === field.value);
          field.setCustomValidity(valid ? "" : "Choose a time that exists in your time zone.");
          onChange(field.value);
        }}
      />
      <span className="tour-field-note">
        {Intl.DateTimeFormat().resolvedOptions().timeZone}. Leave blank to start when all seats
        fill.
      </span>
    </label>
  );
}

export function EditTournamentSchedule({
  tournament,
  busy,
  eligible,
  save,
  clearError,
}: {
  tournament: Tournament;
  busy: boolean;
  eligible: boolean;
  save: (change: TournamentScheduleInput, done: () => void) => void;
  clearError: () => void;
}) {
  const [draft, setDraft] = useState<{ local: string; revision: number } | null>(null);
  if (!draft)
    return (
      <button
        type="button"
        className="re-button-secondary tour-schedule-toggle"
        disabled={busy}
        aria-expanded={false}
        onClick={() => {
          clearError();
          setDraft({
            local: tournament.scheduledStartAt
              ? localMinute(new Date(tournament.scheduledStartAt))
              : "",
            revision: tournament.scheduleRevision ?? 0,
          });
        }}
      >
        {tournament.scheduledStartAt ? "Change start time" : "Set a start time"}
      </button>
    );
  const close = () => {
    clearError();
    setDraft(null);
  };
  return (
    <form
      className="tour-schedule-form"
      aria-label="Change tournament start time"
      onSubmit={(event) => {
        event.preventDefault();
        save(
          {
            scheduledStartAt: eligible && draft.local ? new Date(draft.local).toISOString() : null,
            scheduleRevision: draft.revision,
          },
          () => setDraft(null),
        );
      }}
    >
      {eligible ? (
        <StartTimeField
          value={draft.local}
          onChange={(local) => {
            clearError();
            setDraft({ ...draft, local });
          }}
        />
      ) : (
        <p>You can remove the scheduled time and start when all seats fill.</p>
      )}
      <div className="tour-detail-actions">
        <button className="re-button" disabled={busy}>
          {busy ? "Saving…" : "Save start time"}
        </button>
        <button type="button" className="re-button-secondary" onClick={close}>
          Cancel edit
        </button>
      </div>
    </form>
  );
}
