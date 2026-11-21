import { useEffect, useRef, useSyncExternalStore } from "react";
import { createRetryableAction } from "./retryableAction";

export function useRetryableAction() {
  const runner = useRef<ReturnType<typeof createRetryableAction> | null>(null);
  runner.current ??= createRetryableAction();
  useEffect(() => () => { runner.current?.clear(); }, []);
  const state = useSyncExternalStore(runner.current.subscribe, runner.current.snapshot);
  return { ...state, run: runner.current.run, retry: runner.current.retry, clear: runner.current.clear };
}
