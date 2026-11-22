import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Auth0Provider, useAuth0 } from "@auth0/auth0-react";
import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { App as NativeApp } from "@capacitor/app";
import { clientConfig, isAuthCallback } from "./config";
import { initializeLocalConnection, localConnectionState } from "./local-server";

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
const SessionContext = createContext<Session | null>(null);
export const useSession = () => {
  const session = useContext(SessionContext);
  if (!session) throw new Error("Clubhouse session is missing");
  return session;
};

function AuthSession({ children }: { children: ReactNode }) {
  const auth = useAuth0();
  const [callbackError, setCallbackError] = useState<string | null>(null);
  const native = Capacitor.isNativePlatform();
  useEffect(() => {
    if (!native) return;
    let cancelled = false;
    let processing: string | null = null;
    const receive = async (url: string) => {
      if (!isAuthCallback(url, onlineConfig.redirectUri) || processing === url) return;
      processing = url;
      const parsed = new URL(url);
      if (
        parsed.searchParams.has("state") &&
        (parsed.searchParams.has("code") || parsed.searchParams.has("error"))
      ) {
        try {
          await auth.handleRedirectCallback(url);
        } catch {
          if (!cancelled) setCallbackError("Sign-in could not finish. Please sign in again.");
        }
      }
      try {
        await Browser.close();
      } catch {
        /* Android Custom Tabs closes when the callback opens this app. */
      }
    };
    const listener = NativeApp.addListener("appUrlOpen", ({ url }) => {
      void receive(url);
    });
    void NativeApp.getLaunchUrl().then((result) => {
      if (result?.url) void receive(result.url);
    });
    return () => {
      cancelled = true;
      void listener.then((handle) => handle.remove());
    };
  }, [native, auth.handleRedirectCallback]);
  const value = useMemo<Session>(
    () => ({
      authenticated: auth.isAuthenticated,
      loading: auth.isLoading,
      error: callbackError ?? (auth.error ? "Sign-in could not finish. Please try again." : null),
      name: auth.user?.name,
      email: auth.user?.email,
      development: false,
      token: async () => {
        const token = await auth.getAccessTokenSilently();
        if (!token) throw { error: "login_required" };
        return token;
      },
      signIn: async (signup = false) => {
        setCallbackError(null);
        await auth.loginWithRedirect({
          authorizationParams: { ...(signup ? { screen_hint: "signup" } : {}) },
          ...(native
            ? {
                openUrl: async (url: string) => {
                  await Browser.open({ url, windowName: "_self" });
                },
              }
            : {}),
        });
      },
      signOut: async () => {
        await auth.logout({
          logoutParams: { returnTo: onlineConfig.redirectUri },
          ...(native
            ? {
                openUrl: async (url: string) => {
                  await Browser.open({ url, windowName: "_self" });
                },
              }
            : {}),
        });
      },
    }),
    [auth, callbackError, native],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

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
    <Auth0Provider
      domain={onlineConfig.domain}
      clientId={onlineConfig.clientId}
      cacheLocation="memory"
      useRefreshTokens
      useRefreshTokensFallback={!Capacitor.isNativePlatform()}
      authorizationParams={{
        redirect_uri: onlineConfig.redirectUri,
        audience: onlineConfig.audience,
        scope: "openid profile email offline_access",
      }}
      onRedirectCallback={() => {
        if (!Capacitor.isNativePlatform()) window.history.replaceState({}, document.title, "/");
      }}
    >
      <AuthSession>{children}</AuthSession>
    </Auth0Provider>
  );
}
