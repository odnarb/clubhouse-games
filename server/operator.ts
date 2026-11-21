import { parseArgs } from "node:util";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Firestore } from "@google-cloud/firestore";
import { FirestoreStore } from "./store";
import { OperatorService } from "./operator-service";
import { exportMemberData } from "./data-export";

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      project: { type: "string" },
      operator: { type: "string" },
      confirm: { type: "string" },
      id: { type: "string" },
      member: { type: "string" },
      status: { type: "string" },
      note: { type: "string" },
      output: { type: "string" },
      after: { type: "string" },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log(
      "Table121 trusted operator CLI\nCommands: reports, review-report, membership, export-member\nRequired: --project PROJECT --operator LABEL\nMutations also require --confirm PROJECT and --note REASON. See server/README.md.",
    );
    return;
  }
  const project = values.project;
  if (!project || !/^[a-z][a-z0-9-]{4,61}[a-z0-9]$/.test(project))
    throw new Error("Supply an explicit valid --project; ambient project defaults are not used.");
  if (!values.operator) throw new Error("Supply --operator LABEL for the audit record.");
  const emulator = process.env.FIRESTORE_EMULATOR_HOST;
  if (emulator && !/^(localhost|127\.0\.0\.1):\d+$/.test(emulator))
    throw new Error("Only a local Firestore emulator is accepted.");
  if (emulator && !project.startsWith("demo-"))
    throw new Error("Emulator operations require an explicit demo-* project.");
  const command = positionals[0];
  if (!["reports", "review-report", "membership", "export-member"].includes(command))
    throw new Error("Unknown command; use --help.");
  if (["review-report", "membership"].includes(command) && values.confirm !== project)
    throw new Error("Mutations require --confirm matching --project exactly.");
  const validId = (id: string | undefined) => {
    if (!id || !/^[a-zA-Z0-9_-]{1,100}$/.test(id))
      throw new Error("Supply a valid --id or --member.");
    return id;
  };
  const store = new FirestoreStore(
    new Firestore({ projectId: project, ignoreUndefinedProperties: false }),
  );
  const service = new OperatorService(store, values.operator);
  try {
    let result: unknown;
    if (command === "reports")
      result = await service.reports(
        (values.status || "open") as "open",
        values.after ? validId(values.after) : undefined,
      );
    if (command === "review-report")
      result = await service.reviewReport(
        validId(values.id),
        values.status as "reviewed",
        values.note || "",
      );
    if (command === "membership")
      result = await service.membership(
        validId(values.member),
        values.status as "active",
        values.note || "",
      );
    if (command === "export-member") {
      if (!values.output)
        throw new Error("Export requires --output PATH; private member data will not be printed.");
      const data = await exportMemberData(store, validId(values.member));
      const output = resolve(values.output);
      await writeFile(output, JSON.stringify(data, null, 2) + "\n", {
        encoding: "utf8",
        flag: "wx",
        mode: 0o600,
      });
      result = { exported: true, memberId: data.account.id, output };
    }
    console.log(JSON.stringify({ project, emulator: Boolean(emulator), result }, null, 2));
  } finally {
    await store.db.terminate();
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Operator command failed.");
  process.exitCode = 1;
});
