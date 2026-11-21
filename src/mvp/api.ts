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
  async request<T>(
    path: string,
    { method = "GET", body, signal }: RequestOptions = {},
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) controller.abort();
    try {
      const token = await this.token();
      const transport = this.transport;
      const response = await transport(`${this.base}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
        credentials: "omit",
      });
      const payload = response.status === 204 ? null : await response.json().catch(() => null);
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
