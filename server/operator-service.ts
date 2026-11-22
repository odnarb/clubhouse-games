import { randomUUID } from "node:crypto";
import { notFound, requireThat, text } from "./errors";
import type { MemberDoc, ReportDoc } from "./model";
import type { Store } from "./store";

/** Trusted ADC/IAM operator operations. These are deliberately not mounted as HTTP routes. */
export class OperatorService {
  constructor(
    private store: Store,
    private operatorLabel: string,
    private now = () => new Date().toISOString(),
  ) {
    text(operatorLabel, "Operator label", 2, 120);
  }
  async reports(status: "open" | "reviewed" | "dismissed" = "open", afterId?: string) {
    requireThat(
      ["open", "reviewed", "dismissed"].includes(status),
      400,
      "INVALID_STATUS",
      "Unknown report status.",
    );
    const reports = await this.store.list<ReportDoc>("reports", {
      filters: [{ field: "status", op: "==", value: status }],
      limit: 100,
      ...(afterId ? { afterId } : {}),
    });
    return { reports, nextCursor: reports.length === 100 ? reports.at(-1)!.id : null };
  }
  async reviewReport(id: string, status: "reviewed" | "dismissed", note: string) {
    requireThat(
      ["reviewed", "dismissed"].includes(status),
      400,
      "INVALID_STATUS",
      "Choose reviewed or dismissed.",
    );
    const reviewNote = text(note, "Review note", 3, 1000),
      at = this.now();
    return this.store.transact(async (tx) => {
      const report = await tx.get<ReportDoc>("reports", id);
      if (!report) throw notFound();
      const updated = {
        ...report,
        status,
        reviewNote,
        reviewedAt: at,
        operatorLabel: this.operatorLabel,
      };
      tx.set("reports", id, updated);
      tx.set("operatorAudit", randomUUID(), {
        action: "review-report",
        targetId: id,
        fromStatus: report.status,
        toStatus: status,
        note: reviewNote,
        operatorLabel: this.operatorLabel,
        createdAt: at,
      });
      return updated;
    });
  }
  async membership(memberId: string, status: "active" | "suspended", note: string) {
    requireThat(
      status === "active" || status === "suspended",
      400,
      "INVALID_STATUS",
      "Choose active or suspended.",
    );
    const reason = text(note, "Reason", 3, 1000),
      at = this.now();
    return this.store.transact(async (tx) => {
      const member = await tx.get<MemberDoc>("members", memberId);
      if (!member) throw notFound();
      requireThat(!member.erasedAt, 410, "ACCOUNT_DELETED", "A closed account cannot be reactivated.");
      tx.set("members", memberId, { ...member, membership: { ...member.membership, status } });
      tx.set("operatorAudit", randomUUID(), {
        action: "membership-status",
        targetId: memberId,
        fromStatus: member.membership.status,
        toStatus: status,
        note: reason,
        operatorLabel: this.operatorLabel,
        createdAt: at,
      });
      return { memberId, status };
    });
  }
}
