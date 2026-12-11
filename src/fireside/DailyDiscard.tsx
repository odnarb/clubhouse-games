import { useEffect, useMemo, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { cardName } from "../game/cards";
import { toggleCribCard } from "./table/crib-selection";
import { dailyDeal, reviewDiscard, validDiscard, type DailyAnswer } from "../game/discard-review";
import { deviceDailyAnswer } from "../online/daily-discard";
import { type ClubApi, failureMessage } from "../mvp/api";
import { useDeviceTheme } from "../display-settings";
import { DiscardComparison } from "./DiscardComparison";
import { PlayingCard } from "./cards";
import { IconChevronRight, IconDeck } from "./icons";
import { Sheet } from "./ui";

type DailyStatus = { day: string; cardIds: string[] | null };
const utcDay = () => new Date().toISOString().slice(0, 10);

export function DailyDiscardEntry({ api, memberId }: { api?: ClubApi; memberId?: string }) {
  const [open, setOpen] = useState(false);
  const device = useDeviceTheme();
  const owner = memberId ?? device?.theme.memberId ?? "guest";
  return (
    <>
      <button
        type="button"
        className="fs-daily-entry"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <IconDeck aria-hidden="true" />
        <span>Daily discard</span>
        <IconChevronRight aria-hidden="true" />
      </button>
      {open && <DailyDiscard key={owner} api={api} owner={owner} onClose={() => setOpen(false)} />}
    </>
  );
}

function DailyDiscard({
  api,
  owner,
  onClose,
}: {
  api?: ClubApi;
  owner: string;
  onClose: () => void;
}) {
  const [date, setDate] = useState(utcDay);
  const [status, setStatus] = useState<DailyStatus | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  const [shareText, setShareText] = useState("");
  useEffect(() => {
    const refreshDate = () => setDate(utcDay());
    const timer = window.setTimeout(
      refreshDate,
      Date.parse(date + "T00:00:00Z") + 86_400_050 - Date.now(),
    );
    document.addEventListener("visibilitychange", refreshDate);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refreshDate);
    };
  }, [date]);
  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    setStatus(null);
    setPicked([]);
    setShareText("");
    setError("");
    async function restore() {
      let current: DailyStatus;
      if (api) {
        current = await api.request<DailyStatus>("/api/me/daily-discard", {
          signal: controller.signal,
        });
        if (!current.cardIds) {
          const saved = await deviceDailyAnswer(owner, current.day).catch(() => null);
          if (saved && validDiscard(dailyDeal(current.day).cards, saved.cardIds))
            current = await api.request<DailyAnswer>("/api/me/daily-discard", {
              method: "POST",
              body: saved,
              signal: controller.signal,
            });
        }
        if (current.cardIds)
          await deviceDailyAnswer(owner, current.day, current.cardIds, true).catch(() => null);
      } else {
        const saved = await deviceDailyAnswer(owner, date);
        current = {
          day: date,
          cardIds:
            saved && validDiscard(dailyDeal(date).cards, saved.cardIds) ? saved.cardIds : null,
        };
      }
      if (alive) setStatus(current);
    }
    void restore().catch((cause) => {
      if (alive) setError(failureMessage(cause));
    });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [api, date, owner, retry]);
  const deal = useMemo(() => status && dailyDeal(status.day), [status?.day]);
  const analysis = useMemo(
    () =>
      deal && status?.cardIds ? reviewDiscard(deal.cards, status.cardIds, deal.ownCrib) : null,
    [deal, status?.cardIds],
  );
  const selection = status?.cardIds ?? picked;
  const toggle = (id: string) => setPicked(toggleCribCard(picked, id));
  async function commit() {
    if (!deal || !status || status.cardIds || saving || !validDiscard(deal.cards, picked)) return;
    setSaving(true);
    setError("");
    try {
      let answer: DailyAnswer | null;
      if (api) {
        answer = await api.request<DailyAnswer>("/api/me/daily-discard", {
          method: "POST",
          body: { day: deal.day, cardIds: picked },
        });
        await deviceDailyAnswer(owner, answer.day, answer.cardIds, true).catch(() => null);
      } else {
        if (deal.day !== utcDay()) {
          setDate(utcDay());
          return;
        }
        answer = await deviceDailyAnswer(owner, deal.day, picked);
      }
      if (answer) setStatus((prev) => (prev?.day === answer.day ? answer : prev));
    } catch (cause) {
      setError(failureMessage(cause));
    } finally {
      setSaving(false);
    }
  }
  async function share() {
    if (!analysis || !deal) return;
    const text =
      "Table121 Daily discard · " +
      deal.day +
      " UTC · " +
      (deal.ownCrib ? "My crib" : "Their crib") +
      ". I threw " +
      analysis.chosen.cards.map(cardName).join(" and ") +
      ".";
    try {
      if (Capacitor.isNativePlatform()) await Share.share({ title: "Daily discard", text });
      else if (navigator.share) await navigator.share({ title: "Daily discard", text });
      else setShareText(text);
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === "AbortError")) setShareText(text);
    }
  }
  return (
    <Sheet title="Daily discard" icon={IconDeck} onClose={onClose}>
      <div className="fs-study">
        {error && (
          <p role="alert">
            {error}{" "}
            <button className="fs-study-text" onClick={() => setRetry((n) => n + 1)}>
              Reload hand
            </button>
          </p>
        )}
        {!status && !error && <p role="status">Opening today’s hand…</p>}
        {deal && (
          <>
            <p className="fs-study-date">
              {new Date(deal.day + "T12:00:00Z").toLocaleDateString(undefined, {
                timeZone: "UTC",
                month: "long",
                day: "numeric",
              })}{" "}
              · UTC
            </p>
            <h3>{deal.ownCrib ? "Two for your crib" : "Two for their crib"}</h3>
            <p>{analysis ? "Your discard is saved." : "Which two would you throw?"}</p>
            <div className="fs-study-deal" role="group" aria-label="Six-card deal">
              {deal.cards.map((card) => (
                <button
                  type="button"
                  key={card.id}
                  aria-label={cardName(card)}
                  aria-pressed={selection.includes(card.id)}
                  disabled={
                    !!analysis || saving || (selection.length === 2 && !selection.includes(card.id))
                  }
                  onClick={() => toggle(card.id)}
                >
                  <PlayingCard card={card} width="100%" />
                </button>
              ))}
            </div>
            {analysis ? (
              <>
                <DiscardComparison review={analysis} />
                <button type="button" onClick={share} className="fs-btn-outline">
                  Share my throw
                </button>
                {shareText && (
                  <textarea
                    aria-label="Your throw to share"
                    className="fs-input"
                    value={shareText}
                    readOnly
                    onFocus={(e) => e.currentTarget.select()}
                  />
                )}
              </>
            ) : (
              <button
                type="button"
                className="fs-btn"
                disabled={saving || selection.length !== 2}
                onClick={commit}
              >
                {saving ? "Saving…" : "Commit discard"}
              </button>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
