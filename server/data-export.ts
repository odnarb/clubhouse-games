import type { MemberDataExport } from "../shared/protocol";
import { notFound } from "./errors";
import type {
  FriendshipDoc,
  CoachAnalysisDoc,
  CoachUsageDoc,
  CoachDecisionDoc,
  InviteDoc,
  MemberDoc,
  MessageDoc,
  RecordDoc,
  ReportDoc,
  TableDoc,
  TournamentDoc,
} from "./model";
import type { Filter, Reader } from "./store";

/** Exhausts bounded pages; unlike UI lists, export never silently drops older rows. */
async function all<T extends { id: string }>(
  reader: Reader,
  collection: string,
  filters: Filter[],
): Promise<T[]> {
  const rows: T[] = [];
  let afterId: string | undefined;
  for (;;) {
    const page = await reader.list<T>(collection, {
      filters,
      limit: 200,
      ...(afterId ? { afterId } : {}),
    });
    rows.push(...page);
    if (page.length < 200) return rows;
    afterId = page.at(-1)!.id;
  }
}
export async function exportMemberData(
  reader: Reader,
  memberId: string,
  now = new Date().toISOString(),
): Promise<MemberDataExport> {
  const member = await reader.get<MemberDoc>("members", memberId);
  if (!member) throw notFound();
  const equals = (field: string): Filter[] => [{ field, op: "==", value: memberId }];
  const contains = (field: string): Filter[] => [{ field, op: "array-contains", value: memberId }];
  const [
    friendships,
    sentInvites,
    receivedInvites,
    sentMessages,
    submittedReports,
    matches,
    tables,
    enteredTournaments,
    hostedTournaments,
    invitedTournaments,
    coachUsage,
    coachAnalyses,
  ] = await Promise.all([
    all<FriendshipDoc>(reader, "friendships", contains("memberIds")),
    all<InviteDoc>(reader, "invites", equals("fromId")),
    all<InviteDoc>(reader, "invites", equals("toId")),
    all<MessageDoc>(reader, "messages", equals("fromId")),
    all<ReportDoc>(reader, "reports", equals("fromId")),
    all<RecordDoc>(reader, "matchRecords", equals("memberId")),
    all<TableDoc>(reader, "tables", contains("memberIds")),
    all<TournamentDoc>(reader, "tournaments", contains("entrantIds")),
    all<TournamentDoc>(reader, "tournaments", equals("hostId")),
    all<TournamentDoc>(reader, "tournaments", contains("invitedMemberIds")),
    all<CoachUsageDoc>(reader, "coachUsage", equals("memberId")),
    all<CoachAnalysisDoc>(reader, "coachAnalyses", equals("actorId")),
  ]);
  const { authSubject, ...account } = member;
  return {
    schemaVersion: 1,
    exportedAt: now,
    account: { ...account, auth0Subject: authSubject },
    friendships,
    invitations: [...new Map([...sentInvites, ...receivedInvites].map((i) => [i.id, i])).values()],
    sentMessages: sentMessages.map(({ id, tableId, text, createdAt }) => ({
      id,
      tableId,
      text,
      createdAt,
    })),
    submittedReports: submittedReports.map(
      ({ id, memberId, tableId, reason, status, createdAt }) => ({
        id,
        memberId,
        tableId,
        reason,
        status,
        createdAt,
      }),
    ),
    matches: matches.map(({ memberId: _, ...match }) => match),
    tableIds: tables.map((t) => t.id),
    tournamentIds: [
      ...new Set(
        [...enteredTournaments, ...hostedTournaments, ...invitedTournaments].map((t) => t.id),
      ),
    ],
    coaching: {
      usage: coachUsage.map(({ month, used }) => ({ month, used })),
      analyses: await Promise.all(
        coachAnalyses.map(
          async ({ createdAt, response, note, bookmarked, position, gameNo, decisionId }) => {
            const decision = decisionId
              ? await reader.get<CoachDecisionDoc>("coachDecisions", decisionId)
              : null;
            return {
              createdAt,
              response,
              note: note ?? "",
              bookmarked: bookmarked ?? false,
              ownHand: position?.ownHand ?? [],
              gameNo: gameNo ?? null,
              chosenAction: decision?.actorId === memberId ? decision.action : null,
            };
          },
        ),
      ),
    },
  };
}
