import { ApiFailure, failureMessage } from "./api";

type Task = () => Promise<void>;
type ActionState = { busy: boolean; error: string | null; canRetry: boolean };

/** An explicit retry retains the original payload and its success behavior. Never retries itself. */
export function createRetryableAction() {
  let state: ActionState = { busy: false, error: null, canRetry: false };
  let failed: Task | null = null;
  let cleared = 0;
  const listeners = new Set<() => void>();
  const publish = (next: ActionState) => { state = next; listeners.forEach((listener) => listener()); };
  const attempt = async (task: Task, retryable = true): Promise<boolean> => {
    if (state.busy) return false;
    const started = cleared;
    failed = null;
    publish({ busy: true, error: null, canRetry: false });
    try {
      await task();
      publish({ busy: false, error: null, canRetry: false });
      return true;
    } catch (error) {
      const current = started === cleared;
      const rejected = error instanceof ApiFailure && error.status >= 400 && error.status < 500
        && error.status !== 408 && error.status !== 429;
      failed = current && retryable && !rejected ? task : null;
      publish({ busy: false, error: current ? failureMessage(error) : null, canRetry: Boolean(failed) });
      return false;
    }
  };
  return {
    snapshot: () => state,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    run: <T>(task: () => Promise<T>, success?: (value: T) => void, options?: { retryable?: boolean }) => {
      const started = cleared;
      return attempt(async () => {
        const value = await task();
        if (started === cleared) success?.(value);
      }, options?.retryable !== false);
    },
    retry: () => failed ? attempt(failed) : Promise.resolve(false),
    clear: () => { cleared++; failed = null; publish({ ...state, error: null, canRetry: false }); },
  };
}
