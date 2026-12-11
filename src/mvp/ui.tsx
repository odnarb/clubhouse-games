import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { IconChevronLeft, IconX } from "../fireside/icons";
import { ApiFailure, failureMessage } from "./api";
import { syncDialogScroll } from "../components/dialog-scroll";
import { useSwipeDismiss } from "../components/use-swipe-dismiss";
import { avatarInitials } from "../member-labels";

export function useRemote<T>(
  load: ((signal: AbortSignal) => Promise<T>) | null,
  interval: number | null = 5000,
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
    const timer = interval === null ? null : setInterval(() => {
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
      if (timer !== null) clearInterval(timer);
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
  backLabel,
  role,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  backLabel?: string;
  role?: "dialog" | "alertdialog";
}) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const dismissRef = useSwipeDismiss(ref, onClose, { viewKey: title });
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    syncDialogScroll();
    const back = (event: Event) => {
      const openDialogs = document.querySelectorAll("dialog[open]");
      if (openDialogs[openDialogs.length - 1] !== dialog) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closeRef.current();
    };
    window.addEventListener("table121:back", back, true);
    return () => {
      window.removeEventListener("table121:back", back, true);
      dialog?.close();
      syncDialogScroll();
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={dismissRef}
      role={role}
      className={className ? `club-dialog ${className}` : "club-dialog"}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
      }}
    >
      <header data-swipe-handle>
        {backLabel && <button type="button" className="club-icon-button" aria-label={backLabel} onClick={onClose}>
          <IconChevronLeft />
        </button>}
        <h2 id={titleId}>{title}</h2>
        {!backLabel && <button className="club-icon-button" aria-label={`Close ${title}`} onClick={onClose}>
          <IconX />
        </button>}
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
      {avatarInitials(name)}
    </span>
  );
}
export const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
