import { creditArchivedHands, recordedGameXp, type CareerProgress } from "../shared/career";
import type { MemberDoc, RecordDoc } from "./model";
import type { Reader } from "./store";

/** A stored null best hand marks an account whose archived hands have already been credited. */
export async function memberCareer(reader: Reader, member: MemberDoc): Promise<CareerProgress> {
  let progress: CareerProgress = { careerXp: member.careerXp ?? 0, bestHand: member.bestHand ?? null };
  if ((member.careerXp !== undefined && member.bestHand !== undefined) || !member.stats.played || member.erasedAt) return progress;
  let afterId: string | undefined;
  for (;;) {
    const page = await reader.list<RecordDoc>("matchRecords", {
      filters: [{ field: "memberId", op: "==", value: member.id }],
      limit: 100, ...(afterId ? { afterId } : {}),
    });
    for (const record of page) {
      if (member.careerXp === undefined) progress.careerXp += recordedGameXp(record);
      if (member.bestHand === undefined) progress = creditArchivedHands(progress, record);
    }
    if (page.length < 100) return progress;
    afterId = page[page.length - 1].id;
  }
}
