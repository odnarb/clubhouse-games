import { dailyDeal, validDiscard, type DailyAnswer } from "../game/discard-review";

/** A read/write transaction makes the first offline choice win across tabs. A server result
 * replaces an offline choice if another device already answered for that account. */
export function deviceDailyAnswer(
  owner: string,
  day: string,
  cards?: string[],
  authoritative = false,
): Promise<DailyAnswer | null> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("table121.daily-discard", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("answers");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const transaction = db.transaction("answers", cards ? "readwrite" : "readonly");
      const store = transaction.objectStore("answers");
      const key = [owner, day];
      const request = store.get(key);
      let result: DailyAnswer | null = null;
      request.onsuccess = () => {
        const saved = request.result;
        result = saved?.day === day && validDiscard(dailyDeal(day).cards, saved.cardIds) ? saved : null;
        if (cards && (!result || authoritative)) {
          result = { day, cardIds: cards };
          store.put(result, key);
        }
      };
      transaction.oncomplete = () => {
        db.close();
        resolve(result);
      };
      transaction.onabort = () => {
        db.close();
        reject(transaction.error);
      };
    };
  });
}
