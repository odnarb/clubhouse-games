import { Firestore } from "@google-cloud/firestore";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { FirestoreStore } from "../../server/store";
import { registerConformance } from "./conformance";

if (process.env.FIRESTORE_EMULATOR_HOST) {
  if (!/^(localhost|127\.0\.0\.1):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST))
    throw new Error("Integration tests require a local Firestore emulator.");
  registerConformance("Firestore emulator", async (t) => {
    const projectId = `demo-table121-test-${randomBytes(6).toString("hex")}`;
    const db = new Firestore({
      projectId,
      ignoreUndefinedProperties: false,
    });
    t.after(() => db.terminate());
    // The emulator applies an imported snapshot to newly opened project namespaces.
    // Remove that copied seed only from this freshly allocated test project; never
    // clear the user's running demo-table121 namespace or touch a remote database.
    if (!/^demo-table121-test-[a-f0-9]{12}$/.test(projectId))
      throw new Error("Refusing to reset a non-test Firestore project.");
    await Promise.all((await db.listCollections()).map((collection) => db.recursiveDelete(collection)));
    return new FirestoreStore(db);
  });
} else
  test(
    "Firestore integration requires FIRESTORE_EMULATOR_HOST",
    { skip: "Start the local Firestore emulator and set FIRESTORE_EMULATOR_HOST=127.0.0.1:8085." },
    () => {},
  );
