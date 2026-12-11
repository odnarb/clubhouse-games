import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Me } from "../shared/protocol";
import { getWorld, ME_ID, syncPracticeMember } from "./online/world";
import { DEVICE_THEME_KEY, guestTheme, memberTheme, readTheme, type DeviceTheme } from "./fireside/device-theme";
import { SettingSwitch } from "./fireside/SettingSwitch";
import { ReadingAndPlaySettings } from "./fireside/ReadingAndPlaySettings";
import { useTablePreferences, useMotionScale } from "./fireside/table-preferences";

const storageKey = "table121.largeCards";
export function readLargeMode(): boolean {
  try { return localStorage.getItem(storageKey) === "true"; } catch { return false; }
}
const DisplaySettings = createContext<{ largeCards: boolean; setLargeCards: (enabled: boolean) => void } | null>(null);
const ThemeSettings = createContext<{ theme: DeviceTheme; getTheme: () => DeviceTheme; saveTheme: (theme: DeviceTheme) => void } | null>(null);

export function DisplaySettingsProvider({ children }: { children: ReactNode }) {
  const { contrastFaces, biggerText } = useTablePreferences();
  const motion = useMotionScale();
  useLayoutEffect(() => {
    const { dataset } = document.documentElement;
    dataset.cardFaces = contrastFaces ? "contrast" : "theme";
    dataset.tableText = biggerText ? "larger" : "normal";
    dataset.tableMotion = motion === 0 ? "reduced" : motion < 1 ? "fast" : "standard";
  }, [contrastFaces, biggerText, motion]);
  const [theme, setTheme] = useState(() => {
    let stored = null;
    try { stored = localStorage.getItem(DEVICE_THEME_KEY); } catch { /* Storage is optional. */ }
    return readTheme(stored, getWorld().settings.felt);
  });
  const latestTheme = useRef(theme);
  const getTheme = useCallback(() => latestTheme.current, []);
  const saveTheme = useCallback((next: DeviceTheme) => {
    latestTheme.current = next;
    setTheme(next);
    try { localStorage.setItem(DEVICE_THEME_KEY, JSON.stringify(next)); } catch { /* Still applies in memory. */ }
  }, []);
  const [largeCards, setPreference] = useState(readLargeMode);
  useLayoutEffect(() => {
    document.documentElement.dataset.felt = theme.felt;
    return () => { delete document.documentElement.dataset.felt; };
  }, [theme.felt]);
  useLayoutEffect(() => {
    document.documentElement.dataset.largeCards = String(largeCards);
    return () => { delete document.documentElement.dataset.largeCards; };
  }, [largeCards]);
  const setLargeCards = (enabled: boolean) => {
    setPreference(enabled);
    try {
      localStorage.setItem(storageKey, String(enabled));
    } catch {
      // Still apply the preference for this session when storage is unavailable.
    }
  };
  return <DisplaySettings.Provider value={{ largeCards, setLargeCards }}>
    <ThemeSettings.Provider value={{ theme, saveTheme, getTheme }}>{children}</ThemeSettings.Provider>
  </DisplaySettings.Provider>;
}

export const useDeviceTheme = () => useContext(ThemeSettings);
export const useDeviceMemberId = () => useDeviceTheme()?.theme.memberId ?? ME_ID;

export function useClubhouseFelt(me: Me | null, signedOut: boolean) {
  const device = useDeviceTheme();
  const current = device?.theme;
  const resolved = current && (me
    ? memberTheme(current, me.settings.felt, me.membership.tier, me.member.id)
    : guestTheme(current));
  useLayoutEffect(() => {
    if (signedOut || me?.needsHandle) syncPracticeMember(null);
    else if (me) syncPracticeMember(me.member);
  }, [signedOut, me]);
  useLayoutEffect(() => {
    if ((me || signedOut) && resolved && current && (resolved.felt !== current.felt || resolved.chosen !== current.chosen || resolved.tier !== current.tier || resolved.memberId !== current.memberId)) {
      device?.saveTheme(resolved);
    }
  }, [device, current, resolved, me, signedOut]);
  return resolved?.felt ?? me?.settings.felt ?? "green";
}

export function useLargeCards() {
  return useContext(DisplaySettings)?.largeCards ?? false;
}

export function DevicePlaySettings({ soundEnabled = true }: { soundEnabled?: boolean }) {
  const actor = useDeviceMemberId();
  const settings = useContext(DisplaySettings);
  if (!settings) return null;
  return <div className="fs-device-table-settings"><SettingSwitch title="Large mode" detail="Enlarges the clubhouse and hides the board for bigger cards during play."
    checked={settings.largeCards} onChange={settings.setLargeCards} /><ReadingAndPlaySettings soundEnabled={soundEnabled} actor={actor} /></div>;
}
