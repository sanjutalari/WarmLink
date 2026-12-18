import test from "node:test";
import assert from "node:assert/strict";
import { startRoom, move, view } from "../api/relay.mjs";
import { boardView, reviewRoutes } from "../api/network.mjs";
import { predict } from "../src/intent.mjs";
function ready() {
  let s = startRoom();
  for (const [as, type] of [
    ["co", "dispatch"],
    ["maya", "collect"],
    ["dev", "collect"],
    ["staff", "update"],
  ])
    s = move(s, { as, type });
  return s;
}
test("only the surplus load moves, one-use handover and count reconcile", () => {
  let s = ready();
  assert.equal(s.trips.filter((t) => t.proposal).length, 1);
  assert.equal(s.trips.find((t) => t.proposal).owner, "maya");
  assert.throws(() => move(s, { as: "dev", type: "accept" }));
  assert.throws(() =>
    move(s, { as: "maya", type: "scan", code: s.sites[0].deskCode }),
  );
  s = move(s, { as: "maya", type: "accept" });
  assert.ok(!view(s, "maya").sites.some((t) => t.code));
  assert.ok(
    !boardView(s, { role: "v:maya", sub: "maya" }).sites.some(
      (t) => t.deskCode,
    ),
  );
  assert.throws(() =>
    move(s, { as: "maya", type: "scan", code: s.sites[0].deskCode }),
  );
  for (const [i, as, q] of [
    [1, "maya", 40],
    [0, "dev", 60],
  ]) {
    const scan = { as, type: "scan", code: view(s, "staff").sites[i].code };
    s = move(s, scan);
    assert.throws(() => move(s, scan));
    const a = { type: "receipt", as: "staff", carrier: as, q };
    assert.throws(() => move(s, { ...a, q: q + 1 }));
    s = move(s, a);
    assert.throws(() => move(s, a));
  }
  assert.equal(s.stock[0].delivered, 100);
  assert.deepEqual(
    s.requests.map((r) => r.received),
    [60, 40],
  );
});
test("declining pauses automated suggestions until coordinator review", () => {
  let s = move(ready(), { as: "maya", type: "decline" });
  assert.equal(reviewRoutes(s), false);
  assert.ok(move(s, { as: "co", type: "retry" }).trips[0].proposal);
});
test("intent recognition across languages", () => {
  for (const [q, topic] of [
    ["rasta dikhao", "route"],
    ["kitne kambal bache hain", "count"],
    ["abhi kya hua", "history"],
    ["onboard a colleague", "members"],
    ["xyzzy", null],
  ])
    assert.equal(predict(q), topic);
});
