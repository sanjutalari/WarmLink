import test from "node:test";
import assert from "node:assert/strict";
import { seed, view, transition } from "../api/shift.mjs";
import { shiftAdvice, networkAdvice } from "../api/advisor.mjs";
import { answerGuide } from "../src/guide.mjs";
import { mapDirections } from "../src/field.mjs";
test("App updates use the same explicit action for every role, separate from relief changes", () => {
  for (const board of [{ admin: true }, { relay: true }, {}, null]) {
    for (const question of ["Update app", "Check for updates", "How do I update WarmLink?"]) {
      assert.equal(answerGuide(question, { board }).target, "app-update");
    }
  }
  const s = seed("change");
  const ctx = { board: view(s, "co"), role: "co", advice: shiftAdvice(s, "co") };
  assert.notEqual(answerGuide("Update shelter stock in the app", ctx).target, "app-update");
});
test("A delivery change is explained, then routed to the carrier, without automatic writes", () => {
  const s = seed("change"),
    before = structuredClone(s);
  const card = shiftAdvice(s, "co");
  assert.equal(card.target, "proposal");
  assert.match(card.title, /40/);
  assert.match(card.detail, /Green Park/);
  assert.deepEqual(s, before);
  const next = transition(s, "co", { type: "propose" });
  assert.equal(shiftAdvice(next, "co").target, "Dispatch");
  assert.equal(shiftAdvice(next, "maya").target, "proposal");
  assert.notEqual(shiftAdvice(next, "dev").target, "proposal");
});
test("Scoped advice changes as the team collects and receives the load", () => {
  const s = seed("ready");
  assert.equal(shiftAdvice(s, "maya").target, "claim");
  const held = transition(s, "maya", { type: "claim", capacity: 100 });
  assert.equal(shiftAdvice(held, "lead").target, "pickup");
  assert.ok(!JSON.stringify(shiftAdvice(held, "maya")).includes(held.run.code));
  const arrival = transition(seed("drive"), "maya", { type: "arrive" });
  assert.equal(shiftAdvice(view(arrival, "s0"), "s0").target, "receipt");
  assert.equal(shiftAdvice(view(arrival, "s1"), "s1").target, "edit");
});
test("Outstanding need, overcommitment, deadlines and restricted questions", () => {
  const b = {
    role: "co",
    depots: [{ id: 1, name: "Depot" }],
    sites: [{}],
    requests: [
      {
        item: "coats",
        id: "r",
        target: 5,
        received: 0,
        remaining: 5,
        until: 500,
      },
    ],
    stock: [{ item: "coats", depot: 1, free: 10, delivered: 0, damaged: 0 }],
    trips: [],
  };
  assert.match(networkAdvice(b, 100).title, /5 coats/);
  assert.equal(networkAdvice(b, 501).target, "request");
  b.trips.push({
    id: "x",
    item: "coats",
    status: "moving",
    stops: [{ q: 6, request: "r" }],
  });
  const a = networkAdvice(b, 100);
  assert.equal(a.urgent, true);
  assert.equal(a.target, "trip-x");
  const suggestion = {
    title: "Private view",
    detail: "OK",
    target: "deliveries",
  };
  const answer = answerGuide("show inventory", {
    board: b,
    role: "vol",
    network: true,
    advice: suggestion,
  });
  assert.ok(!JSON.stringify(answer).includes("10 free"));
  assert.equal(
    answerGuide("delete records", {
      role: "vol",
      network: true,
      advice: suggestion,
    }).target,
    "deliveries",
  );
});
test("Google Maps only receives a validated destination, no origin, codes, names or session IDs", () => {
  for (const mode of ["walking", "driving"]) {
    const u = new URL(mapDirections([77.21, 28.56], mode));
    assert.equal(u.origin, "https://www.google.com");
    assert.deepEqual(Object.fromEntries(u.searchParams), {
      api: "1",
      destination: "28.56,77.21",
      dir_action: "navigate",
      travelmode: mode,
    });
  }
  for (const invalid of [null, [NaN, 1], [181, 0], [1, 89], ["5", 7], [8]])
    assert.equal(mapDirections(invalid), null);
});

test("Google navigation follows the current stop and validates an opt-in origin", () => {
  const params = (p, o) => new URL(mapDirections(p, "driving", o)).searchParams;
  const route = params([77.23, 28.51], [77.19, 28.61]);
  assert.equal(route.get("origin"), "28.61,77.19");
  assert.equal(route.get("destination"), "28.51,77.23");
  assert.equal(route.get("dir_action"), "navigate");
  assert.equal(params([77, 28], [0, 101]).has("origin"), false);
});
