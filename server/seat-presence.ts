import type { Seat, SeatRecovery } from "../shared/protocol";
import { other } from "../src/game/engine";
import type { TableDoc } from "./model";
import type { Transaction } from "./store";

const heartbeatInterval = 10_000;
const lostContact = 35_000;
const tournamentGrace = 5 * 60_000;
export const backgroundLeaseMs = 15 * 60_000;

export type TablePresence = {
  gameNo: number;
  started: number;
  seen: Partial<Record<Seat, number>>;
  backgroundUntil?: Partial<Record<Seat, number>>;
  absence: { seat: Seat; since: number } | null;
};

export function needsHeartbeat(p: TablePresence | null, gameNo: number, seat: Seat, now: number) {
  return p?.gameNo !== gameNo || p.seen[seat] === undefined || now - p.seen[seat]! >= heartbeatInterval;
}

export async function observeSeat(tx: Transaction, table: TableDoc, seat: Seat, now: number, background = false) {
  const prior = await tx.get<TablePresence>("tablePresence", table.id);
  const p: TablePresence = prior?.gameNo === table.gameNo ? prior
    : { gameNo: table.gameNo, started: now, seen: {}, absence: null };
  const held = !!p.backgroundUntil?.[seat];
  if (!needsHeartbeat(p, table.gameNo, seat, now) && held === background) return p;
  const rival = other(seat);
  const witnessWasHere = p.seen[seat] !== undefined && now - p.seen[seat]! < lostContact;
  p.seen[seat] = now;
  if (background) (p.backgroundUntil ??= {})[seat] = now + backgroundLeaseMs;
  else if (p.backgroundUntil) delete p.backgroundUntil[seat];
  if ((p.backgroundUntil?.[rival] ?? 0) > now || now - (p.seen[rival] ?? p.started) < lostContact) p.absence = null;
  else if (p.absence?.seat !== rival || !witnessWasHere) p.absence = { seat: rival, since: now };
  tx.set("tablePresence", table.id, p);
  return p;
}

export function seatRecovery(p: TablePresence | null, gameNo: number, tournament: boolean, now: number): SeatRecovery | null {
  if (p?.gameNo !== gameNo || !p.absence) return null;
  if ((p.backgroundUntil?.[p.absence.seat] ?? 0) > now) return null;
  const present = p.seen[other(p.absence.seat)];
  // Neither player checked in throughout a shared outage. No one can claim that time.
  if (present === undefined || now - present >= lostContact) return null;
  const deadline = tournament ? p.absence.since + tournamentGrace : null;
  return { absent: p.absence.seat, deadline, remainingSeconds: deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000)),
    canResolve: deadline !== null && now >= deadline };
}
