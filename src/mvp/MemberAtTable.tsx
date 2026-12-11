import { useCallback } from "react";
import type { MemberProfile } from "../../shared/protocol";
import { MEMBERSHIP_PLANS } from "../../shared/membership-plans";
import { secondaryHandle } from "../member-labels";
import { ProfileCard, ProfileStats } from "../fireside/screens/ProfileCard";
import { memberPortrait, Sheet } from "../fireside/ui";
import { IconUser } from "../fireside/icons";
import type { ClubApi } from "./api";
import { ErrorNotice, useRemote } from "./ui";

export function MemberAtTable({ api, memberId, self, onClose }: { api: ClubApi; memberId: string; self: boolean; onClose: () => void }) {
  const load = useCallback((signal: AbortSignal) =>
    api.request<MemberProfile>("/api/members/" + encodeURIComponent(memberId) + "/profile", { signal }), [api, memberId]);
  const profile = useRemote(load, null);
  const data = profile.data;
  return <Sheet title={self ? "Your profile" : "Player profile"} icon={IconUser} onClose={onClose}>
    <ErrorNotice message={profile.error} onRetry={profile.refresh} />
    {!data && !profile.error && <p role="status">Opening profile…</p>}
    {data && !profile.error && <>
      <ProfileCard person={memberPortrait(data.member)} detail={secondaryHandle(data.member)}
        badge={MEMBERSHIP_PLANS[data.membership.tier].name} />
      {data.member.bio && <p className="fs-table-profile-place">{data.member.bio}</p>}
      <ProfileStats stats={data.stats} />
    </>}
  </Sheet>;
}
