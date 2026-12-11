import { createContext, useContext } from "react";
import { SettingSwitch } from "./fireside/SettingSwitch";

const key = "table121.offlineMode";

export function readOfflineMode(): boolean {
  try {
    return localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

export function rememberOfflineMode(offline: boolean) {
  try {
    localStorage.setItem(key, String(offline));
  } catch {
    // The switch still works for this session if storage is unavailable.
  }
}

export const PlayModeContext = createContext<{ offline: boolean; setOffline: (offline: boolean) => void } | null>(null);

export function OfflineModeSetting() {
  const mode = useContext(PlayModeContext);
  if (!mode) return null;
  return (
    <SettingSwitch
      title="Offline mode"
      detail={mode.offline
        ? "Your opponents are bots. These games are saved on this device."
        : "Play with bots, even without Wi-Fi. Your live games stay saved."}
      checked={mode.offline}
      onChange={mode.setOffline}
    />
  );
}
