import type { MemberDoc } from "./model";

export function hasChosenHandle(m: MemberDoc): boolean {
  // Older installations reserved this member-specific handle automatically.
  return m.handleChosen ?? (!!m.handle && m.handle !== `player_${m.id.slice(2, 14)}`);
}

export function memberFullName(m: MemberDoc, providerName?: string): string {
  if (m.erasedAt) return "";
  if (m.fullName !== undefined) return m.fullName;
  const previous = m.displayName;
  if (!previous || previous === `Player ${m.id.slice(-4)}` || previous.includes("@")) return "";
  // Old sign-in copied the local login or identity-provider name into this field.
  // Only expose a different, player-edited value when the original default is known.
  const oldDefault = m.authSubject.startsWith("dev:") ? m.authSubject.slice(4) : providerName;
  return oldDefault && previous !== oldDefault.trim().slice(0, 32) ? previous : "";
}

export function memberName(m: MemberDoc): string {
  if (m.erasedAt) return "Former player";
  return memberFullName(m) || (m.handle ? `@${m.handle}` : "Club member");
}
