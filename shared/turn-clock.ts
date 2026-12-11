export const TURN_SECONDS = [0, 15, 30, 60, 90] as const;
export type TurnClockSettings = { seconds: (typeof TURN_SECONDS)[number]; bell: boolean };
export const DEFAULT_TURN_CLOCK: TurnClockSettings = { seconds: 0, bell: false };

export function isTurnClockSettings(value: unknown): value is TurnClockSettings {
  return typeof value === "object" && value !== null && Object.keys(value).length === 2
    && "seconds" in value && TURN_SECONDS.some(seconds => seconds === value.seconds)
    && "bell" in value && typeof value.bell === "boolean" && (value.seconds !== 0 || !value.bell);
}

export function describeTurnClock(settings: TurnClockSettings) {
  if (!settings.seconds) return "Turn reminder off";
  return `Reminder after ${settings.seconds}s · bell ${settings.bell ? "on" : "off"}`;
}
