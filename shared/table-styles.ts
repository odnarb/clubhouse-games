import type { MembershipPlanTier } from "./membership-plans";

export const TABLE_STYLES = {
  green: { name: "Fireside green", club: false },
  red: { name: "Oxblood", club: false },
  blue: { name: "Midnight blue", club: false },
  spruce: { name: "Spruce & copper", club: true },
  plum: { name: "Plum & antique gold", club: true },
} as const;

export type TableFelt = keyof typeof TABLE_STYLES;
export function isTableFelt(value: unknown): value is TableFelt {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(TABLE_STYLES, value);
}
export function canUseFelt(tier: MembershipPlanTier, felt: TableFelt): boolean {
  return !TABLE_STYLES[felt].club || tier !== "free";
}
