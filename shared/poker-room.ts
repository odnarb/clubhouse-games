import type { PokerView } from "./poker";

export type PokerRoomPlayer = { id: string; name: string; bot: boolean };
export type PokerSpectator = { id: string; name: string; seatRequested: boolean };

export type PokerRoomView = {
  code: string;
  revision: number;
  hostId: string;
  viewerId: string;
  viewerRole: "player" | "spectator";
  spectators: PokerSpectator[];
  canTakeSeat: boolean;
  status: "waiting" | "playing" | "closed";
  players: PokerRoomPlayer[];
  game: PokerView | null;
};
