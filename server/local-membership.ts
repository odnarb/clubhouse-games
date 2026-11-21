/** Trusted operator tool for test memberships in the loopback Firestore emulator only. */
import { createHash } from "node:crypto";
import { Firestore } from "@google-cloud/firestore";
import { MEMBERSHIP_PLAN_ORDER, type MembershipPlanTier } from "../shared/membership-plans";
import type { MemberDoc } from "./model";

const args = process.argv.slice(2);
const value = (flag: string) => {
  const index = args.indexOf(flag);
  return index < 0 ? "" : (args[index + 1] ?? "");
};
const memberName = value("--member"),
  tier = value("--tier") as MembershipPlanTier;
const host = process.env.FIRESTORE_EMULATOR_HOST ?? "";
const projectId = process.env.FIRESTORE_PROJECT_ID || "demo-table121";
if (
  !/^(localhost|127\.0\.0\.1):\d+$/.test(host) ||
  !/^demo-[a-z0-9-]+$/.test(projectId) ||
  process.env.NODE_ENV === "production" ||
  process.env.K_SERVICE ||
  process.env.FUNCTION_TARGET ||
  process.env.GAE_ENV
) {
  throw new Error(
    "This tool requires a loopback Firestore emulator, a demo-* project, and a nonproduction shell.",
  );
}
if (!/^[a-zA-Z0-9_-]{1,40}$/.test(memberName) || !MEMBERSHIP_PLAN_ORDER.includes(tier)) {
  throw new Error(
    "Usage: node --import tsx server/local-membership.ts --member LOCAL_LOGIN_NAME --tier free|club|plus|pro",
  );
}
const authSubject = `dev:${memberName}`;
const id = `m_${createHash("sha256").update(authSubject).digest("hex").slice(0, 28)}`;
const db = new Firestore({ projectId });
try {
  await db.runTransaction(async (tx) => {
    const ref = db.collection("members").doc(id),
      snapshot = await tx.get(ref);
    const member = snapshot.data() as MemberDoc | undefined;
    if (!member || member.authSubject !== authSubject)
      throw new Error("Sign in with that local test name before assigning a test plan.");
    tx.update(ref, { "membership.tier": tier });
  });
  console.log(
    `Local test membership ${memberName}: ${tier}. No payment or production entitlement was created. Existing monthly usage is retained.`,
  );
} finally {
  await db.terminate();
}
