import type { ActionRequest, TableAction, TableSnapshot } from "../../shared/protocol";
import { other } from "../game/engine";
import { ApiFailure, type ClubApi } from "./api";

/** A simultaneous pair of discards or show acknowledgments can arrive at the same revision. */
function opponentActedFirst(before: TableSnapshot, after: TableSnapshot, action: TableAction) {
  const seat = before.seat;
  const game = before.game;
  const current = after.game;
  if (!seat || !game || !current || after.seat !== seat || after.id !== before.id ||
      after.status !== "playing" || after.gameNo !== before.gameNo || current.hand !== game.hand ||
      current.phase !== game.phase || !after.availableActions.includes(action.type)) return false;

  const opponent = other(seat);
  if (action.type === "discard") {
    return current.phase === "discard" && !game.discarded[opponent] && current.discarded[opponent]
      && action.cardIds.every(id => after.legalCardIds.includes(id));
  }
  return action.type === "continue" && current.phase === "show" && !!game.show
    && current.show?.index === game.show.index && !before.acknowledged.includes(opponent)
    && after.acknowledged.includes(opponent);
}

export async function sendTableAction(api: Pick<ClubApi, "request">, table: TableSnapshot, input: ActionRequest) {
  const path = `/api/tables/${encodeURIComponent(table.id)}`;
  const post = (revision: number) => api.request<TableSnapshot>(`${path}/actions`, {
    method: "POST", body: { ...input, revision },
  });
  try {
    return await post(input.revision);
  } catch (error) {
    if (!(error instanceof ApiFailure) || error.code !== "REVISION_CONFLICT" ||
        (input.action.type !== "discard" && input.action.type !== "continue")) throw error;
    const latest = await api.request<TableSnapshot>(path);
    if (!opponentActedFirst(table, latest, input.action)) throw error;
    return post(latest.revision);
  }
}
