import { createHash } from "node:crypto";

export const pairId = (a: string, b: string) => [a, b].sort().join("_");
export const hash = (input: string) => createHash("sha256").update(input).digest("hex");

/** Match a retry against the original request, even after its host edits the table or event. */
export function creationFingerprints(options: object, beforeCounting?: object): string[] {
  // Previous releases hashed the caller's Go preference. Both settings now mean the same thing.
  const variants = [options, { ...options, autoGo: true }, { ...options, autoGo: false }];
  if (beforeCounting) variants.push(beforeCounting);
  return variants.map(value => hash(JSON.stringify(value)));
}
