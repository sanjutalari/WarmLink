import assert from "node:assert/strict";
import test from "node:test";
import { db } from "../api/store.mjs";
import { phoneRequest, enrollPhone, mobileEvent } from "../api/android.mjs";
import { control } from "../api/control.mjs";

test("Android alerts are approved, isolated, redacted and revocable", async (t) => {
  const records = new Map();
  const key = (x) => x.pk + "|" + x.sk;
  t.mock.method(db, "send", async (cmd) => {
    const { Item, Key, ExpressionAttributeValues: v } = cmd.input;
    if (Item) {
      records.set(key(Item), Item);
      return {};
    }
    if (Key) return { Item: records.get(key(Key)) };
    return {
      Items: [...records.values()].filter(
        (r) => r.pk === v[":p"] && (!v[":s"] || r.sk > v[":s"]),
      ),
    };
  });
  const m = {
    sub: "former",
    status: "pending",
    email: "owner@example.com",
    owner: true,
  };
  const id = { sub: m.sub, email: m.email };
  records.set("MEMBERS|former", m);
  await assert.rejects(control(id, { type: "androidOn" }), /Approval|Approved/);
  m.status = "approved";
  const ticket = await control(id, { type: "androidOn" });
  assert.ok(!JSON.stringify([...records.values()]).includes(ticket.device));
  const poll = () => phoneRequest({ ...ticket, type: "poll" });
  assert.deepEqual((await poll()).events, []);
  await mobileEvent("someoneElse", "arrival");
  await mobileEvent(m.sub, "review");
  const first = await poll();
  assert.deepEqual(
    first.events.map((x) => x.kind),
    ["review"],
  );
  assert.deepEqual(
    (await phoneRequest({ ...ticket, type: "poll", cursor: first.cursor }))
      .events,
    [],
  );
  const test = {
    pk: "PHONE_TEST",
    sk: "former",
    id: "example",
    expiresAt: Date.now() / 1000 + 90,
  };
  records.set(key(test), test);
  assert.equal((await poll()).events.at(-1).kind, "adminTest");
  await phoneRequest({ ...ticket, type: "ackTest", id: test.id });
  assert.equal((await poll()).events.length, 1);
  m.status = "denied";
  await assert.rejects(poll(), /Approval/);
  m.status = "approved";
  await phoneRequest({ ...ticket, type: "disable" });
  await assert.rejects(poll(), /again/);
  await assert.rejects(
    enrollPhone(m, {}, Array(5).fill({ expiresAt: Date.now() })),
    /older phone/,
  );
});
test("Android sample cannot reveal inbox events", async () => {
  assert.deepEqual(await phoneRequest({ type: "sample" }), {
    events: [{ kind: "test", id: "sample" }],
  });
  await assert.rejects(phoneRequest({ type: "poll" }), /authorization/);
});
