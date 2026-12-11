import type { MatchRecord } from "../shared/protocol";
import { other, scoreOf } from "../src/game/engine";
import type { RecordDoc, TableDoc } from "./model";
import { seatOf } from "./table-setup";

/** Read only cards that this player could see in the surviving final table. */
export function retainedHand(record: RecordDoc, table: TableDoc | null): MatchRecord["retainedHand"] {
  if (table?.status !== "finished" || table.gameNo !== record.gameNo || table.settledGameNo !== record.gameNo) return;
  const game = table.game, seat = seatOf(table, record.memberId);
  if (!seat || game?.phase !== "game-over" || table.seats[other(seat)] !== record.opponentId) return;
  if (table.endReason !== record.reason || game.winner !== (record.won ? seat : other(seat))) return;
  if (scoreOf(game, seat) !== record.you || scoreOf(game, other(seat)) !== record.them) return;

  return {
    number: game.hand,
    dealer: game.dealer === seat ? "you" : "opp",
    own: game.hands[seat],
    starter: game.starter,
    // All three counts exist in the engine before any of them has reached the table.
    shown: (game.show?.steps.slice(0, game.show.index + 1) ?? []).map(step => ({
      owner: step.owner === seat ? "you" : "opp", isCrib: step.isCrib, cards: step.cards,
    })),
  };
}
