import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { IconX } from "../fireside/icons";
import { ApiFailure, failureMessage } from "./api";
import { syncDialogScroll } from "../components/dialog-scroll";

export function useRemote<T>(
  load: ((signal: AbortSignal) => Promise<T>) | null,
  interval = 5000,
  merge?: (previous: T | null, next: T) => T,
) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const mergeRef = useRef(merge);
  const [currentLoad, setCurrentLoad] = useState(() => load);
  if (currentLoad !== load) {
    // A changed query or account must not render the previous response, even for one frame.
    setCurrentLoad(() => load);
    setData(null);
    setError(null);
    setLoading(true);
  }
  mergeRef.current = merge;
  const refresh = useCallback(() => setTick((value) => value + 1), []);
  useEffect(() => {
    if (!load) {
      setLoading(false);
      return;
    }
    setLoading(true);
    let live = true;
    let busy = false;
    const controller = new AbortController();
    const run = async () => {
      if (busy || !live) return;
      busy = true;
      try {
        const next = await load(controller.signal);
        if (live) {
          setData((previous) => (mergeRef.current ? mergeRef.current(previous, next) : next));
          setError(null);
        }
      } catch (failure) {
        if (live) {
          if (failure instanceof ApiFailure && [401, 403, 404, 410].includes(failure.status))
            setData(null);
          setError(failureMessage(failure));
        }
      } finally {
        busy = false;
        if (live) setLoading(false);
      }
    };
    void run();
    const timer = setInterval(() => {
      if (document.visibilityState !== "hidden") void run();
    }, interval);
    const resume = () => {
      if (document.visibilityState !== "hidden") void run();
    };
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      live = false;
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [load, interval, tick]);
  return { data, setData, error, loading, refresh };
}

export function ClubDialog({
  title,
  onClose,
  children,
  footer,
  className,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    syncDialogScroll();
    const back = (event: Event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      closeRef.current();
    };
    window.addEventListener("table121:back", back, true);
    return () => {
      window.removeEventListener("table121:back", back, true);
      dialog?.close();
      syncDialogScroll();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={className ? `club-dialog ${className}` : "club-dialog"}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <header>
        <h2 id={titleId}>{title}</h2>
        <button className="club-icon-button" aria-label={`Close ${title}`} onClick={onClose}>
          <IconX />
        </button>
      </header>
      <div className="club-dialog-body">{children}</div>
      {footer && <footer>{footer}</footer>}
    </dialog>
  );
}

export function ErrorNotice({
  message,
  onRetry,
}: {
  message: string | null;
  onRetry?: () => void;
}) {
  if (!message) return null;
  return (
    <div className="club-error" role="alert">
      <p>{message}</p>
      {onRetry && (
        <button className="club-text-button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="club-empty">
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
export function Initials({ name }: { name: string }) {
  return (
    <span className="club-avatar" aria-hidden>
      {name
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
export const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
