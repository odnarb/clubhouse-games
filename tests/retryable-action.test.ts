import test from "node:test";
import assert from "node:assert/strict";
import { ApiFailure } from "../src/mvp/api";
import { createRetryableAction } from "../src/mvp/retryableAction";

test("a rejected or stale move must be corrected, while an interrupted move retains its retry", async () => {
  for (const [status, canRetry] of [[400, false], [403, false], [409, false], [0, true], [408, true], [429, true], [503, true]] as const) {
    const action = createRetryableAction();
    let calls = 0;
    await action.run(async () => {
      calls++;
      throw new ApiFailure(status, "table_action", "Move could not be applied.");
    });
    assert.equal(action.snapshot().canRetry, canRetry, `HTTP ${status}`);
    await action.retry();
    assert.equal(calls, canRetry ? 2 : 1);
  }
});

test("explicit retry repeats the captured operation and completes the original success flow", async () => {
  const action = createRetryableAction();
  const payload = { requestId: "invite-one", accept: true };
  const sent: unknown[] = [];
  const opened: string[] = [];
  assert.equal(await action.run(async () => {
    sent.push(payload);
    if (sent.length === 1) throw new Error("Connection lost");
    return { id: "table-one" };
  }, (table) => opened.push(table.id)), false);
  assert.equal(sent.length, 1, "failure does not automatically retry a mutation");
  assert.equal(action.snapshot().canRetry, true);
  assert.equal(await action.retry(), true);
  assert.deepEqual(sent, [payload, payload]);
  assert.deepEqual(opened, ["table-one"]);
  assert.deepEqual(action.snapshot(), { busy: false, error: null, canRetry: false });
});

test("editing a failed request clears its retry and a new successful action clears the old error", async () => {
  const action = createRetryableAction();
  let attempts = 0;
  await action.run(async () => { attempts++; throw new Error("Invalid code"); });
  action.clear();
  assert.equal(await action.retry(), false);
  assert.equal(attempts, 1);
  assert.equal(await action.run(async () => "new result"), true);
  assert.equal(action.snapshot().error, null);
});

test("double taps cannot launch overlapping actions", async () => {
  const action = createRetryableAction();
  let finish!: () => void;
  const first = action.run(() => new Promise<void>((resolve) => { finish = resolve; }));
  let secondRan = false;
  assert.equal(await action.run(async () => { secondRan = true; }), false);
  assert.equal(secondRan, false);
  finish();
  assert.equal(await first, true);
});

test("editing while a request is pending does not revive its obsolete error when it fails", async () => {
  const action = createRetryableAction();
  let fail!: (error: Error) => void;
  const pending = action.run(() => new Promise<void>((_resolve, reject) => { fail = reject; }));
  action.clear();
  fail(new Error("The old code failed"));
  assert.equal(await pending, false);
  assert.deepEqual(action.snapshot(), { busy: false, error: null, canRetry: false });
});

test("editing or leaving during a lookup suppresses its late navigation callback", async () => {
  const action = createRetryableAction();
  let finish!: (value: string) => void;
  const opened: string[] = [];
  const pending = action.run(() => new Promise<string>((resolve) => { finish = resolve; }), (value) => opened.push(value));
  action.clear();
  finish("old-table-code");
  assert.equal(await pending, true);
  assert.deepEqual(opened, []);
});

test("creation retries preserve their idempotency key after a lost successful response", async () => {
  const action = createRetryableAction();
  const body = { name: "Friday cards", requestId: "create-stable-123" };
  const received: string[] = [];
  const created = new Map<string, string>();
  let opened = "";
  await action.run(async () => {
    received.push(body.requestId);
    const id = created.get(body.requestId) ?? "tournament-one";
    created.set(body.requestId, id);
    if (received.length === 1) throw new Error("Response lost after creating");
    return id;
  }, (id) => { opened = id; });
  assert.equal(await action.retry(), true);
  assert.deepEqual(received, ["create-stable-123", "create-stable-123"]);
  assert.equal(created.size, 1);
  assert.equal(opened, "tournament-one");
});

test("non-idempotent reports can display an error without enabling a duplicate retry", async () => {
  const action = createRetryableAction();
  let attempts = 0;
  await action.run(async () => { attempts++; throw new Error("Delivery unconfirmed"); }, undefined, { retryable: false });
  assert.equal(action.snapshot().error, "Delivery unconfirmed");
  assert.equal(action.snapshot().canRetry, false);
  assert.equal(await action.retry(), false);
  assert.equal(attempts, 1);
});
