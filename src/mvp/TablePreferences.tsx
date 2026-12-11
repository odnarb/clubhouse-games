import { useState } from "react";
import type { Me } from "../../shared/protocol";
import { SettingSwitch } from "../fireside/SettingSwitch";
import { DevicePlaySettings } from "../display-settings";
import { TableThemePicker } from "../fireside/TableThemePicker";
import { ClubApi, failureMessage } from "./api";
import { ErrorNotice } from "./ui";

const preferences = [
  ["sound", "Sound effects"],
  ["haptics", "Vibration"],
  ["voice", "Read hand scores aloud"],
  ["hints", "Guided hints"],
] as const;

export function TablePreferences({ api, me, onChange, showHints }: {
  api: ClubApi;
  me: Me;
  onChange: (me: Me) => void;
  showHints: boolean;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (settings: Partial<Me["settings"]>) => {
    setSaving(true);
    setError(null);
    try {
      const updated = await api.request<Me>("/api/me", { method: "PATCH", body: { settings } });
      onChange(updated);
      return updated;
    } catch (failure) {
      setError(failureMessage(failure));
      return null;
    } finally {
      setSaving(false);
    }
  };
  return (
    <fieldset className="club-table-preferences" disabled={saving} aria-busy={saving}>
      <legend>Your preferences</legend>
      <TableThemePicker disabled={saving} onAccountChange={felt => save({ felt })} />
      <div className="club-table-preference-list">
        <DevicePlaySettings soundEnabled={me.settings.sound} />
        {preferences.filter(([key]) => key !== "hints" || showHints).map(([key, label]) => (
          <SettingSwitch key={key} title={label} checked={me.settings[key]} onChange={value => void save({ [key]: value })} />
        ))}
      </div>
      <ErrorNotice message={error} />
    </fieldset>
  );
}
