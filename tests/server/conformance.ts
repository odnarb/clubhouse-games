import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { type TestContext } from "node:test";
import { GameService } from "../../server/service";
import { hash } from "../../server/ids";
import { registerPrivacyConformance } from "./privacy-conformance";
import type { Store } from "../../server/store";
import type { CreateTableInput, CreateTournamentInput, TableAction, TableSnapshot } from "../../shared/protocol";
import { DEFAULT_TOURNAMENT_RULES } from "../../shared/table-rules";
import { DEAL_DURATION_MS } from "../../shared/deal-timing";
import { newDeck } from "../../src/game/cards";
import { scoreHand } from "../../src/game/scoring";
import type {
  CoachAnalysisDoc,
  InviteDoc,
  MemberDoc,
  TableDoc,
  TournamentDoc,
} from "../../server/model";
import { chooseDiscard, choosePlay } from "../../src/game/ai";
import { runMaintenance } from "../../server/maintenance";
import { OperatorService } from "../../server/operator-service";
import { advisePosition } from "../../src/game/coach";
import { dailyDeal } from "../../src/game/discard-review";

const rid = () => randomUUID();
const isCode = (code: string) => (error: any) => error?.code === code;
export function registerConformance(
  label: string,
  storeFactory: (t: TestContext) => Promise<Store>,
) {
  registerPrivacyConformance(label, storeFactory);
  async function fixture(t: TestContext, count = 4) {
    const store = await storeFactory(t);
    let time = Date.parse("2026-11-20T18:00:00Z");
    const service = new GameService(store, () => new Date(time).toISOString());
    const ids = [];
    for (let i = 0; i < count; i++)
      ids.push(await service.provision({ subject: `auth0|${i}-${rid()}`, name: `Player ${i}` }));
    return {
      store,
      service,
      ids,
      advance: (ms = 2000) => {
        time += ms;
      },
    };
  }
  test(`${label}: watch invitations never allocate a seat or reveal the viewer's own private hand`, async t => {
    const f = await fixture(t);
    const [host, guest, stranger] = f.ids;
    const table = await f.service.createTable(host, { name: "Club pairs", target: 61, visibility: "private", spectators: true });
    await f.service.invite(host, table.id, guest);
    const preview = await f.service.table(guest, table.id, true);
    assert.equal(preview.seat, null);
    assert.deepEqual(preview.availableActions, []);
    assert.equal(preview.players.opp, null);
    await assert.rejects(f.service.table(stranger, table.id, true), isCode("NOT_FOUND"));
    f.advance(86400001);
    await assert.rejects(f.service.table(guest, table.id, true), isCode("NOT_FOUND"));
    await f.service.invite(host, table.id, guest);
    await f.service.join(guest, table.id, { requestId: rid() });
    const watch = await f.service.table(host, table.id, true);
    assert.equal(watch.seat, null);
    assert.deepEqual(watch.game?.ownHand, []);
    assert.deepEqual(watch.legalCardIds, []);
    assert.deepEqual(watch.availableActions, []);
    assert.equal((await f.service.table(host, table.id)).game?.ownHand.length, 6);
    const closedRail = await f.service.createTable(host, { name: "Quiet table", target: 61, visibility: "public", spectators: false });
    await assert.rejects(f.service.table(guest, closedRail.id, true), isCode("WATCH_UNAVAILABLE"));
  });
  async function activeTable(
    f: Awaited<ReturnType<typeof fixture>>,
    target: 61 | 121 = 61,
    privacy: "public" | "private" = "public",
  ) {
    const [a, b] = f.ids,
      t = await f.service.createTable(a, {
        name: "Conformance table",
        target,
        visibility: privacy,
        spectators: true,
      });
    if (privacy === "private") {
      const invitation = await f.service.invite(a, t.id, b);
      await f.service.respondInvite(b, invitation.id, true);
    } else await f.service.join(b, t.id, { requestId: rid(), revision: t.revision });
    return t.id;
  }

  test(`${label}: a seated player can repeat a private reminder after the bell without changing the game or its clock`, async t => {
    const f = await fixture(t);
    const [a, b, watcher] = f.ids;
    const waiting = await f.service.createTable(a, { name: "Turn reminders", visibility: "public", spectators: true,
      target: 61, turnClock: { seconds: 15, bell: true } });
    const id = waiting.id;
    await f.service.join(b, id, { requestId: rid(), revision: waiting.revision });
    let table = await f.service.table(a, id);
    assert.ok(!table.availableActions.includes("ping"));
    table = await f.service.action(a, id, { requestId: rid(), revision: table.revision,
      action: { type: "discard", cardIds: table.legalCardIds.slice(0, 2) } });
    f.advance(90_000);
    assert.ok(table.availableActions.includes("ping"));
    const send = { requestId: rid(), revision: table.revision };
    const [receipt, duplicate] = await Promise.all([f.service.ping(a,id,send), f.service.ping(a,id,send)]);
    assert.deepEqual(receipt, duplicate);
    const recipient = await f.service.table(b,id);
    assert.equal(recipient.lastPing?.id, send.requestId);
    assert.deepEqual(recipient.turnDeadlines, table.turnDeadlines);
    assert.equal(recipient.revision, table.revision);
    assert.equal((await f.service.table(a,id)).nextPingAt, receipt.nextAllowedAt);
    assert.equal((await f.service.table(a,id)).lastPing, undefined);
    assert.equal((await f.service.table(watcher,id,true)).lastPing, undefined);
    await assert.rejects(f.service.ping(watcher,id,{requestId:rid()}), isCode("SEAT_REQUIRED"));
    await assert.rejects(f.service.ping(a,id,{requestId:rid()}), isCode("PING_COOLDOWN"));
    f.advance(60_001);
    assert.equal((await f.service.table(b,id)).lastPing, undefined);
    const second = {requestId:rid(), revision:recipient.revision};
    await f.service.ping(a,id,second);
    assert.equal((await f.service.table(b,id)).lastPing?.id, second.requestId);
    await f.service.action(b,id,{ requestId:rid(), revision:recipient.revision,
      action: {type:"discard",cardIds:recipient.legalCardIds.slice(0,2)} });
    assert.equal((await f.service.table(b,id)).lastPing,undefined);
  });

  async function testTier(
    f: Awaited<ReturnType<typeof fixture>>,
    actor: string,
    tier: MemberDoc["membership"]["tier"],
  ) {
    await f.store.transact(async (tx) => {
      const member = (await tx.get<MemberDoc>("members", actor))!;
      tx.set("members", actor, { ...member, membership: { ...member.membership, tier } });
    });
  }

  test(`${label}: background play holds tournament seats, keeps the member online, and leaves real loss recoverable`, async t => {
    const f = await fixture(t), [host] = f.ids;
    const event = await f.service.tournaments.create(host, {name:"Evening club", visibility:"public", size:4, target:61, spectators:true});
    for (const member of f.ids.slice(1)) await f.service.tournaments.setRegistration(member,event.id,true);
    const started = await f.service.tournaments.start(host,event.id);
    const match = started.rounds[0][0];
    const [sitting, backgrounded] = match.players.map(p=>p.id);
    const poll = () => f.service.table(sitting,match.tableId,false,true);
    await poll();
    await f.service.activity(backgrounded,{background:true});
    f.advance(8*60_000);
    const protectedSeat = await poll();
    assert.equal(protectedSeat.status,"playing");
    assert.equal(protectedSeat.recovery,undefined);
    assert.equal(protectedSeat.players.opp?.online,true);
    await assert.rejects(f.service.resolveAbsence(sitting,match.tableId,{requestId:rid(),absent:"opp",deadline:0}),isCode("SEAT_RECOVERED"));
    assert.equal((await f.service.activity(backgrounded,{background:true})).notices.filter(n=>n.kind==="turn").length,1);
    f.advance(9*60_000);
    assert.equal((await poll()).recovery,undefined);
    await f.service.activity(backgrounded,{background:false});
    f.advance(40_000);
    assert.equal((await poll()).recovery?.remainingSeconds,300);
    assert.equal((await f.service.table(backgrounded,match.tableId)).endReason,null);
  });
  test(`${label}: phone alerts isolate turns, explicit invitations, scheduled entries and visible friend-hosted tournaments`, async t => {
    const f=await fixture(t),[member,friend,guest,stranger]=f.ids;
    const activity=()=>f.service.activity(member,{background:true,club:true});
    const request=await f.service.requestFriend(friend,member);
    assert.ok((await activity()).notices.some(n=>n.kind==="friend-request"));
    await f.service.respondFriend(member,request.id,true);
    const table=await f.service.createTable(friend,{name:"Afternoon table",visibility:"private",target:61,spectators:true});
    await f.service.invite(friend,table.id,member);
    const create=(owner:string,name:string,visibility:"public"|"private")=>f.service.tournaments.create(owner,{name,visibility,size:4,target:61,spectators:true});
    const publicEvent=await create(friend,"Friday game","public");
    const hidden=await create(friend,"Private game","private");
    const invitation=await create(friend,"Invited game","private");
    await f.service.tournaments.invite(friend,invitation.id,member);
    const outside=await create(stranger,"Stranger hosts","public");
    await f.store.transact(async tx=>{
      const e=(await tx.get<TournamentDoc>("tournaments",invitation.id))!;
      e.scheduledStartAt="2026-11-20T18:10:00.000Z"; tx.set("tournaments",e.id,e);
    });
    const alerts=(await activity()).notices;
    for(const [kind,target] of [["table-invite",table.id],["tournament-invite",invitation.id],["upcoming",invitation.id],["friend-host",publicEvent.id]])
      assert.ok(alerts.some(n=>n.kind===kind&&n.target===target),kind);
    assert.ok(!alerts.some(n=>n.target===hidden.id||n.target===outside.id));
    assert.deepEqual((await activity()).notices,alerts);
    assert.ok((await f.service.activity(member,{background:true,club:true,since:Date.parse("2030-01-01")})).notices
      .some(n=>n.kind==="friend-host"&&n.target===publicEvent.id));
    assert.ok(!JSON.stringify(alerts).includes("Invited game"));
    await f.service.respondInvite(member,table.id+"_"+member,true);
    assert.ok((await activity()).notices.some(n=>n.kind==="turn"&&n.target===table.id));
    assert.ok(!(await f.service.activity(guest,{background:true,club:true})).notices.some(n=>n.target===table.id));
    f.advance(11*60_000);
    assert.ok(!(await activity()).notices.some(n=>n.kind==="upcoming"));
    await f.service.block(member,friend,true);
    assert.ok(!(await activity()).notices.some(n=>["friend-host","tournament-invite"].includes(n.kind)));
  });
  test(`${label}: a tournament seat can return, and a witnessed disconnect settles one bracket result`, async t => {
    const f = await fixture(t, 5), [host, outsider] = [f.ids[0], f.ids[4]];
    const event = await f.service.tournaments.create(host, {
      name: "Recovery night", visibility: "public", size: 4, target: 61, spectators: false,
    });
    for (const id of f.ids.slice(1, 4)) await f.service.tournaments.setRegistration(id, event.id, true);
    const started = await f.service.tournaments.start(host, event.id);
    const match = started.rounds[0].find(row => row.players.every(p => p.id !== host))!;
    const [here, away] = match.players.map(p => p.id);
    const poll = (id: string) => f.service.table(id, match.tableId, false, true);
    const wait = async (ms = 20_000) => { f.advance(ms); return poll(here); };
    const initial = await poll(here);
    await poll(away);
    await wait();
    const first = (await wait()).recovery!;
    assert.equal(first.absent, "opp");
    assert.equal(first.remainingSeconds, 300);
    assert.equal(first.canResolve, false);
    assert.equal(initial.revision, (await poll(here)).revision);
    const request = { requestId: rid(), absent: first.absent, deadline: first.deadline! };
    await assert.rejects(f.service.resolveAbsence(here, match.tableId, request), isCode("SEAT_RECOVERED"));
    await assert.rejects(f.service.resolveAbsence(outsider, match.tableId, request), isCode("NOT_AUTHORIZED"));
    await poll(away);
    assert.equal((await poll(here)).recovery, undefined);
    await wait();
    const second = (await wait()).recovery!;
    assert.notEqual(second.deadline, first.deadline);
    // With no live witness, even an organizer cannot turn a shared outage into a loss.
    f.advance(9 * 60_000);
    const secondRequest = { ...request, deadline: second.deadline! };
    await assert.rejects(f.service.resolveAbsence(host, match.tableId, secondRequest), isCode("SEAT_RECOVERED"));
    const restarted = (await poll(here)).recovery!;
    assert.equal(restarted.remainingSeconds, 300);
    for (let i = 0; i < 15; i++) await wait();
    const ready = (await poll(here)).recovery!;
    assert.equal(ready.canResolve, true);
    assert.equal((await f.service.tournaments.get(host, event.id)).rounds[0].find(m => m.id === match.id)?.recovery?.deadline, ready.deadline);
    assert.equal((await f.service.tournaments.get(outsider, event.id)).rounds[0].find(m => m.id === match.id)?.recovery, undefined);
    await assert.rejects(f.service.resolveAbsence(host, match.tableId, secondRequest), isCode("SEAT_RECOVERED"));
    const settlement = { ...request, requestId: rid(), deadline: ready.deadline! };
    await Promise.all([f.service.resolveAbsence(host, match.tableId, settlement), f.service.resolveAbsence(host, match.tableId, settlement)]);
    assert.equal((await poll(away)).endReason, "disconnect");
    assert.equal((await f.service.history(here)).history[0].reason, "disconnect");
    assert.equal((await f.service.me(here)).stats.won, 1);
    assert.equal((await f.service.me(away)).stats.lost, 1);
    assert.equal((await f.service.tournaments.get(host, event.id)).rounds[0].find(m => m.id === match.id)?.winnerId, here);
  });

  test(`${label}: spectator chat is read-only during tournament rules and casual seats stay reserved`, async t => {
    const f = await fixture(t), [host, guest, watcher] = f.ids;
    const table = await f.service.createTable(host, { name: "Club table", target: 61, visibility: "public",
      spectators: true, rules: DEFAULT_TOURNAMENT_RULES });
    await f.service.join(guest, table.id, { requestId: rid() });
    const send = (actor: string) => f.service.sendMessage(actor, table.id, { requestId: rid(), text: "Good luck!" });
    await assert.rejects(send(watcher), isCode("SPECTATOR_CHAT_READ_ONLY"));
    await send(host);
    assert.equal((await f.service.messages(watcher, table.id)).length, 1);
    const poll = () => f.service.table(host, table.id, false, true);
    await poll(); f.advance(20_000); await poll(); f.advance(20_000);
    const reserved = (await poll()).recovery!;
    assert.equal(reserved.absent, "opp");
    assert.equal(reserved.deadline, null);
    assert.equal(reserved.canResolve, false);
    f.advance(900_000);
    assert.equal((await poll()).status, "playing");
    assert.equal((await f.service.table(host, table.id, true, true)).recovery, undefined);
    await f.service.leave(host, table.id, { requestId: rid() });
    assert.equal((await send(watcher)).text, "Good luck!");

    const event = await f.service.tournaments.create(host, {
      name: "Open gallery", visibility: "public", size: 4, target: 61, spectators: true,
    });
    for (const id of f.ids.slice(1)) await f.service.tournaments.setRegistration(id, event.id, true);
    const started = await f.service.tournaments.start(host, event.id);
    const match = started.rounds[0].find(row => row.players.every(p => p.id !== watcher))!;
    const gallery = await f.service.table(watcher, match.tableId);
    assert.equal(gallery.seat, null);
    assert.deepEqual(gallery.game?.ownHand, []);
    assert.deepEqual(gallery.availableActions, []);
    await f.service.sendMessage(match.players[0].id, match.tableId, { requestId: rid(), text: "Hello" });
    await assert.rejects(f.service.sendMessage(watcher, match.tableId, { requestId: rid(), text: "Hello" }), isCode("SPECTATOR_CHAT_READ_ONLY"));
    assert.equal((await f.service.messages(watcher, match.tableId))[0].text, "Hello");
  });

  test(`${label}: quick search pairs simultaneous applicants, resumes one table, retries once, and respects blocks`, async t => {
    const f = await fixture(t, 4), [a, b, c, d] = f.ids;
    const firstRequest = { requestId: rid() }, secondRequest = { requestId: rid() };
    const [first, second] = await Promise.all([f.service.quickMatch(a, firstRequest), f.service.quickMatch(b, secondRequest)]);
    assert.equal(first.id, second.id);
    const live = await f.service.table(a, first.id);
    assert.equal(live.quickMatch, true);
    assert.equal(live.status, "playing");
    assert.equal(live.seat, first.seat);
    assert.equal((await f.service.quickMatch(a, { requestId: rid() })).id, first.id);
    await f.service.leave(a, first.id, { requestId: rid(), revision: live.revision });
    assert.equal((await f.service.quickMatch(a, firstRequest)).id, first.id);
    assert.equal((await f.service.quickMatch(b, secondRequest)).status, "finished");
    const waiting = await f.service.quickMatch(c, { requestId: rid() });
    await f.service.block(c, d, true);
    const privateWait = await f.service.quickMatch(d, { requestId: rid() });
    assert.notEqual(waiting.id, privateWait.id);
    assert.equal(privateWait.status, "waiting");
    assert.equal((await f.service.quickMatch(a, { requestId: rid() })).status, "playing");
  });

  test(`${label}: leaving a quick match clears My tables and only scores a game that started`, async t => {
    const f = await fixture(t, 3);
    const [host, guest, watcher] = f.ids;
    const mine = async (actor: string) => (await f.service.tables(actor, "mine")).map(table => table.id);
    const custom = await f.service.createTable(host, { name: "Saturday club", visibility: "public", spectators: true, target: 61 });
    const waiting = await f.service.quickMatch(host, { requestId: rid() });
    assert.deepEqual(new Set(await mine(host)), new Set([custom.id, waiting.id]));
    const cancelled = await f.service.leave(host, waiting.id, { requestId: rid(), revision: waiting.revision });
    assert.equal(cancelled.status, "closed");
    assert.deepEqual(await mine(host), [custom.id]);
    assert.equal((await f.service.history(host)).history.length, 0);

    const search = await f.service.quickMatch(host, { requestId: rid() });
    const live = await f.service.quickMatch(guest, { requestId: rid() });
    assert.equal(live.id, search.id);
    assert.notEqual(live.id, waiting.id);
    await assert.rejects(f.service.leave(host, live.id, { requestId: rid(), revision: search.revision }), isCode("REVISION_CONFLICT"));
    await assert.rejects(f.service.leave(watcher, live.id, { requestId: rid() }), isCode("NOT_SEATED"));
    assert.equal((await f.service.table(host, live.id)).status, "playing");
    const exit = { requestId: rid(), revision: live.revision };
    const result = await f.service.leave(host, live.id, exit);
    assert.equal(result.endReason, "forfeit");
    assert.equal((await f.service.leave(host, live.id, exit)).revision, result.revision);
    assert.deepEqual(await mine(host), [custom.id]);
    assert.deepEqual(await mine(guest), []);
    for (const player of [host, guest]) {
      const { history } = await f.service.history(player);
      assert.equal(history.length, 1);
      assert.equal(history[0].tableId, live.id);
      assert.equal(history[0].won, player === guest);
      assert.equal(history[0].reason, "forfeit");
    }
    assert.notEqual((await f.service.quickMatch(host, { requestId: rid() })).id, live.id);
  });

  test(`${label}: creator clocks time actual decisions, preserve other-seat deadlines, and never force a move`, async t => {
    const f = await fixture(t), [a,b,watch] = f.ids;
    const defaults = {name:"Timed club",visibility:"public",spectators:true,target:61} as const;
    await assert.rejects(f.service.createTable(a,{...defaults,turnClock:{seconds:7,bell:false} as any}), isCode("INVALID_INPUT"));
    const create = {requestId:rid(),...defaults,turnClock:{seconds:15 as const,bell:true}};
    const t0 = await f.service.createTable(a, create);
    assert.deepEqual(t0.turnDeadlines, {});
    assert.deepEqual(t0.turnClock, create.turnClock);
    await assert.rejects(f.service.createTable(a,{...create,turnClock:{seconds:60,bell:false}}),isCode("IDEMPOTENCY_CONFLICT"));
    let v = await f.service.join(b,t0.id,{requestId:rid()});
    const deadline = v.turnDeadlines!.you!;
    assert.equal(deadline, Date.parse(v.updatedAt) + 15000 + DEAL_DURATION_MS);
    assert.equal(v.turnDeadlines!.opp,deadline);
    const propose = {requestId:rid(),settings:{seconds:30,bell:false}};
    await assert.rejects(f.service.setClock(b,t0.id,propose),isCode("HOST_ONLY"));
    await assert.rejects(f.service.setClock(watch,t0.id,propose),isCode("NOT_SEATED"));
    f.advance(20000);
    const move = {type:"discard" as const, cardIds:v.legalCardIds.slice(0,2)};
    v = await f.service.action(b,v.id,{requestId:rid(),revision:v.revision,action:move});
    assert.deepEqual(v.turnDeadlines, {you:deadline});
    v=await f.service.setClock(a,v.id,{requestId:rid(),settings:{seconds:15,bell:false}});
    assert.deepEqual(v.turnDeadlines,{you:deadline});
    v=await f.service.setClock(a,v.id,{requestId:rid(),settings:{seconds:30,bell:true}});
    assert.deepEqual(v.turnDeadlines,{you: Date.parse(v.updatedAt)+30000});
    v=await f.service.action(a,v.id,{requestId:rid(),revision:v.revision,action:{type:"discard",cardIds:v.legalCardIds.slice(0,2)}});
    assert.equal(Object.keys(v.turnDeadlines!).length,1);
    assert(v.turnDeadlines![v.game!.turn!]);
    v=await f.service.leave(a,v.id,{requestId:rid()});
    assert.deepEqual(v.turnDeadlines,{});
    await assert.rejects(f.service.setClock(a,t0.id,propose),isCode("CLOCK_UNAVAILABLE"));
  });

  test(`${label}: quick-match clock offers need the other seat's consent to the exact proposal`, async t => {
    const f=await fixture(t),[a,b,c]=f.ids;
    const {id}=await f.service.quickMatch(a,{requestId:rid()});
    const offer={requestId:rid(),settings:{seconds:30 as const,bell:true}};
    await assert.rejects(f.service.setClock(a,id,offer),isCode("NEED_OPPONENT"));
    await f.service.quickMatch(b,{requestId:rid()});
    let v=await f.service.setClock(a,id,offer);
    const proposalId=v.clockProposal!.id;
    assert.deepEqual(v.clockProposal,{id:proposalId,by:"you",settings:offer.settings});
    assert.equal(v.turnClock!.seconds,0);
    assert.deepEqual(v.turnDeadlines,{});
    assert.equal((await f.service.setClock(a,id,offer)).revision,v.revision);
    assert.equal((await f.service.table(c,id)).clockProposal,null);
    const approve={requestId:rid(),proposalId,revision:v.revision,accept:true};
    await assert.rejects(f.service.respondClock(a,id,approve),isCode("OPPONENT_ONLY"));
    await assert.rejects(f.service.respondClock(c,id,approve),isCode("NOT_SEATED"));
    await assert.rejects(f.service.setClock(b,id,{...offer,requestId:rid()}),isCode("PROPOSAL_PENDING"));
    v=await f.service.action(a,id,{requestId:rid(),revision:v.revision,action:{type:"discard",cardIds:v.legalCardIds.slice(0,2)}});
    v=await f.service.respondClock(b,id,approve);
    assert.equal(v.clockProposal,null);
    assert.deepEqual(v.turnClock,offer.settings);
    assert.deepEqual(v.turnDeadlines,{opp: Date.parse(v.updatedAt)+30000});
    assert.equal((await f.service.respondClock(b,id,approve)).revision,v.revision);
    const discardOffer={requestId:rid(),settings:{seconds:0,bell:false}};
    const toCancel=await f.service.setClock(b,id,discardOffer);
    await assert.rejects(f.service.respondClock(a,id,{requestId:rid(),proposalId,accept:true}),isCode("PROPOSAL_EXPIRED"));
    await f.service.respondClock(b,id,{requestId:rid(),proposalId:toCancel.clockProposal!.id,accept:false});
    const newer={...discardOffer,requestId:rid()};
    const toDecline=await f.service.setClock(a,id,newer);
    v=await f.service.respondClock(b,id,{requestId:rid(),proposalId:toDecline.clockProposal!.id,accept:false});
    assert.equal(v.clockProposal,null);
    assert.deepEqual(v.turnClock,offer.settings);
  });

  test(`${label}: match archives and club styles follow the signed-in member's current tier`, async (t) => {
    const f = await fixture(t, 2),
      [a, b] = f.ids;
    await assert.rejects(
      f.service.updateMe(a, { settings: { felt: "spruce" } }),
      isCode("CLUB_STYLE_REQUIRED"),
    );
    await testTier(f, a, "club");
    assert.equal(
      (await f.service.updateMe(a, { settings: { felt: "spruce" } })).settings.felt,
      "spruce",
    );
    for (const tier of ["free", "club", "plus"] as const) {
      await testTier(f, a, tier);
      await assert.rejects(f.service.updateMe(a, { settings: { felt: "midnight" } }), isCode("CLUB_STYLE_REQUIRED"));
    }
    await testTier(f, a, "pro");
    for (const felt of ["midnight", "prairie", "celadon"] as const) {
      assert.equal((await f.service.updateMe(a, { settings: { felt } })).settings.felt, felt);
    }
    await testTier(f, a, "club");
    assert.equal((await f.service.me(a)).settings.felt, "green");
    const completedAt = "2026-11-21T10:00:00.000Z";
    await f.store.transact(async (tx) => {
      for (let i = 0; i < 102; i++) {
        const id = `record-${String(i).padStart(3, "0")}`;
        tx.set("matchRecords", id, {
          id,
          memberId: a,
          opponentId: b,
          tableId: "table",
          gameNo: i + 1,
          you: 61,
          them: 45,
          won: true,
          skunk: false,
          reason: "completed",
          completedAt,
        });
      }
    });
    const first = await f.service.history(a);
    const second = await f.service.history(a, first.nextCursor);
    const last = await f.service.history(a, second.nextCursor);
    assert.equal(first.history.length, 50);
    assert.equal(second.history.length, 50);
    assert.equal(last.history.length, 2);
    assert.equal(last.nextCursor, null);
    assert.equal((await f.service.matchDetail(a, last.history[0].id)).id, last.history[0].id);
    assert.equal(
      new Set([...first.history, ...second.history, ...last.history].map((r) => r.id)).size,
      102,
    );
    await testTier(f, b, "pro");
    await assert.rejects(f.service.history(b, first.nextCursor), isCode("INVALID_CURSOR"));
    await assert.rejects(f.service.matchDetail(b, first.history[0].id), isCode("NOT_FOUND"));
    await testTier(f, a, "free");
    assert.equal((await f.service.me(a)).settings.felt, "green");
    assert.equal((await f.service.history(a)).nextCursor, null);
    await assert.rejects(f.service.history(a, first.nextCursor), isCode("CLUB_HISTORY_REQUIRED"));
    assert.equal((await f.service.matchDetail(a, first.history[49].id)).id, first.history[49].id);
    await assert.rejects(f.service.matchDetail(a, second.history[0].id), isCode("CLUB_HISTORY_REQUIRED"));
  });

  test(`${label}: coaching checks membership, seating, tournament exclusion and turn before charging`, async (t) => {
    const f = await fixture(t, 3),
      [a, b, spectator] = f.ids;
    const id = await activeTable(f),
      table = await f.service.table(a, id);
    await assert.rejects(
      f.service.coaching.advise(a, id, { requestId: rid(), revision: table.revision }),
      isCode("COACH_MEMBERSHIP_REQUIRED"),
    );
    await f.service.updateMe(a, { membership: { tier: "pro" } });
    assert.equal(
      (await f.service.me(a)).membership.tier,
      "free",
      "clients cannot grant coaching to themselves",
    );
    await testTier(f, a, "plus");
    await testTier(f, spectator, "pro");
    await assert.rejects(
      f.service.coaching.advise(spectator, id, { requestId: rid(), revision: table.revision }),
      isCode("COACH_PLAYER_ONLY"),
    );
    await assert.rejects(
      f.service.coaching.advise(a, id, { requestId: rid(), revision: table.revision - 1 }),
      isCode("STALE_REVISION"),
    );
    await f.store.transact(async (tx) => {
      const doc = (await tx.get<TableDoc>("tables", id))!;
      tx.set("tables", id, { ...doc, tournamentId: "tournament-coach-exclusion" });
    });
    await assert.rejects(
      f.service.coaching.advise(a, id, { requestId: rid(), revision: table.revision }),
      isCode("COACH_TOURNAMENT_DISABLED"),
    );
    await f.store.transact(async (tx) => {
      const doc = (await tx.get<TableDoc>("tables", id))!;
      tx.set("tables", id, { ...doc, tournamentId: null, matchType: "rated" });
    });
    await assert.rejects(
      f.service.coaching.advise(a, id, { requestId: rid(), revision: table.revision }),
      isCode("COACH_CASUAL_ONLY"),
    );
    await f.store.transact(async (tx) => {
      const doc = (await tx.get<TableDoc>("tables", id))!;
      tx.set("tables", id, { ...doc, matchType: "casual" });
    });
    await f.service.action(a, id, {
      requestId: rid(),
      revision: table.revision,
      action: { type: "discard", cardIds: table.game!.ownHand.slice(0, 2).map((card) => card.id) },
    });
    const after = await f.service.table(a, id);
    await assert.rejects(
      f.service.coaching.advise(a, id, { requestId: rid(), revision: after.revision }),
      isCode("COACH_NO_ACTION"),
    );
    assert.equal((await f.service.coaching.usage(a)).used, 0);
    const opponent = await f.service.table(b, id);
    await f.service.action(b, id, {
      requestId: rid(),
      revision: opponent.revision,
      action: {
        type: "discard",
        cardIds: opponent.game!.ownHand.slice(0, 2).map((card) => card.id),
      },
    });
    const pegging = await f.service.table(a, id);
    const notTurn = pegging.game!.turn === pegging.seat ? b : a;
    await testTier(f, notTurn, "plus");
    await assert.rejects(
      f.service.coaching.advise(notTurn, id, { requestId: rid(), revision: pegging.revision }),
      isCode("COACH_NO_ACTION"),
    );
  });

  test(`${label}: coach quotas are atomic, retries idempotent, and allowances reset by UTC month`, async (t) => {
    const f = await fixture(t, 2),
      [a] = f.ids,
      id = await activeTable(f);
    await testTier(f, a, "plus");
    const table = await f.service.table(a, id),
      input = { requestId: rid(), revision: table.revision };
    const results = await Promise.all([
      f.service.coaching.advise(a, id, input),
      f.service.coaching.advise(a, id, input),
      f.service.coaching.advise(a, id, input),
    ]);
    assert(results.every((result) => result.usage.used === 1));
    assert.equal((await f.service.coaching.usage(a)).remaining, 19);
    await assert.rejects(
      f.service.coaching.advise(a, id, { ...input, revision: table.revision + 1 }),
      isCode("IDEMPOTENCY_CONFLICT"),
    );
    await f.store.transact(async (tx) => {
      tx.set("coachUsage", `${a}_2026-11`, {
        id: `${a}_2026-11`,
        memberId: a,
        month: "2026-11",
        used: 19,
      });
    });
    const race = await Promise.allSettled([
      f.service.coaching.advise(a, id, { ...input, requestId: rid() }),
      f.service.coaching.advise(a, id, { ...input, requestId: rid() }),
    ]);
    assert.equal(race.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(
      (race.find((result) => result.status === "rejected") as PromiseRejectedResult).reason.code,
      "COACH_LIMIT_REACHED",
    );
    assert.equal((await f.service.coaching.usage(a)).used, 20);
    assert.equal(
      (await f.service.coaching.advise(a, id, input)).usage.used,
      20,
      "a retry at the limit does not spend again",
    );
    await testTier(f, a, "pro");
    assert.equal((await f.service.coaching.usage(a)).remaining, 80);
    f.advance(31 * 86400000);
    const reset = await f.service.coaching.usage(a);
    assert.equal(reset.month, "2026-12");
    assert.equal(reset.remaining, 100);
    assert.equal(reset.resetsAt, "2027-01-01T00:00:00.000Z");
    assert.equal(
      (await f.service.coaching.advise(a, id, input)).usage.used,
      0,
      "an old response replay in a new month remains free",
    );
  });

  test(`${label}: coach output is derived only from the player's authorized cards and never changes the game`, async (t) => {
    const f = await fixture(t, 2),
      [a] = f.ids,
      id = await activeTable(f);
    await testTier(f, a, "plus");
    const snapshot = await f.service.table(a, id),
      before = await f.store.get<TableDoc>("tables", id);
    const input = { requestId: rid(), revision: snapshot.revision };
    const result = await f.service.coaching.advise(a, id, input);
    assert.deepEqual(
      result.advice,
      advisePosition({
        phase: "discard",
        ownHand: snapshot.game!.ownHand,
        ownCrib: snapshot.game!.dealer === snapshot.seat,
        count: 0,
        sequence: [],
        previous: [],
        starter: null,
      }),
    );
    assert.deepEqual(await f.store.get<TableDoc>("tables", id), before);
    assert(!JSON.stringify(result).includes('"hands"'));
    assert(!JSON.stringify(result).includes('"deck"'));
    assert(!JSON.stringify(result).includes('"authSubject"'));
    assert.equal(result.revision, snapshot.revision);
    assert(
      result.advice.cardIds.every((value) =>
        snapshot.game!.ownHand.some((card) => card.id === value),
      ),
    );
    const exported = await f.service.exportData(a);
    assert.equal(exported.coaching.usage[0].used, 1);
    assert.deepEqual(exported.coaching.analyses[0].response, result);
    assert.equal((await f.service.exportData(f.ids[1])).coaching.analyses.length, 0);
    await f.store.transact(async (tx) =>
      tx.set("tables", id, { ...before!, tournamentId: "now-a-tournament" }),
    );
    await assert.rejects(
      f.service.coaching.advise(a, id, input),
      isCode("COACH_TOURNAMENT_DISABLED"),
      "cached advice cannot bypass a tournament prohibition",
    );
    await f.store.transact(async (tx) =>
      tx.set("tables", id, { ...before!, seats: { you: null, opp: f.ids[1] } }),
    );
    await assert.rejects(
      f.service.coaching.advise(a, id, input),
      isCode("COACH_PLAYER_ONLY"),
      "cached advice is not returned after losing a seat",
    );
  });

  test(`${label}: private Pro notebook supports notes, bookmarks and stable bounded pages without spending quota`, async (t) => {
    const f = await fixture(t, 3),
      [a, b, outsider] = f.ids,
      id = await activeTable(f);
    await assert.rejects(f.service.coaching.notebook(a), isCode("NOTEBOOK_MEMBERSHIP_REQUIRED"));
    await testTier(f, a, "plus");
    const table = await f.service.table(a, id);
    await f.service.coaching.advise(a, id, { requestId: rid(), revision: table.revision });
    await assert.rejects(f.service.coaching.notebook(a), isCode("NOTEBOOK_MEMBERSHIP_REQUIRED"));
    await testTier(f, a, "pro");
    await testTier(f, b, "pro");
    await testTier(f, outsider, "pro");
    for (let index = 0; index < 4; index++)
      await f.service.coaching.advise(a, id, { requestId: rid(), revision: table.revision });
    await f.service.coaching.advise(b, id, { requestId: rid(), revision: table.revision });
    const usage = await f.service.coaching.usage(a);
    const first = await f.service.coaching.notebook(a, { limit: "2" });
    const second = await f.service.coaching.notebook(a, { limit: "2", cursor: first.nextCursor });
    const third = await f.service.coaching.notebook(a, { limit: "2", cursor: second.nextCursor });
    const all = [...first.entries, ...second.entries, ...third.entries];
    assert.equal(all.length, 5);
    assert.equal(
      new Set(all.map((e) => e.id)).size,
      5,
      "equal timestamps never skip or duplicate entries",
    );
    assert.equal(third.nextCursor, null);
    assert(all.every((e) => e.gameNo === table.gameNo && e.tableId === id));
    assert(all.every((e) => e.ownHand.length === 6 && e.chosenAction === null && !e.completed));
    assert.deepEqual((await f.service.coaching.notebook(outsider)).entries, []);
    await assert.rejects(
      f.service.coaching.updateNote(b, all[0].id, { note: "Someone else's note" }),
      isCode("NOT_FOUND"),
    );
    const saved = await f.service.coaching.updateNote(a, all[0].id, {
      note: "  Save a five for later.  ",
      bookmarked: true,
    });
    assert.equal(saved.note, "Save a five for later.");
    assert.equal(saved.bookmarked, true);
    assert.deepEqual(
      (await f.service.coaching.notebook(a, { bookmarked: "true" })).entries.map((e) => e.id),
      [saved.id],
    );
    await assert.rejects(
      f.service.coaching.notebook(a, { bookmarked: "true", cursor: first.nextCursor }),
      isCode("INVALID_CURSOR"),
    );
    await assert.rejects(
      f.service.coaching.notebook(b, { cursor: first.nextCursor }),
      isCode("INVALID_CURSOR"),
    );
    await assert.rejects(
      f.service.coaching.notebook(a, { cursor: "garbage" }),
      isCode("INVALID_CURSOR"),
    );
    await assert.rejects(f.service.coaching.notebook(a, { limit: "41" }), isCode("INVALID_INPUT"));
    await assert.rejects(
      f.service.coaching.updateNote(a, saved.id, { note: "x".repeat(1001) }),
      isCode("INVALID_INPUT"),
    );
    await assert.rejects(
      f.service.coaching.updateNote(a, saved.id, { bookmarked: "true" }),
      isCode("INVALID_INPUT"),
    );
    await f.service.coaching.updateNote(a, saved.id, { bookmarked: false });
    assert.equal((await f.service.coaching.notebook(a, { bookmarked: "true" })).entries.length, 0);
    assert.deepEqual(await f.service.coaching.usage(a), usage);
    const exported = await f.service.exportData(a);
    assert(exported.coaching.analyses.some((e) => e.note === saved.note));
    assert.equal(exported.coaching.analyses.length, 5);
    await f.store.transact(async (tx) => {
      const member = (await tx.get<MemberDoc>("members", a))!;
      tx.set("members", a, {
        ...member,
        membership: { ...member.membership, status: "suspended" },
      });
    });
    await assert.rejects(f.service.coaching.notebook(a), isCode("MEMBERSHIP_INACTIVE"));
  });

  test(`${label}: daily discard accepts the first valid throw once per member and UTC day`, async t => {
    const f = await fixture(t, 2), [a, b] = f.ids;
    const start = await f.service.coaching.dailyStatus(a);
    assert.deepEqual(start, { day: "2026-11-20", cardIds: null });
    const hand = dailyDeal(start.day).cards.map(c => c.id);
    const attempts = [hand.slice(0,2), hand.slice(2,4)];
    await assert.rejects(f.service.coaching.submitDaily(a, { day:start.day, cardIds:[hand[0],hand[0]] }), isCode("INVALID_INPUT"));
    const answers = await Promise.all(attempts.map(cardIds => f.service.coaching.submitDaily(a, { day:start.day, cardIds })));
    assert.deepEqual(answers[0],answers[1]);
    assert.deepEqual(await f.service.coaching.dailyStatus(a),answers[0]);
    assert.equal((await f.service.coaching.dailyStatus(b)).cardIds,null);
    assert.equal((await f.service.me(a)).stats.played,0);
    f.advance(86_400_000);
    assert.deepEqual(await f.service.coaching.dailyStatus(a),{day:"2026-11-21",cardIds:null});
    await assert.rejects(f.service.coaching.submitDaily(a,{day:start.day,cardIds:attempts[0]}),isCode("DAILY_CHANGED"));
  });

  test(`${label}: archive discard review accepts only own finished casual hands for Pro`, async t => {
    const f=await fixture(t,3), [a,b,viewer]=f.ids, id=await activeTable(f);
    await testTier(f,a,"pro");
    await testTier(f,viewer,"pro");
    const table=await f.service.table(a,id), recordId=id+"_"+table.gameNo+"_"+a;
    await assert.rejects(f.service.coaching.discardReview(a,recordId,1),isCode("NOT_FOUND"));
    const chosen=table.game!.ownHand.slice(0,2).map(c=>c.id);
    await f.service.action(a,id,{requestId:rid(),revision:table.revision,action:{type:"discard",cardIds:chosen}});
    const turn=await f.service.table(b,id);
    await f.service.leave(b,id,{requestId:rid(),revision:turn.revision});
    assert.equal((await f.service.matchDetail(a,recordId)).canReviewDiscards,true);
    const review=await f.service.coaching.discardReview(a,recordId,1);
    assert.deepEqual(review.chosen.cards.map(c=>c.id).sort(),[...chosen].sort());
    assert.equal((await f.service.coaching.usage(a)).used,0);
    await assert.rejects(f.service.coaching.discardReview(viewer,recordId,1),isCode("NOT_FOUND"));
    await assert.rejects(f.service.coaching.discardReview(b,recordId,1),isCode("NOTEBOOK_MEMBERSHIP_REQUIRED"));
    await assert.rejects(f.service.coaching.discardReview(a,recordId,99),isCode("REVIEW_UNAVAILABLE"));
    await f.store.transact(async tx=>{
      const current=(await tx.get<TableDoc>("tables",id))!;
      tx.set("tables",id,{...current,rules:DEFAULT_TOURNAMENT_RULES});
    });
    assert.equal((await f.service.matchDetail(a,recordId)).canReviewDiscards,undefined);
    await assert.rejects(f.service.coaching.discardReview(a,recordId,1),isCode("COACH_CASUAL_ONLY"));
  });

  test(`${label}: saved casual review records accepted own decisions across opponent revisions and rematches`, async (t) => {
    const f = await fixture(t, 3),
      [a, b, spectator] = f.ids,
      id = await activeTable(f);
    await testTier(f, a, "pro");
    await testTier(f, spectator, "pro");
    const table = await f.service.table(a, id);
    const advice = await f.service.coaching.advise(a, id, {
      requestId: rid(),
      revision: table.revision,
    });
    await assert.rejects(
      f.service.coaching.gameReview(a, id, table.gameNo),
      isCode("REVIEW_UNAVAILABLE"),
    );
    await assert.rejects(
      f.service.action(a, id, {
        requestId: rid(),
        revision: table.revision,
        action: { type: "discard", cardIds: ["not-a-card", "invalid"] },
      }),
      isCode("INVALID_MOVE"),
    );
    assert.equal((await f.service.coaching.notebook(a)).entries[0].chosenAction, null);
    const opponent = await f.service.table(b, id);
    await f.service.action(b, id, {
      requestId: rid(),
      revision: opponent.revision,
      action: { type: "discard", cardIds: opponent.game!.ownHand.slice(0, 2).map((c) => c.id) },
    });
    const revised = await f.service.table(a, id);
    const input = {
      requestId: rid(),
      revision: revised.revision,
      action: { type: "discard" as const, cardIds: [...advice.advice.cardIds].reverse() },
    };
    await f.service.action(a, id, input);
    await f.service.action(a, id, input);
    const entry = (await f.service.coaching.notebook(a)).entries[0];
    assert.deepEqual(entry.chosenAction, input.action);
    assert.equal(entry.followedRecommendation, true);
    assert.deepEqual(entry.ownHand, table.game!.ownHand);
    const latest = await f.service.table(b, id);
    await f.service.leave(b, id, { requestId: rid(), revision: latest.revision });
    const review = await f.service.coaching.gameReview(a, id, table.gameNo);
    assert.equal(review.coverage, "coached-decisions-only");
    assert.equal(review.summaryScope, "page");
    assert.deepEqual(review.summary, {
      analysedDecisions: 1,
      recordedChoices: 1,
      followedRecommendations: 1,
    });
    assert.equal(review.entries[0].completed, true);
    assert.equal(review.reason, "forfeit");
    assert.equal(review.won, true);
    assert(!JSON.stringify(review).includes('"deck"'));
    assert(!JSON.stringify(review).includes('"hands"'));
    assert(!JSON.stringify(review).includes('"authSubject"'));
    await assert.rejects(
      f.service.coaching.gameReview(spectator, id, table.gameNo),
      isCode("REVIEW_UNAVAILABLE"),
    );
    for (const actor of [a, b]) {
      const finished = await f.service.table(actor, id);
      await f.service.rematch(actor, id, { requestId: rid(), revision: finished.revision });
    }
    assert.equal((await f.service.table(a, id)).gameNo, table.gameNo + 1);
    assert.deepEqual(
      (await f.service.coaching.gameReview(a, id, table.gameNo)).summary,
      review.summary,
    );
    await assert.rejects(
      f.service.coaching.gameReview(a, id, table.gameNo + 1),
      isCode("REVIEW_UNAVAILABLE"),
    );
    assert.deepEqual(
      (await f.service.exportData(a)).coaching.analyses[0].chosenAction,
      input.action,
    );
  });

  test(`${label}: notebook handles legacy advice honestly and cannot expose cached tournament or rated advice`, async (t) => {
    const f = await fixture(t, 2),
      [a, b] = f.ids,
      id = await activeTable(f);
    await testTier(f, a, "pro");
    const table = await f.service.table(a, id);
    await f.service.coaching.advise(a, id, { requestId: rid(), revision: table.revision });
    const entry = (await f.service.coaching.notebook(a)).entries[0];
    await f.store.transact(async (tx) => {
      const doc = (await tx.get<CoachAnalysisDoc>("coachAnalyses", entry.id))!;
      const { position, gameNo, decisionId, tableName, note, bookmarked, ...legacy } = doc;
      tx.set("coachAnalyses", doc.id, legacy);
    });
    const legacy = (await f.service.coaching.notebook(a)).entries[0];
    assert.deepEqual(legacy.ownHand, []);
    assert.equal(legacy.gameNo, null);
    assert.equal(legacy.chosenAction, null);
    assert.equal(legacy.followedRecommendation, null);
    assert.equal(legacy.completed, false);
    await f.service.leave(b, id, { requestId: rid(), revision: table.revision });
    for (const change of [
      { tournamentId: "never-coach-tournaments" },
      { tournamentId: null, matchType: "rated" as const },
    ]) {
      await f.store.transact(async (tx) => {
        const doc = (await tx.get<TableDoc>("tables", id))!;
        tx.set("tables", id, { ...doc, ...change });
      });
      assert.equal((await f.service.coaching.notebook(a)).entries.length, 0);
      await assert.rejects(
        f.service.coaching.updateNote(a, entry.id, { note: "No bypass" }),
        isCode("NOT_FOUND"),
      );
      await assert.rejects(
        f.service.coaching.gameReview(a, id, table.gameNo),
        isCode("COACH_CASUAL_ONLY"),
      );
    }
  });

  test(`${label}: fresh memberships, settings and unique handles are server-controlled`, async (t) => {
    const f = await fixture(t),
      [a, b] = f.ids;
    const me = await f.service.me(a);
    assert.deepEqual(me.stats, { played: 0, won: 0, lost: 0, skunks: 0 });
    assert.equal(me.membership.tier, "free");
    assert.equal(me.membership.role, "member");
    await f.service.updateMe(a, {
      handle: "test_handle",
      displayName: "Alice",
      membership: { role: "admin" },
      settings: { felt: "blue" },
    });
    assert.equal((await f.service.me(a)).membership.role, "member");
    assert.equal((await f.service.me(a)).settings.felt, "blue");
    await assert.rejects(f.service.updateMe(b, { handle: "test_handle" }), isCode("HANDLE_TAKEN"));
    const members = await f.service.searchMembers(b, "test_");
    assert.equal(members[0].id, a);
    assert(!JSON.stringify(members).includes("authSubject"));
    const subject = `auth0|future-${rid()}`;
    const reserved = `player_${f.service.memberId(subject).slice(2, 14)}`;
    await f.service.updateMe(b, { handle: reserved });
    const next = await f.service.provision({ subject });
    assert.notEqual((await f.service.me(next)).member.handle, reserved);
    assert.equal((await f.service.me(b)).member.handle, reserved);
    assert.equal((await f.service.searchMembers(a, reserved))[0].id, b);
  });

  test(`${label}: handles are claimed atomically, names are optional, and sign-in defaults stay private`, async (t) => {
    const f = await fixture(t, 2), [a, b] = f.ids;
    const raw = await f.service.provision({ subject: `auth0|${rid()}`, name: "private@example.test" });
    assert.equal((await f.store.get<MemberDoc>("members", raw))!.displayName, "Club member");
    assert(!JSON.stringify((await f.service.memberProfile(a, raw)).member).includes("private@example.test"));
    assert.deepEqual(await f.service.handleAvailability(a, "Same_Handle"), { available: true });
    const claims = await Promise.allSettled([
      f.service.updateMe(a, { handle: "Same_Handle" }), f.service.updateMe(b, { handle: "same_handle" }),
    ]);
    assert.equal(claims.filter(result => result.status === "fulfilled").length, 1);
    assert(claims.some(result => result.status === "rejected" && isCode("HANDLE_TAKEN")(result.reason)));
    const winner = claims[0].status === "fulfilled" ? a : b, loser = winner === a ? b : a;
    assert.deepEqual(await f.service.handleAvailability(loser, "SAME_HANDLE"), { available: false });
    assert.deepEqual(await f.service.handleAvailability(winner, "same_handle"), { available: true });
    const claimed = await f.service.me(winner);
    assert.equal(claimed.needsHandle, false);
    assert.equal(claimed.member.displayName, "@same_handle");
    assert.equal(claimed.fullName, "");
    assert.equal((await f.service.updateMe(winner, { fullName: "Ana Silva" })).member.displayName, "Ana Silva");
    assert.equal((await f.service.updateMe(winner, { fullName: "  ", handle: "New_Peg" })).member.displayName, "@new_peg");
    assert.equal((await f.service.updateMe(loser, { handle: "same_handle" })).member.displayName, "@same_handle");
    const denied = await f.service.me(winner);
    await assert.rejects(f.service.updateMe(winner, { fullName: "Wrong", handle: "same_handle" }), isCode("HANDLE_TAKEN"));
    assert.deepEqual(await f.service.me(winner), denied);
    const tableId = await activeTable(f);
    assert.equal((await f.service.table(winner, tableId)).players[claimed.member.id === a ? "you" : "opp"]?.displayName, "@new_peg");
    assert.deepEqual(Object.values((await f.store.get<TableDoc>("tables", tableId))!.game!.names).sort(), ["@new_peg", "@same_handle"]);
    const renamed = await f.service.updateMe(winner, { displayName: "B", handle: "new_peg" });
    assert.equal(renamed.fullName, "B");
    const snapshot = await f.service.table(winner, tableId);
    assert(!JSON.stringify(snapshot).includes("@new_peg cut"));
    assert(!snapshot.game!.events.some(event => event.label.includes("@new_peg")));
  });

  test(`${label}: existing chosen handles and edited names survive setup while provider defaults stay private`, async (t) => {
    const f = await fixture(t, 0);
    const cases = [
      { subject: "dev:original_login", name: "original_login", previous: "original_login", expected: "", customHandle: false },
      { subject: "dev:local_alias", name: "local_alias", previous: "Pat Jones", expected: "Pat Jones", customHandle: false },
      { subject: "auth0|1234", name: "Private Provider Name", previous: "Private Provider Name", expected: "", customHandle: true },
      { subject: "auth0|5678", name: "Provider Name", previous: "Club Captain", expected: "Club Captain", customHandle: true },
      { subject: "auth0|9012", name: undefined, previous: "private@example.test", expected: "", customHandle: true },
    ];
    for (const [i, c] of cases.entries()) {
      const id = await f.service.provision(c);
      const handle = c.customHandle ? `club_${i}` : `player_${id.slice(2, 14)}`;
      await f.store.transact(async tx => {
        const doc = (await tx.get<MemberDoc>("members", id))!;
        delete doc.fullName;
        delete doc.handleChosen;
        tx.set("members", id, { ...doc, handle, displayName: c.previous });
        tx.set("handles", handle, { memberId: id });
      });
      await f.service.provision(c);
      const current = await f.service.me(id);
      assert.equal(current.needsHandle, !c.customHandle);
      assert.equal(current.member.handle, handle);
      assert.equal(current.fullName, c.expected);
      assert.equal(current.member.displayName, c.expected || `@${handle}`);
      // Deliberately retaining one's old generated handle completes setup as well.
      if (!c.customHandle) assert.equal((await f.service.updateMe(id, { handle })).needsHandle, false);
    }
  });

  test(`${label}: guided hints default on, upgrade older members and persist explicit choices`, async (t) => {
    const f = await fixture(t, 1),
      [id] = f.ids;
    assert.equal((await f.service.me(id)).settings.hints, true);
    await f.service.updateMe(id, { settings: { hints: false, sound: false, felt: "blue" } });
    assert.equal((await f.service.me(id)).settings.hints, false);
    assert.equal((await f.store.get<MemberDoc>("members", id))!.settings.hints, false);
    for (const hints of ["false", 0, null, {}]) {
      await assert.rejects(
        f.service.updateMe(id, { settings: { hints } }),
        isCode("INVALID_INPUT"),
      );
      assert.equal((await f.service.me(id)).settings.hints, false);
    }
    await f.store.transact(async (tx) => {
      const member = (await tx.get<MemberDoc>("members", id))!;
      const { hints: _oldHints, ...legacySettings } = member.settings;
      tx.set("members", id, { ...member, settings: legacySettings });
    });
    const restored = await f.service.me(id);
    assert.equal(restored.settings.hints, true);
    assert.equal(restored.settings.sound, false);
    assert.equal(restored.settings.felt, "blue");
    await f.service.updateMe(id, { settings: { hints: false } });
    assert.equal((await f.store.get<MemberDoc>("members", id))!.settings.hints, false);
  });

  test(`${label}: one-step friend invitations create one private table and roll back a failed invitation`, async t => {
    const f = await fixture(t, 3);
    const [host, guest, other] = f.ids;
    const input: CreateTableInput = {
      name: "", target: 121, visibility: "private", spectators: false, requestId: rid(), inviteeId: guest,
    };
    const [first, repeat] = await Promise.all([f.service.createTable(host, input), f.service.createTable(host, input)]);
    assert.equal(first.id, repeat.id);
    assert.equal(first.visibility, "private");
    assert.deepEqual(first.pendingInviteeIds, [guest]);
    assert.equal((await f.service.table(guest, first.id)).pendingInviteeIds, undefined);
    assert.deepEqual((await f.service.social(guest)).invites.map(i => i.tableId), [first.id]);
    await assert.rejects(f.service.createTable(host, { ...input, inviteeId: other }), isCode("IDEMPOTENCY_CONFLICT"));
    await f.service.block(other, host, true);
    await assert.rejects(f.service.createTable(host, { ...input, inviteeId: other, requestId: rid() }), isCode("UNAVAILABLE"));
    assert.equal((await f.store.list("tables")).length, 1);
    assert.equal((await f.store.list("invites")).length, 1);

    f.advance();
    const fresh = await f.service.createTable(host, { ...input, requestId: rid() });
    assert.notEqual(fresh.id, first.id);
    assert.equal((await f.service.createTable(host, input)).status, "closed", "A delayed retry must not reopen the old table.");
    assert.deepEqual((await f.service.tables(host, "mine")).map(table => table.id), [fresh.id]);
    const offers = (await f.service.social(guest)).invites;
    assert.deepEqual(offers.map(i => i.tableId), [fresh.id]);
    const joined = await f.service.respondInvite(guest, offers[0].id, true);
    assert.equal(joined?.id, fresh.id);
    assert.equal(joined?.seat, "opp");
  });

  test(`${label}: one-step friend invitations can replace a reservation at the active table limit`, async t => {
    const f = await fixture(t, 3);
    const [host, guest, other] = f.ids;
    const input: CreateTableInput = { name: "", target: 121, visibility: "private", spectators: false };
    for (let i = 0; i < 9; i++) await f.service.createTable(host, input);
    const first = await f.service.createTable(host, { ...input, requestId: rid(), inviteeId: guest });
    f.advance(61_000);
    await assert.rejects(f.service.createTable(host, { ...input, requestId: rid(), inviteeId: other }), isCode("TABLE_LIMIT"));
    assert.equal((await f.service.social(other)).invites.length, 0);
    const fresh = await f.service.createTable(host, { ...input, requestId: rid(), inviteeId: guest });
    assert.equal((await f.service.table(host, first.id)).status, "closed");
    assert.deepEqual((await f.service.social(guest)).invites.map(i => i.tableId), [fresh.id]);
    assert.equal((await f.service.tables(host, "mine")).length, 10);
  });

  test(`${label}: table creation retries are normalized, concurrent, actor-scoped and charged once`, async (t) => {
    const f = await fixture(t, 2),
      [host, guest] = f.ids;
    const input: CreateTableInput = {
      requestId: rid(),
      name: "  One evening  ",
      target: 61,
      visibility: "public",
      spectators: true,
    };
    const created = await Promise.all([
      f.service.createTable(host, input),
      f.service.createTable(host, { ...input, name: "One evening" }),
      f.service.createTable(host, input),
    ]);
    assert.equal(new Set(created.map((value) => value.id)).size, 1);
    assert.equal((await f.store.list("tables")).length, 1);
    assert.equal(created[0].name, "One evening");
    assert.equal(created[0].autoGo, true);
    assert.equal((await f.service.createTable(host, { ...input, autoGo: false })).id, created[0].id);
    await assert.rejects(f.service.createTable(host, { ...input, autoGo: "false" } as any), isCode("INVALID_INPUT"));
    assert(!Object.hasOwn(created[0], "creationFingerprint"));
    await assert.rejects(
      f.service.createTable(host, { ...input, target: 121 }),
      isCode("IDEMPOTENCY_CONFLICT"),
    );
    const rate = (await f.store.list<{ id: string; count: number }>("rateLimits")).find((value) =>
      value.id.startsWith(`${host}_create_`),
    );
    assert.equal(rate!.count, 1);
    await f.service.join(guest, created[0].id, { requestId: rid() });
    const resumed = await f.service.createTable(host, input);
    assert.equal(resumed.id, created[0].id);
    assert.equal(resumed.status, "playing");
    assert.equal(resumed.game!.ownHand.length, 6);
    const otherActor = await f.service.createTable(guest, input);
    assert.notEqual(otherActor.id, created[0].id);
    const { requestId: _key, ...legacy } = input;
    const firstLegacy = await f.service.createTable(host, legacy);
    const secondLegacy = await f.service.createTable(host, legacy);
    assert.notEqual(
      firstLegacy.id,
      secondLegacy.id,
      "clients without a key retain legacy creation behavior",
    );
  });

  test(`${label}: member profiles project real results without exposing private games, blocks or hidden presence`, async (t) => {
    const f = await fixture(t),
      [a, b, viewer] = f.ids;
    const tableId = await activeTable(f);
    const initial = await f.service.memberProfile(viewer, a);
    assert.equal(initial.watchTableId, tableId);
    assert.equal(initial.relationship, "none");
    assert.deepEqual(initial.skill, {
      value: null,
      status: "unrated",
      ratedGames: 0,
      calculation: "not-active",
    });
    assert.equal(initial.sportsmanship.status, "not-active");
    assert.equal(initial.sportsmanship.verifiedOpponents, 0);
    assert.equal(initial.membership.tier, "free");
    for (const field of ["authSubject", "settings", "blockedMemberIds", "role"])
      assert(!JSON.stringify(initial).includes(`"${field}"`));
    const request = await f.service.requestFriend(viewer, a);
    assert.equal((await f.service.memberProfile(viewer, a)).relationship, "outgoing");
    assert.equal((await f.service.memberProfile(a, viewer)).relationship, "incoming");
    await f.service.respondFriend(a, request.id, true);
    assert.equal((await f.service.memberProfile(viewer, a)).relationship, "friend");
    await f.service.updateMe(a, { settings: { showOnline: false } });
    const hidden = await f.service.memberProfile(viewer, a);
    assert.equal(hidden.watchTableId, null);
    assert.equal(hidden.member.online, false);
    assert.equal(hidden.member.lastSeenAt, "");
    await f.service.updateMe(a, { settings: { showOnline: true } });
    await f.service.block(viewer, b, true);
    await assert.rejects(f.service.table(viewer, tableId), isCode("NOT_FOUND"));
    assert.equal(
      (await f.service.tables(viewer, "public")).some((table) => table.id === tableId),
      false,
    );
    assert.equal((await f.service.table(a, tableId)).id, tableId);
    assert.equal(
      (await f.service.memberProfile(viewer, a)).watchTableId,
      null,
      "watch must not reveal a blocked opponent",
    );
    await f.service.block(viewer, b, false);
    await f.service.leave(b, tableId, { requestId: rid() });
    const publicResult = await f.service.memberProfile(viewer, a);
    assert.deepEqual(publicResult.stats, { played: 1, won: 1, lost: 0, skunks: 0 });
    assert.equal(publicResult.recentMatches.length, 1);
    assert.equal(publicResult.recentMatches[0].opponent.id, b);
    assert.equal(publicResult.recentMatches[0].matchType, "casual");
    assert.equal(publicResult.watchTableId, null);
    const privateId = await activeTable(f, 61, "private");
    assert.equal((await f.service.memberProfile(viewer, a)).watchTableId, null);
    await f.service.leave(b, privateId, { requestId: rid() });
    const publicProfile = await f.service.memberProfile(viewer, a);
    assert.equal(
      publicProfile.stats.played,
      2,
      "completed human results remain the aggregate record",
    );
    assert.equal(
      publicProfile.recentMatches.length,
      1,
      "private match detail is viewer-restricted",
    );
    assert(!JSON.stringify(publicProfile).includes(privateId));
    const own = await f.service.memberProfile(a, a);
    assert.equal(own.relationship, "self");
    assert.equal(own.recentMatches.length, 2);
    assert.equal(own.ratedStats.played, 0);
    await f.service.block(viewer, a, true);
    await assert.rejects(f.service.memberProfile(viewer, a), isCode("NOT_FOUND"));
    await f.service.block(viewer, a, false);
    await f.service.block(a, viewer, true);
    await assert.rejects(f.service.memberProfile(viewer, a), isCode("NOT_FOUND"));
    await f.store.transact(async (tx) => {
      const member = (await tx.get<MemberDoc>("members", b))!;
      tx.set("members", b, {
        ...member,
        membership: { ...member.membership, status: "suspended" },
      });
    });
    await assert.rejects(f.service.memberProfile(viewer, b), isCode("NOT_FOUND"));
  });

  test(`${label}: match classification defaults legacy play to casual and rejects unavailable rated play`, async (t) => {
    const f = await fixture(t),
      [a] = f.ids;
    const input: CreateTableInput = {
      name: "Casual table",
      target: 61,
      visibility: "public",
      spectators: true,
    };
    for (const value of [null, "ranked", 1, {}]) {
      await assert.rejects(
        f.service.createTable(a, { ...input, matchType: value } as any),
        isCode("INVALID_INPUT"),
      );
    }
    await assert.rejects(
      f.service.createTable(a, { ...input, matchType: "rated" }),
      isCode("RATING_NOT_ACTIVE"),
    );
    await assert.rejects(
      f.service.tournaments.create(a, { ...input, size: 4, matchType: "rated" }),
      isCode("RATING_NOT_ACTIVE"),
    );
    assert.equal((await f.store.list("tables")).length, 0);
    assert.equal((await f.store.list("tournaments")).length, 0);
    const table = await f.service.createTable(a, { ...input, requestId: rid() });
    assert.equal(table.matchType, "casual");
    await f.store.transact(async (tx) => {
      const stored = (await tx.get<TableDoc>("tables", table.id))!;
      const { matchType: _legacy, ...legacy } = stored;
      tx.set("tables", table.id, legacy);
    });
    assert.equal((await f.service.table(a, table.id)).matchType, "casual");
    const event = await f.service.tournaments.create(a, { ...input, size: 4 });
    assert.equal(event.matchType, "casual");
    assert.equal(
      (await f.service.memberProfile(a, a)).tournamentStats.played,
      0,
      "registration is not a tournament played",
    );
  });

  test(`${label}: old creation receipts still match when a Go preference is present or omitted`, async t => {
    const f = await fixture(t, 1), [host] = f.ids;
    const input = { name: "Saturday", size: 4, target: 61, visibility: "public", spectators: true, requestId: rid() } as const;
    const table = await f.service.createTable(host, input);
    const event = await f.service.tournaments.create(host, input);
    await f.store.transact(async tx => {
      const oldTable = (await tx.get<TableDoc>("tables", table.id))!;
      const oldEvent = (await tx.get<TournamentDoc>("tournaments", event.id))!;
      delete oldTable.autoGo;
      delete oldEvent.autoGo;
      oldTable.creationFingerprint = hash(JSON.stringify({ name: input.name, target: 61, visibility: "public", spectators: true }));
      oldEvent.creationFingerprint = hash(JSON.stringify({ name: input.name, size: 4, target: 61, visibility: "public", spectators: true, entryFee: 0, rules: DEFAULT_TOURNAMENT_RULES }));
      tx.set("tables", table.id, oldTable);
      tx.set("tournaments", event.id, oldEvent);
    });
    for (const retry of [input, { ...input, autoGo: false }, { ...input, autoGo: true }]) {
      assert.equal((await f.service.createTable(host, retry)).autoGo, true);
      assert.equal((await f.service.tournaments.create(host, retry)).autoGo, true);
    }
    // The oldest events were created before either scoring rules or elimination choices existed.
    await f.store.transact(async tx => {
      const old = (await tx.get<TournamentDoc>("tournaments", event.id))!;
      delete old.rules;
      delete old.elimination;
      old.creationFingerprint = hash(JSON.stringify({ name: input.name, size: 4, target: 61, visibility: "public", spectators: true, entryFee: 0 }));
      tx.set("tournaments", event.id, old);
    });
    const edited = await f.service.tournaments.setRules(host, event.id, {
      revision: event.revision, autoGo: true, rules: { muggins: false, manualPegging: false, manualCounting: false }
    });
    const replay = await f.service.tournaments.create(host, { ...input, elimination: "single" });
    assert.equal(replay.id, event.id);
    assert.equal(replay.elimination, "single");
    assert.deepEqual(replay.rules, edited.rules);
    await assert.rejects(f.service.tournaments.create(host, { ...input, elimination: "double" }), isCode("IDEMPOTENCY_CONFLICT"));
  });

  test(`${label}: waiting table hosts can revise rules until a second seat joins`, async t => {
    const f = await fixture(t, 3), [host, guest, observer] = f.ids;
    const options = { name: "Evening table", target: 61, visibility: "public", spectators: true, requestId: rid() } as const;
    const table = await f.service.createTable(host, options);
    const edit = { requestId: rid(), revision: table.revision, autoGo: false, rules: { ...DEFAULT_TOURNAMENT_RULES, manualCounting: false } };
    await assert.rejects(f.service.setRules(observer, table.id, edit), isCode("HOST_ONLY"));
    const changed = await f.service.setRules(host, table.id, edit);
    assert.equal(changed.autoGo, true);
    assert.deepEqual(changed.rules, edit.rules);
    assert.equal((await f.service.setRules(host, table.id, edit)).revision, changed.revision);
    assert.equal((await f.service.setRules(host, table.id, { ...edit, autoGo: true })).revision, changed.revision);
    await assert.rejects(f.service.setRules(host, table.id, { ...edit, rules: null }), isCode("IDEMPOTENCY_CONFLICT"));
    // A retry from an upgraded client must match an older receipt written with autoGo:false.
    await f.store.transact(async tx => {
      const doc = (await tx.get<TableDoc>("tables", table.id))!;
      doc.processed[edit.requestId].fingerprint = hash(JSON.stringify({ type: "set-rules", autoGo: false, rules: changed.rules }));
      tx.set("tables", table.id, doc);
    });
    const { autoGo: _legacyGo, ...currentEdit } = edit;
    assert.equal((await f.service.setRules(host, table.id, currentEdit)).revision, changed.revision);
    await assert.rejects(f.service.setRules(host, table.id, { ...edit, requestId: rid(), rules: null }), isCode("REVISION_CONFLICT"));
    const joined = await f.service.join(guest, table.id, { requestId: rid(), revision: changed.revision });
    const stored = (await f.store.get<TableDoc>("tables", table.id))!;
    assert.equal(stored.game!.autoGo, true);
    assert.deepEqual(stored.game!.rules, edit.rules);
    await assert.rejects(f.service.setRules(host, table.id, { ...edit, revision: joined.revision, requestId: rid() }), isCode("RULES_LOCKED"));
    assert.equal((await f.service.setRules(host, table.id, edit)).revision, joined.revision);
    assert.equal((await f.service.createTable(host, options)).id, table.id);
    const quick = await f.service.quickMatch(observer, { requestId: rid() });
    await assert.rejects(f.service.setRules(observer, quick.id, { ...edit, requestId: rid(), revision: quick.revision }), isCode("RULES_LOCKED"));
  });

  test(`${label}: levels backfill completed records, ignore forfeits and guard cosmetic board rewards`, async t => {
    const f = await fixture(t), [actor, opponent] = f.ids;
    const tableId = await activeTable(f);
    await f.service.leave(actor, tableId, { requestId: rid() });
    assert.equal((await f.service.me(actor)).careerXp, 0);
    assert.equal((await f.service.me(opponent)).careerXp, 0);
    await assert.rejects(f.service.updateMe(actor, { careerXp: 1000, settings: { boardFinish: "honey" } }), isCode("BOARD_LEVEL_REQUIRED"));
    const subject = await f.store.transact(async tx => {
      const member = (await tx.get<MemberDoc>("members", actor))!;
      delete member.careerXp;
      // Old counters include the forfeited match, bot drills and invitations create no records.
      member.stats.played = 3;
      const record = (await tx.list<import("../../server/model").RecordDoc>("matchRecords", { filters: [{ field: "memberId", op: "==", value: actor }] }))[0];
      for (const number of [2, 3]) {
        const id = tableId + "_" + number + "_" + actor;
        tx.set("matchRecords", id, { ...record, id, gameNo: number, reason: "completed", you: 31, them: 61 });
      }
      tx.set("members", actor, member);
      return member.authSubject;
    });
    await Promise.all([f.service.provision({ subject }), f.service.provision({ subject })]);
    const result = await f.service.updateMe(actor, { settings: { boardFinish: "honey" } });
    assert.equal(result.careerXp, 50);
    assert.equal(result.member.level, 2);
    assert.equal(result.member.skill?.status, "unrated");
    assert.equal(result.settings.boardFinish, "honey");
    assert.equal(result.membership.tier, "free");
    const publicProfile = await f.service.memberProfile(opponent, actor);
    assert.equal(publicProfile.member.level, 2);
    assert.equal("careerXp" in publicProfile.member, false);
    await assert.rejects(f.service.updateMe(actor, { settings: { boardFinish: "mahogany" } }), isCode("BOARD_LEVEL_REQUIRED"));

    // The previous release already credited completions but had no best-hand field.
    await f.store.transact(async tx => {
      const member = (await tx.get<MemberDoc>("members", actor))!;
      delete member.bestHand;
      const id = tableId + "_2_" + actor;
      const record = (await tx.get<import("../../server/model").RecordDoc>("matchRecords", id))!;
      const deck = newDeck(), get = (id: string) => deck.find(card => card.id === id)!;
      record.scorecard![0].cards = { starter: get("5D"), plays: [],
        shown: [{ owner: "you", isCrib: false, cards: ["5S", "5H", "5C", "11D"].map(get) }] };
      tx.set("members", actor, member);
      tx.set("matchRecords", id, record);
    });
    await Promise.all([f.service.provision({ subject }), f.service.provision({ subject })]);
    const migrated = await f.service.me(actor);
    assert.equal(migrated.careerXp, 60);
    assert.equal(migrated.bestHand?.points, 29);
  });

  test(`${label}: counted hands award only their owner, once, without exposing manual answers or importing practice XP`, async t => {
    const f = await fixture(t, 3), [host, guest, watcher] = f.ids;
    const id = await activeTable(f);
    const deck = newDeck(), card = (id: string) => deck.find(c => c.id === id)!;
    const cards = ["5S", "5H", "5C", "11D"].map(card), starter = card("5D");
    const revision = await f.store.transact(async tx => {
      const table = (await tx.get<TableDoc>("tables", id))!, game = table.game!;
      table.rules = game.rules = DEFAULT_TOURNAMENT_RULES;
      game.phase = "show";
      game.dealer = "you";
      game.starter = starter;
      game.hands.you = cards;
      game.pegs.you = { a: 59, b: 60 };
      game.show = { index: 0, steps: [
        { owner: "opp", isCrib: false, cards: game.hands.opp.slice(0, 4), score: { total: 0, items: [] } },
        { owner: "you", isCrib: false, cards, score: scoreHand(cards, starter) },
      ] };
      table.acknowledged = ["opp"];
      tx.set("tables", id, table);
      return table.revision;
    });
    // An old client parked on the first count cannot consent to a deal the players haven't reviewed.
    const stale = { revision, requestId: rid(), action: { type: "continue" as const } };
    await assert.rejects(f.service.action(host, id, stale), isCode("INVALID_MOVE"));
    const [exposed, resumed] = await Promise.all([f.service.table(host, id), f.service.table(guest, id)]);
    assert.equal(exposed.revision, resumed.revision);
    assert.deepEqual(exposed.acknowledged, []);
    assert.deepEqual(exposed.game!.show!.review?.map(step => step.owner), ["opp"]);
    await assert.rejects(f.service.action(host, id, stale), isCode("REVISION_CONFLICT"));
    assert.equal(exposed.game!.pendingCount?.stage, "declare");
    assert.equal(exposed.matchCareer, undefined);
    assert.deepEqual((await f.service.me(host)).bestHand, null);
    assert.equal((await f.service.updateMe(host, { bestHand: { points: 29 }, practiceXp: 10000, careerXp: 10000 })).careerXp, 0);
    const declare = { revision: exposed.revision, requestId: rid(), action: { type: "declare-count", points: 29 } } as const;
    await Promise.all([f.service.action(host, id, declare), f.service.action(host, id, declare)]);
    const owner = await f.service.me(host);
    const [winningView, losingView, spectator] = await Promise.all([host, guest, watcher].map(actor => f.service.table(actor, id)));
    assert.deepEqual(winningView.matchCareer, { bestHand: { points: 29, cards, starter }, goodHands: 0, greatHands: 1,
      handXp: 10, completionXp: 25, totalXp: 35 });
    assert.deepEqual(losingView.matchCareer, { bestHand: null, goodHands: 0, greatHands: 0, handXp: 0, completionXp: 25, totalXp: 25 });
    assert.equal(spectator.matchCareer, undefined);
    assert.equal(owner.careerXp, 35); // 10 for the 29 hand plus 25 for finishing, even though the last peg moved one hole.
    assert.deepEqual(owner.bestHand, { points: 29, cards, starter });
    assert.equal((await f.service.me(guest)).careerXp, 25);
    assert.equal((await f.service.me(watcher)).careerXp, 0);
    assert.equal(JSON.stringify(await f.service.memberProfile(guest, host)).includes('"bestHand"'), false);
  });

  test(`${label}: concurrent reconnects resolve an old forced Go, transfer its clock and settle a winning Go once`, async t => {
    const f = await fixture(t, 3), [host, guest, watcher] = f.ids;
    const deck = newDeck();
    const card = (id: string) => deck.find(c => c.id === id)!;
    for (const winning of [false, true]) {
      const id = await activeTable(f);
      const priorRevision = await f.store.transact(async tx => {
        const table = (await tx.get<TableDoc>("tables", id))!;
        const game = table.game!;
        table.autoGo = false;
        delete game.autoGo;
        table.turnClock = { seconds: 30, bell: true };
        table.turnDeadlines = { you: 1 };
        game.phase = "pegging";
        game.peg.sequence = [{ by: "opp", card: card("10D") }, { by: "you", card: card("10S") }, { by: "opp", card: card("10H") }];
        game.peg.count = 30;
        game.peg.lastBy = "opp";
        game.peg.turn = "you";
        game.peg.remaining = { you: [card("9D")], opp: [card(winning ? "8C" : "1C")] };
        if (winning) game.pegs.opp = { a: 60, b: 59 };
        tx.set("tables", id, table);
        return table.revision;
      });
      const [near, far, publicView] = await Promise.all([host, guest, watcher].map(actor => f.service.table(actor, id)));
      for (const view of [near, far, publicView]) {
        assert.equal(view.revision, priorRevision + 1);
        assert.equal(view.autoGo, true);
        assert(!view.availableActions.includes("go"));
        assert.equal(view.game!.events.filter(e => e.kind === "say-go" && e.player === "you").length, 1);
      }
      assert.deepEqual(publicView.game!.ownHand, []);
      if (winning) {
        assert.equal(far.game!.winner, "opp");
        assert.equal(far.status, "finished");
        assert.equal(far.scores.opp, 61);
        assert.deepEqual(far.turnDeadlines, {});
        assert.equal((await f.service.me(guest)).stats.won, 1);
        assert.deepEqual(await Promise.all([host, guest, watcher].map(async member => (await f.service.me(member)).careerXp)), [25, 25, 0]);
        assert.equal((await f.service.history(guest)).history.length, 1);
      } else {
        assert.equal(far.game!.turn, "opp");
        assert.deepEqual(far.legalCardIds, ["1C"]);
        assert.ok(far.turnDeadlines);
        assert.equal(far.turnDeadlines.you, undefined);
        assert.ok(far.turnDeadlines.opp! > 1);
      }
      f.advance();
      const resumed = await f.service.table(host, id);
      assert.equal(resumed.revision, near.revision);
      assert.deepEqual(resumed.turnDeadlines, near.turnDeadlines);
    }
  });

  test(`${label}: automatic tournament counting completes a hand without Go or score declarations`, async t => {
    const f = await fixture(t, 3), [host, guest, watcher] = f.ids;
    const table = await f.service.createTable(host, { name: "Saturday pairs", target: 121, visibility: "public", spectators: true,
      rules: { ...DEFAULT_TOURNAMENT_RULES, manualCounting: false } });
    await f.service.join(guest, table.id, { requestId: rid() });
    const act = async (actor: string, action: TableAction) => {
      f.advance();
      const view = await f.service.table(actor, table.id);
      return f.service.action(actor, table.id, { requestId: rid(), revision: view.revision, action });
    };
    for (const actor of [host, guest]) {
      const view = await f.service.table(actor, table.id);
      await act(actor, { type: "discard", cardIds: view.game!.ownHand.slice(0, 2).map(card => card.id) });
    }
    let view = await f.service.table(host, table.id);
    for (let i = 0; i < 8; i++) {
      assert.equal(view.game!.phase, "pegging");
      assert.equal(view.game!.pendingCount, null);
      const actor = view.game!.turn === "you" ? host : guest;
      const hand = await f.service.table(actor, table.id);
      assert.ok(hand.legalCardIds.length);
      assert.deepEqual((await f.service.table(watcher, table.id)).game!.ownHand, []);
      view = await act(actor, { type: "play", cardId: hand.legalCardIds[0] });
    }
    assert.equal(view.game!.phase, "show");
    assert.equal(view.game!.pendingCount, null);
    const review = view.game!.show!.review!;
    assert.equal(review.length, 3);
    assert.deepEqual(review.map(step => step.isCrib), [false, false, true]);
    for (const step of review)
      assert.deepEqual(step.score, scoreHand(step.cards, view.game!.starter!, step.isCrib));
    const [hostProgress, guestProgress] = await Promise.all([host, guest].map(actor => f.service.me(actor)));
    for (const step of review.slice(0, 2)) {
      const progress = step.owner === "you" ? hostProgress : guestProgress;
      assert.equal(progress.bestHand?.points, step.score.total);
      assert.deepEqual(progress.bestHand?.cards, step.cards);
    }
    assert.deepEqual((await f.service.table(watcher, table.id)).game!.show!.review, review);
    const ready = await act(host, { type: "continue" });
    assert.deepEqual(ready.game!.show!.review, review);
    view = await act(guest, { type: "continue" });
    assert.equal(view.game!.phase, "discard");
    assert.deepEqual((await f.service.me(host)).bestHand, hostProgress.bestHand);
    assert.deepEqual((await f.service.me(guest)).bestHand, guestProgress.bestHand);
  });

  test(`${label}: custom tournament counts are private, seat-bound, and recoverable across reconnects`, async (t) => {
    const f = await fixture(t, 3), [host, guest, watcher] = f.ids;
    const input: CreateTableInput = {
      name: "Counting room", target: 61, visibility: "public", spectators: true,
      rules: DEFAULT_TOURNAMENT_RULES, requestId: rid(),
    };
    for (const rules of [null, {}, { muggins: "yes", manualPegging: false }, { ...input.rules, manualCounting: "false" }, { ...input.rules, extra: true }])
      await assert.rejects(f.service.createTable(host, { ...input, rules } as any), isCode("INVALID_INPUT"));
    const table = await f.service.createTable(host, input);
    assert.deepEqual(table.rules, input.rules);
    assert.equal(table.tournamentId, null);
    assert.equal((await f.service.createTable(host, input)).id, table.id);
    await assert.rejects(f.service.createTable(host, { ...input, rules: undefined }), isCode("IDEMPOTENCY_CONFLICT"));
    await f.service.join(guest, table.id, { requestId: rid(), revision: table.revision });
    await assert.rejects(
      f.service.coaching.advise(host, table.id, { requestId: rid(), revision: table.revision + 1 }),
      isCode("COACH_TOURNAMENT_DISABLED"),
    );
    // Give both seats a pair so the first show always has a real missed-point opportunity.
    await f.store.transact(async (tx) => {
      const doc = (await tx.get<TableDoc>("tables", table.id))!;
      const deck = newDeck(), you = ["5S", "5H", "10H", "13D", "1S", "2S"],
        opp = ["7C", "7H", "8C", "8D", "3S", "4S"];
      doc.game!.hands = { you: deck.filter(c => you.includes(c.id)), opp: deck.filter(c => opp.includes(c.id)) };
      doc.game!.deck = deck.filter(c => !you.includes(c.id) && !opp.includes(c.id));
      tx.set("tables", table.id, doc);
    });
    const act = async (actor: string, action: TableAction) => {
      f.advance();
      const { revision } = await f.service.table(actor, table.id);
      return f.service.action(actor, table.id, { requestId: rid(), revision, action });
    };
    await act(host, { type: "discard", cardIds: ["1S", "2S"] });
    let latest = await act(guest, { type: "discard", cardIds: ["3S", "4S"] });
    let manualPlays = 0;
    for (let i = 0; latest.game!.phase === "pegging" && i < 60; i++) {
      const game = latest.game!, actor = game.turn === "you" ? host : guest;
      const view = await f.service.table(actor, table.id);
      if (game.pendingCount) {
        assert.deepEqual(Object.keys(game.pendingCount).sort(), ["declared", "owner", "source", "stage"]);
        const declaration = game.pendingCount.stage === "declare";
        if (declaration && game.pendingCount.source === "play") manualPlays++;
        latest = await act(actor, { type: declaration ? "declare-count" : "claim-muggins", points: 0 });
      } else {
        assert(!view.availableActions.includes("go"));
        assert(view.legalCardIds.length);
        latest = await act(actor, { type: "play", cardId: view.legalCardIds[0] });
      }
    }
    assert.equal(manualPlays, 8);
    assert.equal(latest.game!.phase, "show");
    const first = latest.game!.show!.step;
    const priorReceipt = latest.game!.lastCount;
    assert(priorReceipt, "completed pegging has a public count receipt");
    const owner = first.owner === "you" ? host : guest, opponent = owner === host ? guest : host;
    const total = scoreHand(first.cards, latest.game!.starter!).total;
    assert(total >= 2);
    assert.equal(first.score, null);
    assert.deepEqual(latest.game!.show!.review, []);
    assert.equal((await f.service.table(watcher, table.id)).game!.show!.step.score, null);
    await assert.rejects(act(opponent, { type: "continue" }), isCode("INVALID_MOVE"));
    await assert.rejects(act(opponent, { type: "declare-count", points: 0 }), isCode("INVALID_MOVE"));
    await assert.rejects(act(owner, { type: "declare-count", points: 30 }), isCode("INVALID_MOVE"));
    const declared = await act(owner, { type: "declare-count", points: total - 2 });
    const review = await new GameService(f.store).table(opponent, table.id);
    assert.deepEqual(review.game!.lastCount, priorReceipt, "the current hand has no receipt during review");
    assert.equal(review.game!.show!.step.score, null);
    assert.deepEqual(review.game!.pendingCount, { owner: first.owner, stage: "muggins", source: "hand", declared: total - 2 });
    assert(review.availableActions.includes("claim-muggins"));
    await assert.rejects(act(watcher, { type: "claim-muggins", points: 2 }), isCode("NOT_SEATED"));
    await assert.rejects(act(owner, { type: "claim-muggins", points: 2 }), isCode("INVALID_MOVE"));
    const claim = { requestId: rid(), revision: declared.revision, action: { type: "claim-muggins" as const, points: 2 } };
    const claimed = await f.service.action(opponent, table.id, claim);
    assert.equal(claimed.scores[claimed.seat!], declared.scores[claimed.seat!] + 2);
    assert.equal(claimed.game!.pendingCount?.stage, "declare");
    assert.deepEqual(claimed.game!.lastCount, {
      owner: first.owner, source: "hand", declared: total - 2, credited: total - 2, claim: 2, claimCredit: 2,
    });
    assert.deepEqual((await new GameService(f.store).table(watcher, table.id)).game!.lastCount, claimed.game!.lastCount);
    assert.equal(claimed.game!.show!.step.score, null);
    const published = claimed.game!.show!.review!;
    assert.equal(published.length, 1);
    assert.equal(published[0].score.total, total);
    assert.deepEqual(published[0].receipt, claimed.game!.lastCount);
    assert.equal((await f.service.action(opponent, table.id, claim)).revision, claimed.revision);
    await assert.rejects(act(opponent, claim.action), isCode("INVALID_MOVE"));
    await assert.rejects(act(host, { type: "continue" }), isCode("INVALID_MOVE"));
    const second = await f.service.table(guest, table.id);
    assert.deepEqual(second.game!.lastCount, claimed.game!.lastCount);
    assert.equal(second.game!.show!.index, 1);
    assert.equal(second.game!.pendingCount!.owner, second.game!.dealer);
    assert.equal(second.game!.show!.step.score, null);
    // The other seat counts the dealer's hand. A legal overcount consumes its attempt.
    const dealerTotal = scoreHand(second.game!.show!.step.cards, second.game!.starter!).total;
    assert(dealerTotal < 29);
    const overcount = await act(opponent, { type: "declare-count", points: dealerTotal + 1 });
    assert.deepEqual(overcount.scores, second.scores);
    assert.deepEqual(overcount.game!.lastCount, claimed.game!.lastCount);
    await assert.rejects(act(opponent, { type: "declare-count", points: dealerTotal }), isCode("INVALID_MOVE"));
    const recovered = await act(owner, { type: "claim-muggins", points: dealerTotal });
    assert.deepEqual(recovered.game!.lastCount, {
      owner: second.game!.dealer, source: "hand", declared: dealerTotal + 1, credited: 0, claim: dealerTotal, claimCredit: dealerTotal,
    });
    assert.equal(recovered.scores[recovered.seat!], second.scores[recovered.seat!] + dealerTotal);
    const crib = await f.service.table(guest, table.id);
    assert.equal(crib.game!.show!.review?.length, 2);
    assert.deepEqual(crib.game!.show!.review![1].receipt, recovered.game!.lastCount);
    assert.equal(crib.game!.pendingCount!.source, "crib");
    assert.equal(crib.game!.show!.step.cards.length, 4);
    assert.equal(crib.game!.show!.step.score, null);
    const forfeited = await f.service.leave(host, table.id, { requestId: rid(), revision: crib.revision });
    assert.equal(forfeited.game!.pendingCount, null);
    assert.equal(forfeited.game!.show, null);
    const wantRematch = await f.service.rematch(host, table.id, { requestId: rid(), revision: forfeited.revision });
    const rematch = await f.service.rematch(guest, table.id, { requestId: rid(), revision: wantRematch.revision });
    assert.equal(rematch.gameNo, 2);
    assert.equal(rematch.game!.lastCount, null);
    assert.deepEqual((await f.store.get<TableDoc>("tables", rematch.id))!.game!.rules, input.rules);
  });

  test(`${label}: tournament creation retries retain identity and final state without charging twice`, async (t) => {
    const f = await fixture(t, 2),
      [host, other] = f.ids;
    const input: CreateTournamentInput = {
      requestId: rid(),
      name: "  One club cup  ",
      target: 61,
      visibility: "private",
      spectators: true,
      size: 4,
    };
    const created = await Promise.all([
      f.service.tournaments.create(host, input),
      f.service.tournaments.create(host, { ...input, name: "One club cup", entryFee: 0 }),
    ]);
    assert.equal(created[0].id, created[1].id);
    assert.deepEqual(created[0].rules, DEFAULT_TOURNAMENT_RULES);
    assert.equal(created[0].autoGo, true);
    assert.equal((await f.service.tournaments.create(host, { ...input, autoGo: false })).id, created[0].id);
    await assert.rejects(f.service.tournaments.create(host, { ...input, autoGo: null } as any), isCode("INVALID_INPUT"));
    await assert.rejects(
      f.service.tournaments.create(host, { ...input, rules: { muggins: false, manualPegging: true } }),
      isCode("IDEMPOTENCY_CONFLICT"),
    );
    assert.equal((await f.store.list("tournaments")).length, 1);
    assert(!Object.hasOwn(created[0], "creationFingerprint"));
    await assert.rejects(
      f.service.tournaments.create(host, { ...input, size: 8 }),
      isCode("IDEMPOTENCY_CONFLICT"),
    );
    const rate = (await f.store.list<{ id: string; count: number }>("rateLimits")).find((value) =>
      value.id.startsWith(`${host}_tournament_`),
    );
    assert.equal(rate!.count, 1);
    await f.service.tournaments.cancel(host, created[0].id);
    const replay = await f.service.tournaments.create(host, input);
    assert.equal(replay.id, created[0].id);
    assert.equal(replay.status, "cancelled", "a retry must not recreate a cancelled registration");
    assert.notEqual((await f.service.tournaments.create(other, input)).id, created[0].id);
    const { requestId: _key, ...legacy } = input;
    assert.notEqual(
      (await f.service.tournaments.create(host, legacy)).id,
      (await f.service.tournaments.create(host, legacy)).id,
    );
  });

  test(`${label}: scheduled tournaments honor membership, time, host edits and retried requests`, async (t) => {
    const f = await fixture(t),
      [host, ...guests] = f.ids;
    const initial = "2026-11-20T18:15:00.000Z",
      later = "2026-11-20T18:30:00.000Z";
    const input = {
      name: "Evening club cup",
      size: 4,
      target: 61,
      spectators: true,
      visibility: "public",
      requestId: rid(),
      scheduledStartAt: initial,
    } as const;
    await assert.rejects(
      f.service.tournaments.create(host, input),
      isCode("ORGANIZER_MEMBERSHIP_REQUIRED"),
    );
    await testTier(f, host, "club");
    for (const time of ["invalid", "2026-02-31T20:00:00.000Z", "2026-11-20T17:00:00.000Z",
      "2026-11-20T18:13:00.000Z", "2026-11-20T18:15:01.000Z", "2026-11-20T18:15:00.025Z"])
      await assert.rejects(
        f.service.tournaments.create(host, { ...input, scheduledStartAt: time }),
        isCode("INVALID_START_TIME"),
      );
    const event = await f.service.tournaments.create(host, input);
    assert.equal(event.scheduledStartAt, initial);
    await assert.rejects(
      f.service.tournaments.setRegistration(host, event.id, false),
      isCode("HOST_SEAT_REQUIRED"),
    );
    await assert.rejects(
      f.service.tournaments.create(host, { ...input, scheduledStartAt: later }),
      isCode("IDEMPOTENCY_CONFLICT"),
    );
    const change = { scheduledStartAt: later, scheduleRevision: 0 };
    await assert.rejects(
      f.service.tournaments.setSchedule(host, event.id, { ...change, scheduledStartAt: "2026-11-20T18:31:00.000Z" }),
      isCode("INVALID_START_TIME"),
    );
    await assert.rejects(
      f.service.tournaments.setSchedule(guests[0], event.id, change),
      isCode("FORBIDDEN"),
    );
    for (const guest of guests) await f.service.tournaments.setRegistration(guest, event.id, true);
    const changed = await f.service.tournaments.setSchedule(host, event.id, change);
    assert.equal(changed.scheduleRevision, 1);
    assert.equal(changed.canStart, false);
    assert.equal(
      (await f.service.tournaments.setSchedule(host, event.id, change)).revision,
      changed.revision,
    );
    await assert.rejects(
      f.service.tournaments.setSchedule(host, event.id, { ...change, scheduledStartAt: null }),
      isCode("SCHEDULE_CONFLICT"),
    );
    await assert.rejects(f.service.tournaments.start(host, event.id), isCode("TOO_EARLY"));
    f.advance(30 * 60_000);
    const due = await f.service.tournaments.get(host, event.id);
    assert.equal(due.status, "registering");
    assert.equal(due.canStart, true);
    await testTier(f, host, "free");
    assert.equal((await f.service.tournaments.create(host, input)).scheduledStartAt, later);
    assert.equal((await f.service.tournaments.start(host, event.id)).status, "running");
    await assert.rejects(
      f.service.tournaments.setSchedule(host, event.id, {
        scheduledStartAt: null,
        scheduleRevision: 1,
      }),
      isCode("REGISTRATION_CLOSED"),
    );
  });

  test(`${label}: on-demand tournaments and existing schedules survive a host plan change`, async (t) => {
    const f = await fixture(t, 1),
      [host] = f.ids;
    const event = await f.service.tournaments.create(host, {
      name: "Club gathering",
      size: 4,
      target: 121,
      spectators: true,
      visibility: "public",
    });
    const time = "2026-11-20T20:00:00.000Z";
    assert.equal(event.scheduledStartAt, null);
    for (const [i, tier] of (["club", "plus", "pro"] as const).entries()) {
      await testTier(f, host, tier);
      const change = await f.service.tournaments.setSchedule(host, event.id, {
        scheduledStartAt: time,
        scheduleRevision: i * 2,
      });
      await testTier(f, host, "free");
      await assert.rejects(
        f.service.tournaments.setSchedule(host, event.id, {
          scheduledStartAt: "2026-11-20T21:00:00.000Z",
          scheduleRevision: change.scheduleRevision!,
        }),
        isCode("ORGANIZER_MEMBERSHIP_REQUIRED"),
      );
      assert.equal(
        (
          await f.service.tournaments.setSchedule(host, event.id, {
            scheduledStartAt: null,
            scheduleRevision: change.scheduleRevision!,
          })
        ).scheduledStartAt,
        null,
      );
    }
    await f.service.tournaments.cancel(host, event.id);
    await assert.rejects(
      f.service.tournaments.setSchedule(host, event.id, {
        scheduledStartAt: time,
        scheduleRevision: 6,
      }),
      isCode("REGISTRATION_CLOSED"),
    );
  });

  test(`${label}: a legacy off-grid start is preserved until the host reschedules`, async t => {
    const f = await fixture(t, 1);
    const [host] = f.ids;
    const event = await f.service.tournaments.create(host, {
      name: "Legacy evening", size: 4, target: 121, spectators: true, visibility: "public",
    });
    const legacy = "2026-11-20T19:02:00.000Z";
    await f.store.transact(async tx => {
      const record = (await tx.get<TournamentDoc>("tournaments", event.id))!;
      tx.set("tournaments", event.id, { ...record, scheduledStartAt: legacy });
    });
    assert.equal((await f.service.tournaments.get(host, event.id)).scheduledStartAt, legacy);
    const same = await f.service.tournaments.setSchedule(host, event.id, { scheduledStartAt: legacy, scheduleRevision: 0 });
    assert.equal(same.scheduleRevision, 0);
    await testTier(f, host, "club");
    const updated = await f.service.tournaments.setSchedule(host, event.id,
      { scheduledStartAt: "2026-11-20T19:05:00.000Z", scheduleRevision: 0 });
    assert.equal(updated.scheduleRevision, 1);
  });

  test(`${label}: discovery finds older visible tables and tournaments beyond full hidden pages`, async (t) => {
    const f = await fixture(t, 2);
    const [viewer, host] = f.ids;
    const options = {
      name: "Discovery",
      visibility: "public",
      target: 61,
      spectators: true,
    } as const;
    const table = await f.service.createTable(viewer, options);
    const event = await f.service.tournaments.create(host, { ...options, size: 4 });
    const tableDoc = (await f.store.get<TableDoc>("tables", table.id))!;
    const tournamentDoc = (await f.store.get<TournamentDoc>("tournaments", event.id))!;
    // Equal timestamps exercise the document-id tiebreaker across two full pages.
    const updatedAt = "2026-11-21T18:00:00.000Z";
    await f.store.transact(async (tx) => {
      for (let i = 0; i < 201; i++) {
        const id = `newer-${i}`;
        tx.set("tables", id, { ...tableDoc, id, updatedAt, tournamentId: event.id });
        tx.set("tournaments", id, { ...tournamentDoc, id, updatedAt, visibility: "private" });
      }
    });
    for (const view of ["public", "mine"])
      assert.deepEqual(
        (await f.service.tables(viewer, view)).map((t) => t.id),
        [table.id],
      );
    assert.deepEqual(
      (await f.service.tournaments.list(viewer)).map((t) => t.id),
      [event.id],
    );
  });

  test(`${label}: private tables, invitations and hidden hands are protected`, async (t) => {
    const f = await fixture(t),
      [a, b, stranger] = f.ids,
      id = await activeTable(f, 61, "private");
    await assert.rejects(f.service.table(stranger, id), isCode("NOT_FOUND"));
    await assert.rejects(f.service.messages(stranger, id), isCode("NOT_FOUND"));
    const pa = await f.service.table(a, id),
      pb = await f.service.table(b, id);
    assert.equal(pa.seat, "you");
    assert.equal(pb.seat, "opp");
    assert.equal(pa.game!.ownHand.length, 6);
    for (const card of pb.game!.ownHand)
      assert(!JSON.stringify(pa).includes(`"id":"${card.id}"`), "opponent card not projected");
    for (const field of ["deck", "hands", "crib", "remaining", "steps"])
      assert(!Object.hasOwn(pa.game!, field), `${field} is private`);
    const publicTable = await f.service.createTable(a, {
      name: "Watch table",
      target: 61,
      visibility: "public",
      spectators: true,
    });
    await f.service.join(b, publicTable.id, { requestId: rid() });
    const watcher = await f.service.table(stranger, publicTable.id);
    assert.equal(watcher.seat, null);
    assert.deepEqual(watcher.game!.ownHand, []);
    assert(!watcher.availableActions.includes("play"));
    await assert.rejects(
      f.service.action(stranger, publicTable.id, {
        requestId: rid(),
        revision: watcher.revision,
        action: { type: "discard", cardIds: ["1S", "2S"] },
      }),
      isCode("NOT_SEATED"),
    );
  });

  test(`${label}: concurrent joins cannot take the same seat; stale and repeated actions are safe`, async (t) => {
    const f = await fixture(t),
      [a, b, c] = f.ids,
      table = await f.service.createTable(a, {
        name: "Last seat",
        target: 61,
        visibility: "public",
        spectators: true,
      });
    const joins = await Promise.allSettled(
      [b, c].map((member) =>
        f.service.join(member, table.id, { requestId: rid(), revision: table.revision }),
      ),
    );
    assert.equal(joins.filter((r) => r.status === "fulfilled").length, 1);
    const joined = await f.service.table(a, table.id),
      cards = joined.game!.ownHand.slice(0, 2).map((card) => card.id);
    const request = {
      requestId: rid(),
      revision: joined.revision,
      action: { type: "discard" as const, cardIds: cards },
    };
    const first = await f.service.action(a, table.id, request),
      second = await f.service.action(a, table.id, request);
    assert.equal(second.revision, first.revision);
    assert.equal(second.game!.ownHand.length, 4);
    await assert.rejects(
      f.service.action(a, table.id, { ...request, action: { type: "go" } }),
      isCode("IDEMPOTENCY_CONFLICT"),
    );
    await assert.rejects(
      f.service.action(a, table.id, { ...request, requestId: rid() }),
      isCode("REVISION_CONFLICT"),
    );
    await assert.rejects(
      f.service.action(a, table.id, {
        requestId: rid(),
        revision: second.revision,
        action: { type: "go" },
      }),
      isCode("INVALID_MOVE"),
    );
  });

  test(`${label}: two independent players complete a 61-point game, reconnect, count once and rematch`, async (t) => {
    const f = await fixture(t),
      [a, b] = f.ids,
      id = await activeTable(f);
    let latest: TableSnapshot = await f.service.table(a, id),
      steps = 0;
    while (latest.status === "playing" && steps++ < 1200) {
      for (const actor of [a, b]) {
        f.advance();
        const view = await f.service.table(actor, id),
          g = view.game!;
        let action: any;
        if (view.availableActions.includes("discard"))
          action = {
            type: "discard",
            cardIds: chooseDiscard(g.ownHand, g.dealer === view.seat).map((c) => c.id),
          };
        else if (view.availableActions.includes("play"))
          action = {
            type: "play",
            cardId: choosePlay(
              g.ownHand,
              g.sequence.map((p) => p.card),
              g.count,
            )!.id,
          };
        else if (view.availableActions.includes("continue")) action = { type: "continue" };
        assert(!view.availableActions.includes("go"));
        if (action)
          await f.service.action(actor, id, { requestId: rid(), revision: view.revision, action });
      }
      latest = await f.service.table(a, id);
      if (steps === 3) {
        const reconnect = new GameService(f.store);
        const resumed = await reconnect.table(a, id);
        assert.deepEqual(resumed.game!.ownHand, latest.game!.ownHand);
        assert.deepEqual(resumed.scores, latest.scores);
      }
    }
    assert(steps < 1200);
    assert.equal(latest.status, "finished");
    assert.equal(Math.max(latest.scores.you, latest.scores.opp), 61);
    assert.equal((await f.service.me(a)).stats.played, 1);
    assert.equal((await f.service.me(b)).stats.played, 1);
    const records = await Promise.all(
      [a, b].map(async (actor) => {
        const { history } = await f.service.history(actor);
        assert.equal(history.length, 1);
        const record = history[0];
        assert.ok(record.scorecard?.length);
        for (const [column, score] of [
          ["you", record.you],
          ["opp", record.them],
        ] as const) {
          const total: number = record.scorecard.reduce(
            (sum, hand) =>
              sum + Object.values(hand[column]).reduce((points, entry) => points + entry, 0),
            0,
          );
          assert.equal(total, score);
        }
        assert.equal(record.previewCards?.length, 3);
        assert.ok(record.scorecard.every(hand => !hand.cards));
        const detail = await f.service.matchDetail(actor, record.id);
        assert.deepEqual(detail.scorecard?.[0].cards?.dealt?.slice(0, 3), record.previewCards);
        assert.equal(detail.scorecard?.[0].cards?.plays.filter(play => play.card).length, 8);
        assert.equal(detail.scorecard?.[0].cards?.shown.length, 3);
        return detail;
      }),
    );
    assert.deepEqual(
      records[0].scorecard!.map((hand) => hand.you),
      records[1].scorecard!.map((hand) => hand.opp),
    );
    const first = records[0].scorecard![0].cards!, second = records[1].scorecard![0].cards!;
    assert.deepEqual(first.plays.map(play => play.card), second.plays.map(play => play.card));
    assert.ok(first.plays.every((play, index) => play.by !== second.plays[index].by));
    assert.ok(first.dealt!.every(card => !second.dealt!.some(other => other.id === card.id)));
    assert.equal(
      JSON.stringify(await f.service.memberProfile(a, b)).includes('"scorecard"'),
      false,
    );
    assert.ok((await f.service.memberProfile(a, b)).recentMatches.every(match => !match.previewCards));
    const req = { requestId: rid(), revision: latest.revision };
    const waiting = await f.service.rematch(a, id, req);
    assert.equal(waiting.status, "finished");
    await f.service.rematch(a, id, req);
    const acceptRematch = { requestId: rid(), revision: waiting.revision };
    const next = await f.service.rematch(b, id, acceptRematch);
    assert.equal(next.status, "playing");
    assert.equal(next.gameNo, 2);
    assert.deepEqual(await f.service.rematch(b, id, acceptRematch), next);
    assert.equal((await f.service.me(a)).stats.played, 1);
  });

  test(`${label}: the whole show opens immediately and a single ready from each player deals exactly once`, async (t) => {
    const f = await fixture(t),
      [a, b] = f.ids,
      id = await activeTable(f, 121);
    // Reach show through legal network-visible moves; no secret game mutation is needed.
    for (let i = 0; i < 100; i++) {
      let found = false;
      for (const actor of [a, b]) {
        f.advance();
        const v = await f.service.table(actor, id),
          g = v.game!;
        if (g.phase === "show") {
          found = true;
          break;
        }
        let action: any;
        if (v.availableActions.includes("discard"))
          action = { type: "discard", cardIds: g.ownHand.slice(0, 2).map((c) => c.id) };
        if (v.availableActions.includes("play"))
          action = { type: "play", cardId: v.legalCardIds[0] };
        assert(!v.availableActions.includes("go"));
        if (action)
          await f.service.action(actor, id, { requestId: rid(), revision: v.revision, action });
      }
      if (found) break;
    }
    const before = await f.service.table(a, id);
    assert.equal(before.game!.phase, "show");
    assert.equal(before.game!.show!.index, 2);
    assert(!Object.hasOwn(before.game!.show!, "steps"));
    const review = before.game!.show!.review!;
    assert.deepEqual(review.map(step => step.owner), [before.game!.dealer === "you" ? "opp" : "you", before.game!.dealer, before.game!.dealer]);
    assert.deepEqual((await f.service.table(b, id)).game!.show!.review, review);
    await assert.rejects(f.service.action(f.ids[2], id, {
      requestId: rid(), revision: before.revision, action: { type: "continue" },
    }), isCode("NOT_SEATED"));
    const one = await f.service.action(a, id, {
      requestId: rid(),
      revision: before.revision,
      action: { type: "continue" },
    });
    assert.equal(one.game!.hand, before.game!.hand);
    assert.deepEqual(one.acknowledged, [before.seat]);
    assert.deepEqual(one.game!.show!.review, review);
    assert.deepEqual((await new GameService(f.store).table(b, id)).game!.show!.review, review);
    await assert.rejects(
      f.service.action(a, id, {
        requestId: rid(),
        revision: one.revision,
        action: { type: "continue" },
      }),
      isCode("INVALID_MOVE"),
    );
    // Both phones can tap on the same revision, even if the second request arrives late.
    const deal = { action: { type: "continue" as const }, revision: before.revision, requestId: rid() };
    const next = await f.service.action(b, id, deal);
    assert.equal(next.game!.hand, before.game!.hand + 1);
    const committed = (await f.store.get<TableDoc>("tables", id))!.game!;
    assert.equal(new Set([...committed.deck, ...committed.hands.you, ...committed.hands.opp].map(card => card.id)).size, 52);
    assert.deepEqual(await f.service.action(b, id, deal), next);
    assert.deepEqual((await f.store.get<TableDoc>("tables", id))!.game, committed);
  });

  test(`${label}: real friend requests, blocked chat, invitations and report isolation`, async (t) => {
    const f = await fixture(t),
      [a, b, c] = f.ids,
      request = await f.service.requestFriend(a, b);
    await assert.rejects(f.service.respondFriend(c, request.id, true), isCode("FORBIDDEN"));
    await f.service.respondFriend(b, request.id, true);
    assert.equal((await f.service.social(a)).friends[0].id, b);
    const privateTable = await f.service.createTable(a, {
        name: "Invite only",
        target: 61,
        visibility: "private",
        spectators: false,
      }),
      invite = await f.service.invite(a, privateTable.id, b);
    assert.equal((await f.service.social(b)).invites[0].id, invite.id);
    const joined = await f.service.respondInvite(b, invite.id, true);
    assert.equal((await f.service.respondInvite(b, invite.id, true))?.revision, joined?.revision);
    f.advance(2 * 86400000);
    assert.equal((await f.service.respondInvite(b, invite.id, true))?.revision, joined?.revision);
    assert.equal(joined!.seat, "opp");
    const message = { requestId: rid(), text: "Hello from another account" };
    await f.service.sendMessage(a, privateTable.id, message);
    await f.service.sendMessage(a, privateTable.id, message);
    assert.equal((await f.service.messages(b, privateTable.id)).length, 1);
    await assert.rejects(
      f.service.sendMessage(c, privateTable.id, { requestId: rid(), text: "intrusion" }),
      isCode("NOT_FOUND"),
    );
    const report = await f.service.report(b, {
      memberId: a,
      tableId: privateTable.id,
      reason: "Test report context",
    });
    assert(report.id);
    await f.service.block(b, a, true);
    assert.equal((await f.service.social(a)).friends.length, 0);
    assert.equal((await f.service.me(b)).blockedMembers![0].id, a);
    await assert.rejects(
      f.service.sendMessage(a, privateTable.id, { requestId: rid(), text: "blocked" }),
      isCode("UNAVAILABLE"),
    );
    await f.service.leave(b, privateTable.id, { requestId: rid() });
    assert.equal((await f.service.table(a, privateTable.id)).endReason, "forfeit");
    assert.equal((await f.service.me(a)).stats.played, 1);
  });

  test(`${label}: unavailable table invitations disappear and recipients can still decline safely`, async (t) => {
    const f = await fixture(t, 3),
      [host, guest, other] = f.ids;
    const closed = await f.service.createTable(host, {
      name: "Cancelled evening",
      target: 61,
      visibility: "private",
      spectators: false,
    });
    const closedInvite = await f.service.invite(host, closed.id, guest);
    await f.service.leave(host, closed.id, { requestId: rid() });
    assert.equal((await f.service.social(guest)).invites.length, 0);
    await assert.rejects(
      f.service.respondInvite(guest, closedInvite.id, true),
      isCode("INVITE_EXPIRED"),
    );
    await assert.rejects(
      f.service.respondInvite(other, closedInvite.id, false),
      isCode("FORBIDDEN"),
    );
    assert.equal(await f.service.respondInvite(guest, closedInvite.id, false), null);
    assert.equal(await f.service.respondInvite(guest, closedInvite.id, false), null);
    assert.equal((await f.store.get<InviteDoc>("invites", closedInvite.id))!.status, "expired");
    assert.equal((await f.service.table(host, closed.id)).status, "closed");

    const full = await f.service.createTable(host, {
      name: "Last seat taken",
      target: 61,
      visibility: "public",
      spectators: false,
    });
    const fullInvite = await f.service.invite(host, full.id, guest);
    await f.service.join(other, full.id, { requestId: rid() });
    assert.equal((await f.service.social(guest)).invites.length, 0);
    await assert.rejects(f.service.respondInvite(guest, fullInvite.id, true), isCode("NOT_FOUND"));
    assert.equal(await f.service.respondInvite(guest, fullInvite.id, false), null);
    const stillPlaying = await f.service.table(other, full.id);
    assert.equal(stillPlaying.status, "playing");
    assert.equal(stillPlaying.players.opp!.id, other);
    assert.equal(stillPlaying.gameNo, 1);

    const available = await f.service.createTable(host, {
      name: "A seat remains",
      target: 61,
      visibility: "private",
      spectators: false,
    });
    const availableInvite = await f.service.invite(host, available.id, guest);
    assert.equal((await f.service.social(guest)).invites[0].id, availableInvite.id);
    await assert.rejects(f.service.respondInvite(guest, closedInvite.id, true), isCode("INVITE_REPLACED"));
    assert.equal(await f.service.respondInvite(guest, closedInvite.id, false), null);
    assert.equal((await f.service.respondInvite(guest, availableInvite.id, true))!.seat, "opp");
  });

  test(`${label}: a new table invitation replaces only this host's previous offer to this recipient`, async t => {
    const f = await fixture(t), [host, guest, other] = f.ids;
    const create = (name: string) => f.service.createTable(host, { name, target: 61, visibility: "private", spectators: true });
    const old = await create("First table"), fresh = await create("Second table");
    const send = rid();
    const stale = await f.service.invite(host, old.id, guest, send);
    const independent = await f.service.invite(host, old.id, other);
    const replacement = await f.service.invite(host, fresh.id, guest);
    assert.deepEqual((await f.service.social(guest)).invites.map(i => i.id), [replacement.id]);
    assert.deepEqual((await f.service.social(other)).invites.map(i => i.id), [independent.id]);
    await assert.rejects(f.service.respondInvite(guest, stale.id, true), isCode("INVITE_REPLACED"));
    await assert.rejects(f.service.invite(host, old.id, guest, send), isCode("INVITE_REPLACED"));
    assert.equal(await f.service.respondInvite(guest, stale.id, false), null);
    await assert.rejects(f.service.join(guest, old.id, { requestId: rid() }), isCode("NOT_FOUND"));
    assert.equal((await f.service.table(host, old.id)).status, "waiting");
    const seated = await f.service.respondInvite(guest, replacement.id, true);
    assert.equal(seated?.id, fresh.id);
    assert.equal((await f.service.respondInvite(guest, replacement.id, true))?.revision, seated?.revision);
    const next = await create("Later table");
    await f.service.invite(host, next.id, guest);
    await assert.rejects(f.service.respondInvite(guest, replacement.id, true), isCode("INVITE_REPLACED"));
    assert.equal((await f.service.table(guest, fresh.id)).status, "playing");
  });

  test(`${label}: concurrent invitations leave exactly one actionable table, including legacy rows`, async t => {
    const f = await fixture(t), [host, guest] = f.ids;
    const create = (name: string) => f.service.createTable(host, { name, target: 61, visibility: "private", spectators: false });
    const first = await create("Earlier"), second = await create("Later");
    const [a,b] = await Promise.all([f.service.invite(host, first.id, guest), f.service.invite(host, second.id, guest)]);
    const visible = (await f.service.social(guest)).invites;
    assert.equal(visible.length, 1);
    const stale = a.id === visible[0].id ? b : a;
    await assert.rejects(f.service.respondInvite(guest, stale.id, true), isCode("INVITE_REPLACED"));
    // Build 41 stored both offers as pending, with no per-recipient current pointer.
    await f.store.transact(async tx => {
      tx.delete("currentTableInvites", host + "_" + guest);
      for (const [table, invite, createdAt] of [
        [first, a, "2026-11-20T17:57:00.000Z"], [second, b, "2026-11-20T17:58:00.000Z"],
      ] as const) {
        const current = (await tx.get<TableDoc>("tables", table.id))!;
        tx.set("tables", table.id, { ...current, invitedMemberIds: [guest] });
        tx.set("invites", invite.id, { ...(await tx.get<InviteDoc>("invites", invite.id))!, status: "pending", createdAt });
      }
    });
    assert.deepEqual((await f.service.social(guest)).invites.map(i => i.id), [b.id]);
    await assert.rejects(f.service.respondInvite(guest, a.id, true), isCode("INVITE_REPLACED"));
    await assert.rejects(f.service.table(guest, first.id), isCode("NOT_FOUND"));
    assert.equal((await f.service.respondInvite(guest, b.id, true))?.id, second.id);
  });

  test(`${label}: returning to a previous table issues a fresh offer that an earlier tap cannot answer`, async t => {
    const f = await fixture(t), [host, guest] = f.ids;
    const create = () => f.service.createTable(host, { name: "Evening game", target: 121, visibility: "private", spectators: false });
    const first = await create(), second = await create();
    const a = await f.service.invite(host, first.id, guest);
    await f.service.invite(host, second.id, guest);
    const latest = await f.service.invite(host, first.id, guest);
    assert.notEqual(a.offerId, latest.offerId);
    assert.equal(await f.service.respondInvite(guest, a.id, false, a.offerId), null);
    await assert.rejects(f.service.respondInvite(guest, a.id, true, a.offerId), isCode("INVITE_REPLACED"));
    assert.deepEqual((await f.service.social(guest)).invites.map(i => i.offerId), [latest.offerId]);
    assert.equal((await f.service.respondInvite(guest, latest.id, true, latest.offerId))?.id, first.id);
  });

  test(`${label}: tournament invitations are discoverable and cancelled registration stays final`, async (t) => {
    const f = await fixture(t),
      [host, joined, invited, stranger] = f.ids;
    const event = await f.service.tournaments.create(host, {
      name: "An evening cup",
      visibility: "private",
      size: 4,
      target: 61,
      spectators: true,
    });
    await f.service.tournaments.invite(host, event.id, joined);
    await f.service.tournaments.invite(host, event.id, invited);
    const inbox = (await f.service.social(invited)).tournamentInvites;
    assert.deepEqual(
      inbox.map((value) => value.id),
      [event.id],
    );
    assert.equal(inbox[0].name, event.name);
    assert.equal(inbox[0].status, "registering");
    assert.deepEqual(inbox[0].rounds, []);
    assert.equal((await f.service.social(stranger)).tournamentInvites.length, 0);
    await f.service.tournaments.setRegistration(joined, event.id, true);
    assert.equal((await f.service.social(joined)).tournamentInvites.length, 0);
    await assert.rejects(f.service.tournaments.cancel(joined, event.id), isCode("FORBIDDEN"));
    await f.service.block(invited, host, true);
    await assert.rejects(f.service.tournaments.get(invited, event.id), isCode("NOT_FOUND"));
    assert.equal(
      (await f.service.tournaments.list(invited)).some((t) => t.id === event.id),
      false,
    );
    assert.equal((await f.service.social(invited)).tournamentInvites.length, 0);
    await f.service.block(invited, host, false);
    assert.equal((await f.service.social(invited)).tournamentInvites.length, 1);
    const cancelled = await f.service.tournaments.cancel(host, event.id);
    assert.equal(cancelled.status, "cancelled");
    assert.equal(cancelled.canStart, false);
    assert.equal(cancelled.canRegister, false);
    assert.deepEqual(
      cancelled.entrants.map((value) => value.id),
      [host, joined],
    );
    assert.equal((await f.service.tournaments.get(joined, event.id)).status, "cancelled");
    assert.equal((await f.service.tournaments.get(invited, event.id)).status, "cancelled");
    assert.equal((await f.service.social(invited)).tournamentInvites.length, 0);
    assert.equal((await f.service.tournaments.cancel(host, event.id)).revision, cancelled.revision);
    await assert.rejects(
      f.service.tournaments.start(host, event.id),
      isCode("REGISTRATION_CLOSED"),
    );
    await assert.rejects(
      f.service.tournaments.setRegistration(invited, event.id, true),
      isCode("REGISTRATION_CLOSED"),
    );
    await assert.rejects(
      f.service.tournaments.invite(host, event.id, stranger),
      isCode("FORBIDDEN"),
    );
  });

  test(`${label}: tournament start and cancellation cannot both win`, async (t) => {
    const f = await fixture(t),
      [host, ...guests] = f.ids;
    const event = await f.service.tournaments.create(host, {
      name: "One final decision",
      visibility: "public",
      size: 4,
      target: 61,
      spectators: true,
    });
    for (const guest of guests) await f.service.tournaments.setRegistration(guest, event.id, true);
    const results = await Promise.allSettled([
      f.service.tournaments.start(host, event.id),
      f.service.tournaments.cancel(host, event.id),
    ]);
    assert.equal(results.filter((value) => value.status === "fulfilled").length, 1);
    const final = await f.service.tournaments.get(host, event.id);
    assert.ok(final.status === "running" || final.status === "cancelled");
    assert.equal(final.rounds.length, final.status === "running" ? 1 : 0);
    assert.equal(
      (await f.store.list<TableDoc>("tables")).length,
      final.status === "running" ? 2 : 0,
    );
  });

  test(`${label}: free tournament permissions, paid-entry rejection and transactional bracket advancement`, async (t) => {
    const f = await fixture(t, 5),
      [a, b, c, d, stranger] = f.ids;
    await assert.rejects(
      f.service.tournaments.create(a, {
        name: "No paid entries",
        visibility: "public",
        size: 4,
        target: 61,
        spectators: true,
        entryFee: 10,
      } as any),
      isCode("PAID_ENTRY_UNAVAILABLE"),
    );
    const tournament = await f.service.tournaments.create(a, {
      name: "Free club cup",
      rules: { muggins: false, manualPegging: false, manualCounting: false },
      autoGo: false,
      visibility: "private",
      size: 4,
      target: 61,
      spectators: true,
    });
    await assert.rejects(f.service.tournaments.get(stranger, tournament.id), isCode("NOT_FOUND"));
    for (const player of [b, c, d]) {
      await f.service.tournaments.invite(a, tournament.id, player);
      await f.service.tournaments.setRegistration(player, tournament.id, true);
    }
    await assert.rejects(f.service.tournaments.start(b, tournament.id), isCode("FORBIDDEN"));
    const started = await f.service.tournaments.start(a, tournament.id);
    assert.equal(started.rounds[0].length, 2);
    assert.deepEqual(await f.service.tournamentSeats(stranger), { seats: [], hasActiveRegistration: false });
    for (const game of started.rounds[0]) {
      for (const player of game.players) {
        assert.deepEqual((await f.service.tournamentSeats(player.id)).seats, [
          { tournamentId: tournament.id, tableId: game.tableId },
        ]);
      }
    }
    for (const match of started.rounds[0]) {
      const doc = await f.store.get<TableDoc>("tables", match.tableId);
      assert.deepEqual(doc?.rules, tournament.rules);
      assert.deepEqual(doc?.game?.rules, { muggins: false, manualPegging: false, manualCounting: false });
      assert.equal(doc?.game?.autoGo, true);
    }
    assert.equal(started.entryFee, 0);
    assert.equal(started.matchType, "casual");
    assert.equal(
      (
        await f.service.table(
          a,
          started.rounds[0].find((m) => m.players.some((p) => p.id === a))!.tableId,
        )
      ).matchType,
      "casual",
    );
    assert.equal((await f.service.memberProfile(a, a)).tournamentStats.played, 1);
    assert.equal(
      (await f.service.memberProfile(stranger, a)).tournamentStats.played,
      0,
      "private achievements do not reveal hidden events",
    );
    await assert.rejects(
      f.service.tournaments.cancel(a, tournament.id),
      isCode("TOURNAMENT_STARTED"),
    );
    await f.service.tournaments.start(a, tournament.id);
    assert.equal((await f.service.tournaments.get(a, tournament.id)).rounds[0].length, 2);
    await Promise.all(
      started.rounds[0].map((match) =>
        f.service.leave(match.players[0].id, match.tableId, { requestId: rid() }),
      ),
    );
    const final = await f.service.tournaments.get(a, tournament.id);
    assert.equal(final.rounds.length, 2);
    assert.equal(final.rounds[1].length, 1);
    const match = final.rounds[1][0];
    for (const game of started.rounds[0]) {
      assert.deepEqual((await f.service.tournamentSeats(game.players[0].id)).seats, []);
    }
    assert.deepEqual((await f.service.tournamentSeats(match.players[0].id)).seats, [
      { tournamentId: tournament.id, tableId: match.tableId },
    ]);
    assert.deepEqual((await f.service.table(match.players[0].id, match.tableId)).rules, tournament.rules);
    await f.service.leave(match.players[0].id, match.tableId, { requestId: rid() });
    const done = await f.service.tournaments.get(a, tournament.id);
    assert.equal(done.status, "complete");
    await assert.rejects(
      f.service.tournaments.cancel(a, tournament.id),
      isCode("TOURNAMENT_STARTED"),
    );
    assert.equal(done.champion!.id, match.players[1].id);
    const championProfile = await f.service.memberProfile(done.champion!.id, done.champion!.id);
    assert.deepEqual(championProfile.tournamentStats, { played: 1, won: 1 });
    await assert.rejects(
      f.service.rematch(match.players[1].id, match.tableId, { requestId: rid() }),
      isCode("REMATCH_UNAVAILABLE"),
    );
  });

  test(`${label}: double elimination settles concurrent forfeits once and resets the grand final`, async (t) => {
    const f = await fixture(t);
    const [host, ...guests] = f.ids;
    const input: CreateTournamentInput = {
      requestId: rid(), name: "Double elimination finals at the lodge", visibility: "public",
      elimination: "double", size: 4, target: 61, spectators: true,
      rules: DEFAULT_TOURNAMENT_RULES, autoGo: false,
    };
    await assert.rejects(f.service.tournaments.create(host, { ...input, elimination: "triple" } as any), isCode("INVALID_INPUT"));
    let event = await f.service.tournaments.create(host, input);
    assert.equal(event.elimination, "double");
    assert.equal((await f.service.tournaments.create(host, input)).id, event.id);
    await assert.rejects(f.service.tournaments.create(host, { ...input, elimination: "single" }), isCode("IDEMPOTENCY_CONFLICT"));
    const change = { rules: { muggins: false, manualPegging: false, manualCounting: false }, autoGo: true, revision: event.revision };
    await assert.rejects(f.service.tournaments.setRules(guests[0], event.id, change), isCode("FORBIDDEN"));
    await assert.rejects(f.service.tournaments.setRules(host, event.id, { ...change, rules: null } as any), isCode("INVALID_INPUT"));
    const edits = await Promise.all([f.service.tournaments.setRules(host, event.id, change), f.service.tournaments.setRules(host, event.id, change)]);
    assert.equal(edits[0].revision, event.revision + 1);
    assert.equal(edits[1].revision, edits[0].revision);
    assert.deepEqual(edits[0].rules, change.rules);
    assert.equal((await f.service.tournaments.setRules(host, event.id, { ...change, autoGo: false })).revision, edits[0].revision);
    await assert.rejects(f.service.tournaments.setRules(host, event.id, { ...change, rules: DEFAULT_TOURNAMENT_RULES }), isCode("REVISION_CONFLICT"));
    assert.deepEqual((await f.service.tournaments.create(host, input)).rules, change.rules);
    for (const id of guests) await f.service.tournaments.setRegistration(id, event.id, true);
    event = await f.service.tournaments.start(host, event.id);
    await assert.rejects(f.service.tournaments.setRules(host, event.id, { ...change, autoGo: false, revision: event.revision }), isCode("RULES_LOCKED"));
    assert.equal((await f.service.tournaments.setRules(host, event.id, change)).revision, event.revision);
    const losses = new Map(f.ids.map(id => [id, 0]));
    for (const [index, count] of [2, 2, 1, 1, 1].entries()) {
      assert.equal(event.status, "running");
      assert.equal(event.rounds.length, index + 1);
      const round = event.rounds[index];
      assert.equal(round.length, count);
      await Promise.all(round.map(async match => {
        const [loser, winner] = match.players;
        assert.ok(losses.get(loser.id)! < 2 && losses.get(winner.id)! < 2);
        const table = await f.service.table(loser.id, match.tableId);
        if (index === 0) assert.equal(table.name, "Winners’ semifinal");
        assert.equal(table.autoGo, true);
        assert.deepEqual(table.rules, event.rules);
        const request = { requestId: rid() };
        await Promise.all([f.service.leave(loser.id, match.tableId, request), f.service.leave(loser.id, match.tableId, request)]);
        losses.set(loser.id, losses.get(loser.id)! + 1);
      }));
      event = await f.service.tournaments.get(host, event.id);
    }
    assert.equal(event.status, "complete");
    assert.equal(event.champion!.id, event.rounds[4][0].players[1].id);
    for (const [id, count] of losses) assert.equal(count, id === event.champion!.id ? 1 : 2);
    const tables = await f.store.list<TableDoc>("tables", { filters: [{ field: "tournamentId", op: "==", value: event.id }] });
    assert.equal(tables.length, 7);
  });

  test(`${label}: maintenance expires invitations and stale waiting tables without damaging games`, async (t) => {
    const f = await fixture(t),
      [a, b] = f.ids,
      table = await f.service.createTable(a, {
        name: "Waiting",
        target: 61,
        visibility: "private",
        spectators: true,
      });
    await f.service.invite(a, table.id, b);
    const playing = await activeTable(f);
    f.advance(2 * 86400000);
    await assert.rejects(f.service.table(b, table.id), isCode("NOT_FOUND"));
    await assert.rejects(f.service.join(b, table.id, { requestId: rid() }), isCode("NOT_FOUND"));
    await assert.rejects(f.service.messages(b, table.id), isCode("NOT_FOUND"));
    const result = await runMaintenance(f.store, "2026-11-23T18:00:00Z");
    assert.equal(result.expiredInvites, 1);
    assert.equal(result.closedTables, 1);
    assert(result.removedRateBuckets > 0);
    assert.equal((await f.store.list("rateLimits")).length, 0);
    assert.equal((await f.service.table(a, playing)).status, "playing");
    assert.equal((await f.service.social(b)).invites.length, 0);
  });

  test(`${label}: historical documents cannot hide current social requests or bypass active table limits`, async (t) => {
    const f = await fixture(t),
      [a, b] = f.ids;
    const table = await f.service.createTable(a, {
      name: "Current invitation",
      target: 61,
      visibility: "private",
      spectators: true,
    });
    const template = (await f.store.get<TableDoc>("tables", table.id))!;
    // More than the listing cap of historical rows precede the live rows by both ID and insertion order.
    await f.store.transact(async (tx) => {
      for (let i = 0; i < 205; i++) {
        const id = `archive_${String(i).padStart(3, "0")}`;
        tx.set("friendships", id, {
          id,
          memberIds: [a, b],
          fromId: a,
          toId: b,
          status: "declined",
          createdAt: template.createdAt,
          updatedAt: template.updatedAt,
        });
        tx.set("invites", id, {
          id,
          tableId: table.id,
          fromId: a,
          toId: b,
          status: "expired",
          createdAt: template.createdAt,
          expiresAt: template.createdAt,
        });
      }
    });
    await f.store.transact(async (tx) => {
      for (let i = 0; i < 105; i++)
        tx.set("tables", `archive_${i}`, { ...template, id: `archive_${i}`, status: "closed" });
      for (let i = 0; i < 9; i++)
        tx.set("tables", `waiting_${i}`, { ...template, id: `waiting_${i}` });
    });
    const friend = await f.service.requestFriend(a, b),
      invite = await f.service.invite(a, table.id, b);
    const social = await f.service.social(b);
    assert.equal(social.incoming.length, 1);
    assert.equal(social.incoming[0].id, friend.id);
    assert.equal(social.invites.length, 1);
    assert.equal(social.invites[0].id, invite.id);
    f.advance(61000);
    await assert.rejects(
      f.service.createTable(a, {
        name: "Too many",
        target: 61,
        visibility: "public",
        spectators: true,
      }),
      isCode("TABLE_LIMIT"),
    );
  });

  test(`${label}: trusted moderation and complete self-export preserve identity and private game boundaries`, async (t) => {
    const f = await fixture(t),
      [a, b] = f.ids,
      tableId = await activeTable(f);
    const ownReport = await f.service.report(a, {
      memberId: b,
      tableId,
      reason: "Member submitted report",
    });
    const otherReport = await f.service.report(b, {
      memberId: a,
      tableId,
      reason: "Other private report",
    });
    await f.service.sendMessage(b, tableId, { requestId: rid(), text: "Other member message" });
    await f.store.transact(async (tx) => {
      for (let i = 0; i < 205; i++) {
        const id = `message_${String(i).padStart(3, "0")}`;
        tx.set("messages", id, {
          id,
          tableId,
          fromId: a,
          text: `Owned message ${i}`,
          createdAt: "2026-11-20T18:00:00Z",
        });
      }
    });
    const operator = new OperatorService(f.store, "Test operator");
    assert.equal((await operator.reports()).reports.length, 2);
    await operator.reviewReport(otherReport.id, "reviewed", "Private operator review note");
    assert.equal((await operator.reports()).reports.length, 1);
    await operator.membership(a, "suspended", "Test suspension");
    await assert.rejects(f.service.me(a), isCode("MEMBERSHIP_INACTIVE"));
    await assert.rejects(
      f.service.updateMe(a, { membership: { status: "active", role: "admin" } }),
      isCode("MEMBERSHIP_INACTIVE"),
    );
    const exported = await f.service.exportData(a);
    assert.equal(exported.account.id, a);
    assert.equal(exported.account.membership.role, "member");
    assert.equal(exported.sentMessages.length, 205);
    assert.deepEqual(exported.tableIds, [tableId]);
    assert.equal(exported.submittedReports.length, 1);
    assert.equal(exported.submittedReports[0].id, ownReport.id);
    const serialized = JSON.stringify(exported);
    for (const secret of [
      "Other member message",
      "Other private report",
      "Private operator review note",
      '"deck"',
      '"hands"',
      '"crib"',
    ])
      assert(!serialized.includes(secret));
    await operator.membership(a, "active", "Restore after test");
    assert.equal((await f.service.me(a)).membership.role, "member");
    assert.equal((await f.store.list("operatorAudit")).length, 3);
  });
}
