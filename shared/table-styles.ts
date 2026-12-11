import type { MembershipPlanTier } from "./membership-plans";

export const TABLE_STYLES = {
  green: { name: "Fireside Lodge", club: false },
  red: { name: "Oxblood Club", club: false },
  blue: { name: "Harbor Reading Room", club: false },
  spruce: { name: "Copper Spruce Lodge", club: true },
  plum: { name: "Plum & Gold Salon", club: true },
  midnight: { name: "Midnight Marquetry", club: true },
  prairie: { name: "Prairie Card Room", club: true },
  celadon: { name: "Celadon & Honey", club: true },
} as const;

export type TableFelt = keyof typeof TABLE_STYLES;
export const STUDY_ROOMS = ["midnight", "prairie", "celadon"] as const satisfies readonly TableFelt[];
export type StudyRoom = (typeof STUDY_ROOMS)[number];
export function isStudyRoom(value: unknown): value is StudyRoom {
  return STUDY_ROOMS.some(room => room === value);
}
export function isTableFelt(value: unknown): value is TableFelt {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(TABLE_STYLES, value);
}
export function canUseFelt(tier: MembershipPlanTier, felt: TableFelt): boolean {
  if (isStudyRoom(felt)) return tier === "pro";
  return !TABLE_STYLES[felt].club || tier !== "free";
}
