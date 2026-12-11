import type { InviteDoc } from "./model";
import type { Reader, Transaction } from "./store";

/** The direction matters: an invitation back to the host is a separate offer. */
type CurrentInvitation = { id: string; fromId: string; toId: string; inviteId: string };

export async function currentInviteId(reader: Reader, fromId: string, toId: string) {
  const current = await reader.get<CurrentInvitation>("currentTableInvites", fromId + "_" + toId);
  if (current) return current.inviteId;
  // Earlier builds could leave several invitations pending between the same two players.
  const [latest] = await reader.list<InviteDoc>("invites", {
    filters: [{ field: "fromId", op: "==", value: fromId }, { field: "toId", op: "==", value: toId }],
    orderBy: "createdAt", direction: "desc", limit: 1,
  });
  return latest?.id;
}

export function setCurrentInvite(tx: Transaction, invite: InviteDoc) {
  const id = invite.fromId + "_" + invite.toId;
  tx.set<CurrentInvitation>("currentTableInvites", id, { id, fromId: invite.fromId, toId: invite.toId, inviteId: invite.id });
}
