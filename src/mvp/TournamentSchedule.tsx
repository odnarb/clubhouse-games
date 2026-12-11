import { useState } from "react";
import type { Tournament, TournamentScheduleInput } from "../../shared/protocol";

const fiveMinutes = 5 * 60_000;
const zoneFormatter = new Intl.DateTimeFormat("en-US", { timeZoneName: "short" });
const hourFormatter = new Intl.DateTimeFormat(undefined, { hour: "numeric", hour12: true });

function zoneAt(date: Date) {
  return zoneFormatter.formatToParts(date).find(part => part.type === "timeZoneName")?.value ?? "";
}

function localDay(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function hourStart(date: Date) {
  return date.getTime() - date.getMinutes() * 60_000 - date.getSeconds() * 1000 - date.getMilliseconds();
}

function availableSlots(day: string, earliest: number) {
  const start = new Date(day + "T00:00:00");
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const slots: Date[] = [];
  // Walk real instants so the spring gap is skipped and both autumn hours remain selectable.
  for (let at = Math.max(start.getTime(), earliest); at < end.getTime(); at += fiveMinutes) {
    slots.push(new Date(at));
  }
  return slots;
}

export function ScheduledTime({ at }: { at: string }) {
  const date = new Date(at);
  return (
    <time dateTime={at}>
      {date.toLocaleString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })} {zoneAt(date)}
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
  const date = value ? new Date(value) : null;
  const earliest = (Math.floor(Date.now() / fiveMinutes) + 1) * fiveMinutes;
  const day = date ? localDay(date) : "";
  const slots = day ? availableSlots(day, earliest) : [];
  // Keep a previously saved minute visible until the host explicitly changes it.
  if (date && !slots.some(slot => slot.getTime() === date.getTime())) {
    slots.push(date);
    slots.sort((a, b) => a.getTime() - b.getTime());
  }
  const hours = new Map<number, Date[]>();
  for (const slot of slots) {
    const key = hourStart(slot);
    const hour = hours.get(key);
    if (hour) hour.push(slot);
    else hours.set(key, [slot]);
  }
  const minutes = date ? hours.get(hourStart(date)) : undefined;
  function changeDay(nextDay: string) {
    if (!nextDay) return onChange("");
    const choices = availableSlots(nextDay, earliest);
    if (!choices.length) return;
    const previous = date ?? new Date(earliest);
    const clock = (d: Date) => d.getHours() * 60 + d.getMinutes();
    const next = choices.find(slot => clock(slot) >= clock(previous)) ?? choices[0];
    onChange(next.toISOString());
  }
  return (
    <fieldset className="tour-start-picker">
      <legend>Start time (optional)</legend>
      <label className="tour-start-date">Date
        <input type="date" className="fs-input" aria-label="Start date" value={day}
          min={localDay(new Date(earliest))} max="9999-12-31" onChange={event => changeDay(event.target.value)} />
      </label>
      {date && <>
        <label>Hour
          <select className="fs-input" aria-label="Start hour" value={hourStart(date)} onChange={event => {
            const choices = hours.get(Number(event.target.value))!;
            onChange((choices.find(slot => slot.getMinutes() === date.getMinutes()) ?? choices[0]).toISOString());
          }}>
            {Array.from(hours, ([key, [first]]) => <option key={key} value={key}>
              {hourFormatter.format(first)} {zoneAt(first)}
            </option>)}
          </select>
        </label>
        <label>Minute
          <select className="fs-input" aria-label="Start minute" value={value} onChange={event => onChange(event.target.value)}>
            {minutes?.map(slot => <option key={slot.getTime()} value={slot.toISOString()}
              disabled={slot.getTime() < earliest || slot.getTime() % fiveMinutes !== 0}>
              {String(slot.getMinutes()).padStart(2, "0")}
            </option>)}
          </select>
        </label>
        <button type="button" className="tour-clear-time" onClick={() => onChange("")}>Clear start time</button>
      </>}
      {!date && <p className="tour-start-note">Leave blank to start when all seats fill.</p>}
    </fieldset>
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
  const [draft, setDraft] = useState<{ at: string; revision: number } | null>(null);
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
            at: tournament.scheduledStartAt ?? "",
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
            scheduledStartAt: eligible && draft.at ? draft.at : null,
            scheduleRevision: draft.revision,
          },
          () => setDraft(null),
        );
      }}
    >
      {eligible ? (
        <StartTimeField
          value={draft.at}
          onChange={(at) => {
            clearError();
            setDraft({ ...draft, at });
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
