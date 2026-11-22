import { createHash } from "node:crypto";

export const pairId = (a: string, b: string) => [a, b].sort().join("_");
export const hash = (input: string) => createHash("sha256").update(input).digest("hex");
