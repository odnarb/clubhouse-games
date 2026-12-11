export type GameEntry = "clubhouse" | "cribbage" | "poker";
export type ClubGame = Exclude<GameEntry, "clubhouse">;
export const gamePaths = { clubhouse: "/clubhouse", cribbage: "/", poker: "/poker" };
export const clubGames = {
  cribbage: { name: "Table 121", game: "Cribbage", icon: "/table121-launch.webp" },
  poker: { name: "Brasswick Poker", game: "Texas Hold’em", icon: "/brasswick-launch.webp" },
} as const;

export function browserEntry(pathname = location.pathname): GameEntry {
  const path = pathname.replace(/\/$/, "");
  if (path === gamePaths.poker) return "poker";
  if (path === gamePaths.clubhouse) return "clubhouse";
  return "cribbage";
}
