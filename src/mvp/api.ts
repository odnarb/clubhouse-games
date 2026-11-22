import { localConnectionState, localExportFile, localNativeFetch } from "./local-server";

export class ApiFailure extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiFailure";
  }
}
export type TokenProvider = () => Promise<string>;
export type RequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
};

export class ClubApi {
  constructor(
    private base: string,
    private token: TokenProvider,
    private transport: typeof fetch = fetch,
    private onUnauthorized?: () => void,
  ) {}
  async exportLocalAccountFile(): Promise<string> {
    const result = await localExportFile(await this.token());
    if (result.status === 200 && result.uri) return result.uri;
    if (result.status === 401) this.onUnauthorized?.();
    throw new ApiFailure(result.status, "export_failed", result.status === 429
      ? "Please wait a minute before exporting your account again."
      : "The clubhouse could not prepare your account export. Sign in and try again.");
  }
  async request<T>(
    path: string,
    { method = "GET", body, signal }: RequestOptions = {},
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    try {
      if (signal?.aborted) controller.abort();
      if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
      // Token acquisition can outlive a navigation or a disconnected identity provider.
      let cancelTokenWait: (() => void) | undefined;
      const cancelled = new Promise<never>((_, reject) => {
        cancelTokenWait = () => reject(new DOMException("Aborted", "AbortError"));
        controller.signal.addEventListener("abort", cancelTokenWait, { once: true });
      });
      let token: string;
      try {
        token = await Promise.race([this.token(), cancelled]);
      } finally {
        if (cancelTokenWait) controller.signal.removeEventListener("abort", cancelTokenWait);
      }
      if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
      const transport = localConnectionState().available ? localNativeFetch : this.transport;
      const response = await transport(`${this.base}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
        credentials: "omit",
      });
      let payload: any = null;
      if (response.status !== 204) {
        try {
          payload = await response.json();
        } catch (error) {
          // A response interrupted during navigation must not become typed null data.
          // Keep successful-but-unreadable mutations retryable with their original key.
          if (controller.signal.aborted) throw error;
          if (response.ok)
            throw new ApiFailure(
              0,
              "invalid_response",
              "The clubhouse response was incomplete. Please try again.",
            );
        }
        if (response.ok && payload === null)
          throw new ApiFailure(
            0,
            "invalid_response",
            "The clubhouse response was incomplete. Please try again.",
          );
      }
      if (!response.ok)
        throw new ApiFailure(
          response.status,
          payload?.error?.code ?? "request_failed",
          payload?.error?.message ??
            `The clubhouse could not complete that request (${response.status}).`,
        );
      return payload as T;
    } catch (error) {
      if (error instanceof ApiFailure) {
        if (error.status === 401) this.onUnauthorized?.();
        throw error;
      }
      if (error && typeof error === "object" && "code" in error && error.code === "response_too_large") {
        throw new ApiFailure(0, "response_too_large", path === "/api/me/export"
          ? "Your export is larger than 4 MiB. Open Settings on the PC's LAN site with the same test name and select Export my data."
          : "This response is larger than the local Android app's 4 MiB limit.");
      }
      const authCode =
        error && typeof error === "object" && "error" in error ? String(error.error) : "";
      if (
        ["login_required", "consent_required", "missing_refresh_token", "invalid_grant"].includes(
          authCode,
        )
      ) {
        this.onUnauthorized?.();
        throw new ApiFailure(
          401,
          "session_expired",
          "Your sign-in has expired. Sign in again to return to your saved games.",
        );
      }
      if (controller.signal.aborted)
        throw new ApiFailure(
          0,
          "connection_timeout",
          "The connection timed out. Your game is still on the server. Reconnect and try again.",
        );
      throw new ApiFailure(
        0,
        "connection_failed",
        "Cannot reach the clubhouse. Check your connection and try again.",
      );
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }
}

export const requestId = () =>
  globalThis.crypto?.randomUUID?.() ??
  `request-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
export const failureMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Please try again.";
