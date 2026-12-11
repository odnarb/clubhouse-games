import type { Card } from "../src/game/cards";
import type { TournamentElimination } from "./tournament-bracket";
import type { GameEvent, GameState, PegPair, Phase, Player, ShowStep } from "../src/game/engine";
import type { TournamentRules } from "./table-rules";
import type { TurnClockSettings } from "./turn-clock";
import type { CoachAdvice } from "../src/game/coach";
import type { MembershipPlanTier } from "./membership-plans";
import type { TableFelt } from "./table-styles";
import type { BestHand, BoardFinish, MatchCareerReceipt } from "./career";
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
  level?: number;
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
  boardFinish?: BoardFinish;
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
  careerXp?: number;
  bestHand?: BestHand | null;
  member: Member;
  /** Raw, optional public name for editing. The member projection contains the effective label. */
  fullName: string;
  needsHandle: boolean;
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
  offerId?: string;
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
  quickMatch?: boolean;
  turnClock?: TurnClockSettings;
  autoGo?: boolean;
  rules?: TournamentRules;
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
  show: {
    index: number;
    step: Omit<ShowStep, "score"> & { score: ShowStep["score"] | null };
    /** Completed counts in play order. Older servers send only the current step. */
    review?: ShowStep[];
  } | null;
  pendingCount?: Pick<NonNullable<GameState["pendingCount"]>, "owner" | "stage" | "source" | "declared"> | null;
  lastCount?: GameState["lastCount"];
  events: GameEvent[];
};
export type TablePing = { id: string; from: Seat; to: Seat; sentAt: string };
export type TableSnapshot = TableSummary & {
  /** Only the seated viewer's verified rewards for this finished match. */
  matchCareer?: MatchCareerReceipt;
  /** Current seat invitations visible to the seated host in the waiting room. */
  pendingInviteeIds?: string[];
  lastPing?: TablePing;
  nextPingAt?: string;
  recovery?: SeatRecovery | null;
  turnDeadlines?: Partial<Record<Seat, number>>;
  clockProposal?: { id: string; by: Seat; settings: TurnClockSettings } | null;
  seat: Seat | null;
  game: PublicGame | null;
  availableActions: (TableAction["type"] | "join" | "leave" | "rematch" | "ping")[];
  legalCardIds: string[];
  acknowledged: Seat[];
  rematchRequested: Seat[];
  endReason: "completed" | "forfeit" | "disconnect" | null;
};
export type ChatMessage = {
  id: string;
  tableId: string;
  from: Member;
  text: string;
  createdAt: string;
};
/** Visible only to the remaining seat or the event organizer. Times are server time. */
export type SeatRecovery = {
  absent: Seat;
  deadline: number | null;
  remainingSeconds: number | null;
  canResolve: boolean;
};
export type MatchRecord = {
  /** Sent only on the eligible owner's detailed completed record. */
  canReviewDiscards?: boolean;
  /** Up to three real cards on the account owner's match list. Public profiles omit these. */
  previewCards?: Card[];
  scorecard?: HandLedger[];
  /** Cards surviving in an older game's final table snapshot, with no inferred plays or points. */
  retainedHand?: {
    number: number;
    dealer: Seat;
    own: Card[];
    starter: Card | null;
    shown: Pick<ShowStep, "owner" | "isCrib" | "cards">[];
  };
  id: string;
  tableId: string;
  gameNo: number;
  opponent: Member;
  you: number;
  them: number;
  won: boolean;
  skunk: boolean;
  reason: "completed" | "forfeit" | "disconnect";
  completedAt: string;
  matchType?: MatchType;
};
export const MATCH_HISTORY_PAGE_SIZE = 50;
export type MatchHistoryPage = { history: MatchRecord[]; nextCursor: string | null };
export type CreateTableInput = {
  inviteeId?: string;
  autoGo?: boolean;
  turnClock?: TurnClockSettings;
  rules?: TournamentRules;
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
  | { type: "declare-count" | "claim-muggins"; points: number }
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
export type CoachChoice = Extract<TableAction, { type: "discard" | "play" | "go" }>;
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
  reason: "completed" | "forfeit" | "disconnect";
  entries: CoachNotebookEntry[];
  summary: { analysedDecisions: number; recordedChoices: number; followedRecommendations: number };
  coverage: "coached-decisions-only";
  nextCursor: string | null;
  summaryScope: "page";
};
export type MutationRequest = { requestId: string; revision?: number };
export type TableRulesInput = { requestId: string; revision: number; rules: TournamentRules | null; autoGo?: boolean };
export type ApiError = { error: { code: string; message: string; requestId?: string } };
export type Health = {
  status: "ok";
  service: "table121";
  version: string;
  storage: "firestore" | "memory";
  auth: "auth0" | "development";
};
export type TournamentSeat = { tournamentId: string; tableId: string };
export type TournamentAssignments = { seats: TournamentSeat[]; hasActiveRegistration: boolean };
export type TournamentMatch = {
  recovery?: SeatRecovery | null;
  id: string;
  tableId: string;
  players: [Member, Member];
  winnerId: string | null;
  scores: [number, number] | null;
};
export type Tournament = {
  elimination?: TournamentElimination;
  autoGo?: boolean;
  rules?: TournamentRules;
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
  elimination?: TournamentElimination;
  autoGo?: boolean;
  rules?: TournamentRules;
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

export type TournamentRulesInput = { revision: number; rules: TournamentRules; autoGo?: boolean };

/** Authenticated member's own portable data. Never includes any private game state. */
export type MemberDataExport = {
  schemaVersion: 1;
  exportedAt: string;
  account: Omit<Member, "online"> & {
    careerXp?: number;
    bestHand?: BestHand | null;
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
    reason: "completed" | "forfeit" | "disconnect";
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
