import type { Card } from "../src/game/cards";
import type { GameEvent, PegPair, Phase, Player, ShowStep } from "../src/game/engine";
import type { CoachAdvice } from "../src/game/coach";
import type { MembershipPlanTier } from "./membership-plans";
import type { TableFelt } from "./table-styles";
import type { HandLedger } from "../src/game/scorecard";

export type Seat = Player;
export type Visibility = "public" | "friends" | "private";
/** Rated creation is reserved; the current service accepts casual play only. */
export type MatchType = "casual" | "rated";
export type SkillRating = {
  value: number | null;
  status: "unrated" | "provisional" | "established";
  ratedGames: number;
  calculation: "not-active" | "active";
};
export type Membership = {
  tier: MembershipPlanTier;
  role: "member" | "moderator" | "admin";
  status: "active" | "suspended";
  joinedAt: string;
};
export type Member = {
  id: string;
  displayName: string;
  handle: string;
  bio: string;
  joinedAt: string;
  lastSeenAt: string;
  online: boolean;
  membershipTier?: Membership["tier"];
  skill?: SkillRating;
};
export type MemberSettings = {
  felt: TableFelt;
  hints: boolean;
  sound: boolean;
  haptics: boolean;
  voice: boolean;
  allowWatch: boolean;
  showOnline: boolean;
};
export type Stats = { played: number; won: number; lost: number; skunks: number };
/** Viewer-specific projection: private activity and account settings are never exposed. */
export type MemberProfile = {
  member: Member;
  membership: Pick<Membership, "tier">;
  skill: SkillRating;
  stats: Stats;
  ratedStats: Stats;
  tournamentStats: { played: number; won: number };
  recentMatches: MatchRecord[];
  sportsmanship: {
    status: "not-active";
    verifiedOpponents: number;
    respectfulPlay: number;
    wouldPlayAgain: number;
  };
  relationship: "self" | "friend" | "incoming" | "outgoing" | "none";
  watchTableId: string | null;
};
export type Me = {
  member: Member;
  membership: Membership;
  settings: MemberSettings;
  stats: Stats;
  blockedMemberIds: string[];
  blockedMembers?: Member[];
};
export type FriendRequest = {
  id: string;
  from: Member;
  to: Member;
  status: "pending" | "accepted" | "declined";
  createdAt: string;
};
export type TableInvite = {
  id: string;
  tableId: string;
  tableName: string;
  from: Member;
  to: Member;
  status: "pending" | "accepted" | "declined" | "expired";
  createdAt: string;
  expiresAt: string;
};
export type SocialSnapshot = {
  friends: Member[];
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
  invites: TableInvite[];
  tournamentInvites: Tournament[];
};
export type TableSummary = {
  id: string;
  name: string;
  hostId: string;
  visibility: Visibility;
  target: 61 | 121;
  spectators: boolean;
  status: "waiting" | "playing" | "finished" | "closed";
  players: Record<Seat, Member | null>;
  scores: Record<Seat, number>;
  revision: number;
  createdAt: string;
  updatedAt: string;
  gameNo: number;
  tournamentId: string | null;
  matchType?: MatchType;
};
/** No deck, hidden hand, unshown crib, or future count steps are sent to clients. */
export type PublicGame = {
  phase: Phase;
  hand: number;
  target: number;
  dealer: Seat;
  turn: Seat | null;
  winner: Seat | null;
  ownHand: Card[];
  handCounts: Record<Seat, number>;
  discarded: Record<Seat, boolean>;
  starter: Card | null;
  count: number;
  sequence: { card: Card; by: Seat }[];
  previous: { card: Card; by: Seat }[];
  pegs: Record<Seat, PegPair>;
  scores: Record<Seat, number>;
  show: { index: number; step: ShowStep } | null;
  events: GameEvent[];
};
export type TableSnapshot = TableSummary & {
  seat: Seat | null;
  game: PublicGame | null;
  availableActions: ("discard" | "play" | "go" | "continue" | "join" | "leave" | "rematch")[];
  legalCardIds: string[];
  acknowledged: Seat[];
  rematchRequested: Seat[];
  endReason: "completed" | "forfeit" | null;
};
export type ChatMessage = {
  id: string;
  tableId: string;
  from: Member;
  text: string;
  createdAt: string;
};
export type MatchRecord = {
  scorecard?: HandLedger[];
  id: string;
  tableId: string;
  gameNo: number;
  opponent: Member;
  you: number;
  them: number;
  won: boolean;
  skunk: boolean;
  reason: "completed" | "forfeit";
  completedAt: string;
  matchType?: MatchType;
};
export const MATCH_HISTORY_PAGE_SIZE = 50;
export type MatchHistoryPage = { history: MatchRecord[]; nextCursor: string | null };
export type CreateTableInput = {
  requestId?: string;
  name: string;
  target: 61 | 121;
  visibility: Visibility;
  spectators: boolean;
  matchType?: MatchType;
};
export type TableAction =
  | { type: "discard"; cardIds: string[] }
  | { type: "play"; cardId: string }
  | { type: "go" }
  | { type: "continue" };
export type ActionRequest = { requestId: string; revision: number; action: TableAction };
export type CoachUsage = {
  tier: MembershipPlanTier;
  month: string;
  used: number;
  limit: number;
  remaining: number;
  resetsAt: string;
};
export type CoachRequest = { requestId: string; revision: number };
export type CoachResponse = {
  tableId: string;
  revision: number;
  advice: CoachAdvice;
  usage: CoachUsage;
};
export type CoachChoice = Exclude<TableAction, { type: "continue" }>;
/** Private saved advice. A null choice means no matching action was recorded. */
export type CoachNotebookEntry = {
  id: string;
  tableId: string;
  tableName: string;
  gameNo: number | null;
  createdAt: string;
  advice: CoachAdvice;
  ownHand: Card[];
  phase: "discard" | "pegging";
  ownCrib: boolean | null;
  count: number | null;
  note: string;
  bookmarked: boolean;
  chosenAction: CoachChoice | null;
  followedRecommendation: boolean | null;
  completed: boolean;
};
export type CoachNotebook = { entries: CoachNotebookEntry[]; nextCursor: string | null };
export type CoachGameReview = {
  tableId: string;
  gameNo: number;
  completedAt: string;
  you: number;
  them: number;
  won: boolean;
  reason: "completed" | "forfeit";
  entries: CoachNotebookEntry[];
  summary: { analysedDecisions: number; recordedChoices: number; followedRecommendations: number };
  coverage: "coached-decisions-only";
  nextCursor: string | null;
  summaryScope: "page";
};
export type MutationRequest = { requestId: string; revision?: number };
export type ApiError = { error: { code: string; message: string; requestId?: string } };
export type Health = {
  status: "ok";
  service: "table121";
  version: string;
  storage: "firestore" | "memory";
  auth: "auth0" | "development";
};
export type TournamentMatch = {
  id: string;
  tableId: string;
  players: [Member, Member];
  winnerId: string | null;
  scores: [number, number] | null;
};
export type Tournament = {
  id: string;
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
  entrants: Member[];
  invitedMemberIds: string[];
  rounds: TournamentMatch[][];
  champion: Member | null;
  createdAt: string;
  updatedAt: string;
  revision: number;
  canRegister: boolean;
  canStart: boolean;
};
export type CreateTournamentInput = {
  requestId?: string;
  name: string;
  visibility: Visibility;
  size: 4 | 8;
  target: 61 | 121;
  spectators: boolean;
  matchType?: MatchType;
  entryFee?: 0;
  scheduledStartAt?: string | null;
};

export type TournamentScheduleInput = {
  scheduledStartAt: string | null;
  scheduleRevision: number;
};

/** Authenticated member's own portable data. Never includes any private game state. */
export type MemberDataExport = {
  schemaVersion: 1;
  exportedAt: string;
  account: Omit<Member, "online"> & {
    auth0Subject: string;
    membership: Membership;
    settings: MemberSettings;
    stats: Stats;
    blockedMemberIds: string[];
  };
  friendships: {
    id: string;
    memberIds: string[];
    fromId: string;
    toId: string;
    status: FriendRequest["status"];
    createdAt: string;
    updatedAt: string;
  }[];
  invitations: {
    id: string;
    tableId: string;
    fromId: string;
    toId: string;
    status: TableInvite["status"];
    createdAt: string;
    expiresAt: string;
  }[];
  sentMessages: { id: string; tableId: string; text: string; createdAt: string }[];
  submittedReports: {
    id: string;
    memberId: string;
    tableId: string | null;
    reason: string;
    status: "open" | "reviewed" | "dismissed";
    createdAt: string;
  }[];
  matches: {
    id: string;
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
  }[];
  tableIds: string[];
  tournamentIds: string[];
  coaching: {
    usage: { month: string; used: number }[];
    analyses: {
      createdAt: string;
      response: CoachResponse;
      note: string;
      bookmarked: boolean;
      ownHand: Card[];
      gameNo: number | null;
      chosenAction: CoachChoice | null;
    }[];
  };
};

/** API paths; every /api endpoint requires a Bearer access token. Poll active table about once/second; use its revision for actions. */
export const API = {
  health: "/healthz",
  me: "/api/me",
  members: "/api/members",
  social: "/api/social",
  friends: "/api/friends",
  friendRequests: "/api/friend-requests",
  tables: "/api/tables",
  invites: "/api/invites",
  history: "/api/history",
  reports: "/api/reports",
  coach: "/api/coach",
} as const;
