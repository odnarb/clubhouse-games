import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Auth0Provider, useAuth0 } from "@auth0/auth0-react";
import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { App as NativeApp } from "@capacitor/app";
import { isAuthCallback } from "./config";
import { onlineConfig, SessionContext, type Session } from "./session";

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

export default function Auth0Session({ children }: { children: ReactNode }) {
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
