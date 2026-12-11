import { createContext, lazy, Suspense, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import { ClubApi } from "./api";
import { clientConfig } from "./config";
import { initializeLocalConnection, localConnectionState } from "./local-server";
import { newWifiPlayerCode, readWifiPlayer, validWifiPlayer, writeWifiPlayer } from "./wifi-player";

const Auth0Session = lazy(() => import("./Auth0Session"));

export let onlineConfig = clientConfig(
  import.meta.env,
  window.location,
  Capacitor.isNativePlatform(),
);
export type Session = {
  authenticated: boolean;
  loading: boolean;
  error: string | null;
  name?: string;
  email?: string;
  development: boolean;
  signIn: (signup?: boolean) => Promise<void>;
  signOut: () => Promise<void>;
  token: () => Promise<string>;
  createLocalPlayer?: () => void;
  restoreLocalProfile?: (code: string) => Promise<void>;
};
export const SessionContext = createContext<Session | null>(null);
export const useSession = () => {
  const session = useContext(SessionContext);
  if (!session) throw new Error("Clubhouse session is missing");
  return session;
};

function DevelopmentSession({ children }: { children: ReactNode }) {
  const host = onlineConfig.localNative ? onlineConfig.apiUrl : undefined;
  const rememberedPlayer = () => {
    try { return readWifiPlayer(host); } catch { return ""; }
  };
  const [name, setName] = useState(rememberedPlayer);
  const saveName = (value: string) => {
    const clean = value.trim();
    if (clean && !validWifiPlayer(clean)) return;
    setName(clean);
    try {
      writeWifiPlayer(clean, host, name);
    } catch {
      /* Optional test identity persistence. */
    }
  };
  const value = useMemo<Session>(
    () => ({
      authenticated: Boolean(name),
      loading: false,
      error: null,
      name,
      development: true,
      restoreLocalProfile: async (code) => {
        const credential = code.trim();
        const api = new ClubApi(onlineConfig.apiUrl, async () => `dev:${credential}`);
        await api.request("/api/me/restore");
        saveName(credential);
      },
      createLocalPlayer: () => {
        saveName(rememberedPlayer() || newWifiPlayerCode());
      },
      signIn: async () => saveName(""),
      signOut: async () => saveName(""),
      token: async () => `dev:${name}`,
    }),
    [name, host],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function ClubSession({ children }: { children: ReactNode }) {
  const [initialized, setInitialized] = useState(false);
  useEffect(() => {
    let active = true;
    void initializeLocalConnection().then(() => {
      onlineConfig = clientConfig(import.meta.env, window.location, Capacitor.isNativePlatform(), localConnectionState());
      if (active) setInitialized(true);
    });
    return () => { active = false; };
  }, []);
  if (!initialized) return null;
  if (onlineConfig.development) return <DevelopmentSession>{children}</DevelopmentSession>;
  if (!onlineConfig.ready)
    return (
      <SessionContext.Provider
        value={{
          authenticated: false,
          loading: false,
          error: null,
          development: false,
          signIn: async () => {},
          signOut: async () => {},
          token: async () => {
            throw new Error("Online play is not configured");
          },
        }}
      >
        {children}
      </SessionContext.Provider>
    );
  return (
    <Suspense fallback={null}>
      <Auth0Session>{children}</Auth0Session>
    </Suspense>
  );
}
