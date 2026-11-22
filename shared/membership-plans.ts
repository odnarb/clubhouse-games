/** Proposed commercial plan metadata. Selecting a plan never grants an entitlement. */
export type MembershipPlanTier = "free" | "club" | "plus" | "pro";

export const canScheduleTournament = (tier: MembershipPlanTier) =>
  tier === "club" || tier === "plus" || tier === "pro";

/** Monthly UTC-calendar allowances used by the server's local membership test mode. */
export const MONTHLY_COACH_ALLOWANCE: Readonly<Record<MembershipPlanTier, number>> = Object.freeze({
  free: 0,
  club: 0,
  plus: 20,
  pro: 100,
});

export const MEMBERSHIP_PLAN_ORDER = ["free", "club", "plus", "pro"] as const;

export const MEMBERSHIP_PLANS = {
  free: { name: "Free", monthlyPriceUsd: 0, memberEntries: 0 },
  club: { name: "Club", monthlyPriceUsd: 7.99, memberEntries: 4 },
  plus: { name: "Club Plus", monthlyPriceUsd: 14.99, memberEntries: 8 },
  pro: { name: "Club Pro", monthlyPriceUsd: null, memberEntries: null },
} as const satisfies Readonly<
  Record<
    MembershipPlanTier,
    {
      name: string;
      monthlyPriceUsd: number | null;
      memberEntries: number | null;
    }
  >
>;
