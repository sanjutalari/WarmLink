// Local DynamoDB integration. Isolate all identities from the live service.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
if (process.env.WL_TABLE || process.env.WL_SMS_PREFIX)
  throw Error("Use DynamoDB Local only");
process.env.WL_TEST = "1";
const { init } = await import("../api/store.mjs");
const { team, enroll } = await import("../api/team.mjs");
const { dispatch } = await import("../api/dispatch.mjs");
const { handler } = await import("../api/lambda.mjs");
await init();
const users = Array.from({ length: 7 }, () => ({
  sub: randomUUID(),
  email: randomUUID() + "@example.invalid",
}));
const [co, lead, vol, vol2, staff, donor, other] = users;
process.env.WL_COORDINATOR = co.email;
const roles = ["co", "lead", "vol", "vol", "s0", "donor", "lead"];
for (const [i, u] of users.entries()) {
  await enroll(u, roles[i]);
  if (i && u !== donor)
    await team(co, {
      type: "review",
      role: roles[i],
      sub: u.sub,
      status: "approved",
    });
}
const boards = async (u) => (await dispatch(u, { type: "boards" })).boards;
const create = async (name) =>
  (await dispatch(co, { type: "createTeam", name })).id;
const abc = await create("Test " + randomUUID().slice(0, 8));
const board = async (u, id = abc) => (await boards(u)).find((x) => x.id === id);
async function act(u, type, data = {}, id = abc) {
  return dispatch(u, { team: id, v: (await board(co, id)).v, type, ...data });
}
assert.equal(await board(other), undefined);
await assert.rejects(
  act(other, "intake", { q: 1, item: "water" }),
  (e) => e.status === 403,
);
await assert.rejects(team(donor), (e) => e.status === 403);
const item = "hats",
  q = 20;
async function prepare(id) {
  const run = (type, data) => act(co, type, data, id);
  await run("depot", {
    name: "Desk",
    point: [72, 26],
    address: "Example",
    public: true,
  });
  await run("site", { name: "Private shelter", point: [72, 27] });
  const { sites, depots } = await board(co, id);
  const site = sites[0].id,
    depot = depots[0].id;
  for (const u of [lead, vol, vol2, staff])
    await run("member", { sub: u.sub, site });
  await act(
    staff,
    "request",
    { item, q: 50, site, until: Date.now() + 3000000 },
    id,
  );
  await act(lead, "intake", { item, q, depot }, id);
  await run("offer", { depot, item, q });
  return { depot, trip: (await board(co, id)).trips[0].id };
}
const { depot, trip } = await prepare(abc);
const publicBoard = (await dispatch(null, { type: "catalog" })).find(
  (s) => s.id === abc,
);
assert.equal(publicBoard.needs[0].q, 30);
assert.ok(!JSON.stringify(publicBoard).includes("Private shelter"));
await act(donor, "pledge", { depot, item, q: 10 });
const p = (await board(donor)).pledges[0];
assert.equal((await board(lead)).pledges[0].code, undefined);
await act(lead, "collect", { pledge: p.id, code: p.code, q: 10 });
const v = (await board(vol)).v;
const results = await Promise.allSettled(
  [vol, vol2].map((u) =>
    dispatch(u, { team: abc, v, type: "claim", trip, capacity: q }),
  ),
);
assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
assert.equal(results.find((x) => x.status === "rejected").reason.status, 409);
const winner = results[0].status === "fulfilled" ? vol : vol2;
const code = (await board(winner)).trips[0].code;
assert.equal((await board(lead)).trips[0].code, undefined);
await act(lead, "pickup", { code, trip, q });
await assert.rejects(
  team(co, { type: "review", role: "vol", sub: winner.sub, status: "denied" }),
  (e) => e.status === 409,
);
const second = await create("Second test team"),
  secondTrip = (await prepare(second)).trip;
await act(winner, "claim", { trip: secondTrip, capacity: q }, second);
const next = {
  trip: secondTrip,
  code: (await board(winner, second)).trips[0].code,
  q,
};
await assert.rejects(
  act(lead, "pickup", next, second),
  (e) => e.status === 409,
);
await act(winner, "arrive", { trip });
await act(staff, "receipt", { trip, q });
await act(lead, "pickup", next, second);
await act(winner, "back", { trip: secondTrip }, second);
await act(lead, "return", { trip: secondTrip, q, bad: 0 }, second);
assert.equal((await board(co)).stock[0].delivered, q);
assert.equal((await board(co, second)).stock[0].free, q);
const request = (type) =>
  handler({
    rawPath: "/network",
    requestContext: { domainName: "example.invalid", http: { method: "POST" } },
    headers: {
      "content-type": "application/json",
      origin: "https://example.invalid",
    },
    body: JSON.stringify({ type }),
  });
assert.equal((await request("boards")).statusCode, 401);
assert.equal((await request("catalog")).statusCode, 200);
console.log(
  "Passed two teams, scoped access, donor matching and receipt, competing reservations, custody lock, returns and public API boundary.",
);
