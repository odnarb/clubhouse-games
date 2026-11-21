import { Firestore } from "@google-cloud/firestore";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { FirestoreStore } from "../../server/store";
import { registerConformance } from "./conformance";

if (process.env.FIRESTORE_EMULATOR_HOST) {
  if (!/^(localhost|127\.0\.0\.1):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST))
    throw new Error("Integration tests require a local Firestore emulator.");
  registerConformance("Firestore emulator", async (t) => {
    const db = new Firestore({
      projectId: `demo-table121-${randomBytes(5).toString("hex")}`,
      ignoreUndefinedProperties: false,
    });
    t.after(() => db.terminate());
    return new FirestoreStore(db);
  });
} else
  test(
    "Firestore integration requires FIRESTORE_EMULATOR_HOST",
    { skip: "Start the local Firestore emulator and set FIRESTORE_EMULATOR_HOST=127.0.0.1:8085." },
    () => {},
  );
