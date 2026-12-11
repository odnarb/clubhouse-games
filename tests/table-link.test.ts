import assert from "node:assert/strict";
import test from "node:test";
import { parseTableLink, shareableOrigin, tableLinkUrl, type TableLink } from "../src/mvp/table-link";
import { createNativeLinkInbox } from "../src/mvp/native-links";
import { browserEntry } from "../src/game-entry";

test("web and Android handoff preserve an explicit join/watch choice and the intended clubhouse", () => {
  for (const purpose of ["join","watch"] as const) {
    const link: TableLink = { tableId: "table_A-31", purpose, origin: "http://192.168.1.9:5173" };
    assert.deepEqual(parseTableLink(tableLinkUrl(link)), link);
    assert.deepEqual(parseTableLink(tableLinkUrl(link, true)), link);
  }
  for (const url of [
    "http://example.com/table/join/123", "https://a:b@club.example/table/watch/abc",
    "com.table121.cribbage://other/table/watch/a?club=https://club.example",
    "https://club.example/table/join/a%2Fb", "https://club.example/table/delete/a",
    "https://club.example/download", "com.table121.cribbage://clubhouse/table/watch/id"
  ]) assert.equal(parseTableLink(url), null, url);
  assert.equal(shareableOrigin("https://localhost"), null);
});

test("switching games consumes a cold invitation once and can receive a new or repeated tap", async () => {
  const link = (id: string) => tableLinkUrl({ tableId: id, purpose: "join", origin: "http://192.168.1.9" }, true);
  let emit!: (event: { url: string }) => void;
  let reads = 0;
  const inbox = createNativeLinkInbox({
    async addListener(_name, listener) { emit = listener; },
    async getLaunchUrl() { reads++; return { url: link("one") }; },
  });
  const arrivals: string[] = [];
  const receive = ({ url }: { url: string }) => arrivals.push(url);
  const first = inbox.subscribe("table", receive);
  await new Promise(resolve => setImmediate(resolve));
  first();
  const next = inbox.subscribe("table", receive);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(arrivals, [link("one")]);
  next();
  emit({ url: link("two") });
  inbox.subscribe("table", receive);
  await new Promise(resolve => setImmediate(resolve));
  emit({ url: link("one") });
  assert.deepEqual(arrivals, [link("one"), link("two"), link("one")]);
  assert.equal(reads, 1);
});

test("a queued newer Android intent wins over its cached launch URL and waits for its own screen", async () => {
  const auth = "com.table121.cribbage://account/callback?code=new";
  const inbox = createNativeLinkInbox({
    async addListener(_name, listener) { listener({ url: auth }); },
    async getLaunchUrl() { return { url: "https://club.example/table/join/old" }; },
  });
  const arrived: string[] = [];
  inbox.start();
  inbox.subscribe("table", ({ url }) => arrived.push(url));
  const draft = inbox.subscribe("auth", ({ url }) => arrived.push("unmounted " + url));
  draft();
  await new Promise(resolve => setImmediate(resolve));
  inbox.subscribe("auth", ({ url }) => arrived.push(url));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(arrived, [auth]);
});

test("legacy pages and invite routes remain in the cribbage experience", () => {
  for (const path of ["/", "/membership", "/download", "/table/watch/a"]) assert.equal(browserEntry(path), "cribbage");
  assert.equal(browserEntry("/poker/"), "poker");
  assert.equal(browserEntry("/clubhouse"), "clubhouse");
});
