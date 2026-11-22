import type { GameState, Player } from "../src/game/engine";
import type {
  CoachResponse,
  CoachChoice,
  MatchType,
  MemberSettings,
  Membership,
  Stats,
  Visibility,
} from "../shared/protocol";
import type { CoachPosition } from "../src/game/coach";

export type CoachUsageDoc = { id: string; memberId: string; month: string; used: number };
export type CoachAnalysisDoc = {
  id: string;
  actorId: string;
  fingerprint: string;
  response: CoachResponse;
  createdAt: string;
  tableName?: string;
  gameNo?: number;
  position?: CoachPosition;
  decisionId?: string;
  note?: string;
  bookmarked?: boolean;
};
export type CoachDecisionDoc = {
  id: string;
  actorId: string;
  tableId: string;
  gameNo: number;
  action: CoachChoice | null;
  recordedAt: string | null;
};

export type MemberDoc = {
  id: string;
  erasedAt?: string;
  authSubject: string;
  displayName: string;
  handle: string;
  bio: string;
  joinedAt: string;
  lastSeenAt: string;
  membership: Membership;
  settings: MemberSettings;
  stats: Stats;
  blockedMemberIds: string[];
};
export type FriendshipDoc = {
  id: string;
  memberIds: string[];
  fromId: string;
  toId: string;
  status: "pending" | "accepted" | "declined";
  createdAt: string;
  updatedAt: string;
};
export type InviteDoc = {
  id: string;
  tableId: string;
  fromId: string;
  toId: string;
  status: "pending" | "accepted" | "declined" | "expired";
  createdAt: string;
  expiresAt: string;
};
export type Processed = { actorId: string; fingerprint: string };
export type TableDoc = {
  id: string;
  creationFingerprint?: string;
  name: string;
  hostId: string;
  visibility: Visibility;
  target: 61 | 121;
  spectators: boolean;
  matchType?: MatchType;
  status: "waiting" | "playing" | "finished" | "closed";
  seats: Record<Player, string | null>;
  memberIds: string[];
  invitedMemberIds: string[];
  game: GameState | null;
  revision: number;
  gameNo: number;
  settledGameNo: number;
  acknowledged: Player[];
  rematchRequested: Player[];
  endReason: "completed" | "forfeit" | null;
  createdAt: string;
  updatedAt: string;
  processed: Record<string, Processed>;
  tournamentId: string | null;
};
export type MessageDoc = {
  id: string;
  tableId: string;
  fromId: string;
  text: string;
  createdAt: string;
};
export type ReportDoc = {
  id: string;
  fromId: string;
  memberId: string;
  tableId: string | null;
  reason: string;
  status: "open" | "reviewed" | "dismissed";
  createdAt: string;
  reviewedAt?: string;
  operatorLabel?: string;
  reviewNote?: string;
};
export type RecordDoc = {
  scorecard?: import("../src/game/scorecard").HandLedger[];
  id: string;
  memberId: string;
  tableId: string;
  gameNo: number;
  opponentId: string;
  you: number;
  them: number;
  won: boolean;
  skunk: boolean;
  reason: "completed" | "forfeit";
  completedAt: string;
  matchType?: MatchType;
};
export type TournamentMatchDoc = {
  id: string;
  tableId: string;
  playerIds: [string, string];
  winnerId: string | null;
  scores: [number, number] | null;
};
export type TournamentDoc = {
  id: string;
  creationFingerprint?: string;
  name: string;
  hostId: string;
  visibility: Visibility;
  size: 4 | 8;
  target: 61 | 121;
  spectators: boolean;
  matchType?: MatchType;
  entryFee: 0;
  scheduledStartAt?: string | null;
  scheduleRevision?: number;
  status: "registering" | "running" | "complete" | "cancelled";
  entrantIds: string[];
  invitedMemberIds: string[];
  // Firestore cannot store arrays directly inside arrays.
  rounds: { matches: TournamentMatchDoc[] }[];
  championId: string | null;
  createdAt: string;
  updatedAt: string;
  revision: number;
};
