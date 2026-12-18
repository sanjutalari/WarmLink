import test from "node:test";
import assert from "node:assert/strict";
import { plan, replay, site } from "../api/policy.mjs";
import { seed, transition } from "../api/shift.mjs";
test("shortage and replay policies", () => {
  assert.deepEqual(
    plan(
      [80, 60, 40, 20].map((q) => site(q)),
      100,
      1080,
      0,
      [],
      true,
    ).units,
    [40, 30, 20, 10],
  );
  assert.deepEqual(
    replay("change").map((x) => [x.count, x.minutes]),
    [
      [60, 42],
      [100, 57],
    ],
  );
  for (const k of ["late", "stale", "decline", "steady"])
    assert.deepEqual(...replay(k));
});
test("pre-pickup hold and custody", () => {
  let s = transition(
    seed("ready"),
    "maya",
    { type: "claim", capacity: 100 },
    0,
  );
  const pickup = { type: "pickup", q: 100, code: s.run.code };
  assert.throws(() => transition(s, "lead", pickup, 600000));
  assert.throws(() => transition(s, "lead", { ...pickup, q: 99 }, 500));
  s = transition(s, "lead", pickup, 500);
  assert.throws(() => transition(s, "co", { type: "release" }, 999999));
});
test("stale proposals and wrong carrier", () => {
  let s = transition(seed(), "co", { type: "propose" });
  assert.throws(() => transition(s, "dev", { type: "decision", accept: true }));
  s = transition(s, "s0", {
    type: "need",
    i: 0,
    target: 60,
    external: 25,
    deadline: 1140,
    open: true,
  });
  assert.throws(() =>
    transition(s, "maya", { type: "decision", accept: true }),
  );
});
test("start from empty, decline and recover", () => {
  let s = seed("empty");
  assert.throws(() => transition(s, "co", { type: "offer", q: 1 }));
  s = transition(s, "lead", { type: "add", q: 50, bad: 5 });
  s = transition(s, "s1", {
    type: "need",
    i: 1,
    target: 42,
    external: 0,
    deadline: 1140,
    open: true,
  });
  s = transition(s, "co", { type: "offer", q: 50 });
  assert.equal(s.reserved, 42);
  assert.equal(s.free, 8);
  s = transition(s, "co", { type: "cancel" });
  assert.equal(s.free, 50);
  s = transition(seed(), "co", { type: "propose" });
  s = transition(s, "maya", { type: "decision", accept: false });
  s = transition(s, "maya", { type: "back" });
  s = transition(s, "lead", { type: "return", q: 98, bad: 2 });
  assert.equal(s.damaged, 2);
  assert.equal(s.free, 98);
});
