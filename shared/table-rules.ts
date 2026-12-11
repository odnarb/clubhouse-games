/** Older tournament records always used manual counting. Casual tables omit these rules. */
export type TournamentRules = { muggins: boolean; manualPegging: boolean; manualCounting?: boolean };

export const DEFAULT_TOURNAMENT_RULES: TournamentRules = { muggins: true, manualPegging: true };

export function isTournamentRules(value: unknown): value is TournamentRules {
  return typeof value === "object" && value !== null
    && "muggins" in value && typeof value.muggins === "boolean"
    && "manualPegging" in value && typeof value.manualPegging === "boolean"
    && (!("manualCounting" in value) || typeof value.manualCounting === "boolean")
    && Object.keys(value).every(key => ["manualCounting", "muggins", "manualPegging"].includes(key));
}

export const countsManually = (rules?: TournamentRules): boolean => !!rules && rules.manualCounting !== false;
export function sameTournamentRules(a: TournamentRules | undefined, b: TournamentRules) {
  return !!a && a.muggins === b.muggins && a.manualPegging === b.manualPegging && countsManually(a) === countsManually(b);
}
export const pegsManually = (rules?: TournamentRules): boolean => countsManually(rules) && !!rules?.manualPegging;

export function describeTableRules(rules: TournamentRules) {
  if (!countsManually(rules)) return "Automatic scoring";
  return [
    "Manual hands and crib",
    rules.manualPegging ? "Manual pegging" : "Automatic pegging",
    rules.muggins ? "Muggins on" : "Muggins off",
  ].join(" · ");
}
