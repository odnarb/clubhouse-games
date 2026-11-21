import { http } from "@google-cloud/functions-framework";
import type { Request, Response } from "express";
import { FirestoreStore } from "./store";
import { runMaintenance } from "./maintenance";

let store: FirestoreStore | undefined;

/** Deploy as an IAM-private Gen2 HTTP function. Cloud Scheduler calls it with an OIDC identity. */
export async function maintenance(req: Request, res: Response) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Use POST." });
    return;
  }
  if (
    process.env.DEV_AUTH_ENABLED === "true" ||
    process.env.STORAGE_DRIVER === "memory" ||
    process.env.FIRESTORE_EMULATOR_HOST
  ) {
    res
      .status(500)
      .json({ error: "Maintenance requires Firestore and platform IAM authentication." });
    return;
  }
  try {
    store ??= new FirestoreStore();
    res.json(await runMaintenance(store));
  } catch {
    console.error("Maintenance failed");
    res.status(500).json({ error: "Maintenance failed." });
  }
}
http("maintenance", maintenance);
