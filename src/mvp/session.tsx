import { createContext, lazy, Suspense, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import { clientConfig } from "./config";
import { initializeLocalConnection, localConnectionState } from "./local-server";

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
  setDevelopmentUser?: (name: string) => void;
};
export const SessionContext = createContext<Session | null>(null);
export const useSession = () => {
  const session = useContext(SessionContext);
  if (!session) throw new Error("Clubhouse session is missing");
  return session;
};

function DevelopmentSession({ children }: { children: ReactNode }) {
  // Only non-secret, emulator test names are persisted. Production tokens stay in memory.
  const identityKey = onlineConfig.localNative ? `table121.dev.player:${onlineConfig.apiUrl}` : "table121.dev.player";
  const identityStorage = () => onlineConfig.localNative ? localStorage : sessionStorage;
  const [name, setName] = useState(() => {
    try {
      const value = identityStorage().getItem(identityKey) ?? "";
      return /^[a-zA-Z0-9_-]{1,40}$/.test(value) ? value : "";
    } catch {
      return "";
    }
  });
  const saveName = (value: string) => {
    const clean = value.trim();
    if (clean && !/^[a-zA-Z0-9_-]{1,40}$/.test(clean)) return;
    setName(clean);
    try {
      if (clean) identityStorage().setItem(identityKey, clean);
      else identityStorage().removeItem(identityKey);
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
      setDevelopmentUser: saveName,
      signIn: async () => saveName(""),
      signOut: async () => saveName(""),
      token: async () => `dev:${name}`,
    }),
    [name],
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
    <Suspense fallback={<main className="club-page" role="status">Opening the clubhouse…</main>}>
      <Auth0Session>{children}</Auth0Session>
    </Suspense>
  );
}
