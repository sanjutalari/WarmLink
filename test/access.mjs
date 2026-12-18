import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
if (process.env.WL_TABLE) throw Error("Local-only test");
process.env.WL_TEST = "1";
const { enroll, team } = await import("../api/team.mjs");
const { init } = await import("../api/store.mjs");
const { handler } = await import("../api/lambda.mjs");
await init();
function identity() {
  return { sub: randomUUID(), email: randomUUID() + "@example.invalid" };
}
const [admin, lead, vol, site, other] = Array.from({ length: 5 }, identity);
process.env.WL_COORDINATOR = admin.email;
assert.equal((await enroll(admin, "co")).role, "co");
const review = (u, role, status = "approved") =>
  team(admin, { type: "review", sub: u.sub, role, status });
for (const [u, role] of [
  [lead, "lead"],
  [site, "s0"],
  [other, "s1"],
  [vol, "vol"],
]) {
  assert.equal((await enroll(u, "co")).status, "pending");
  await assert.rejects(team(u, null), (e) => e.status === 403);
  await review(u, role);
}
const secondCoordinator = identity();
await enroll(secondCoordinator, "co");
await review(secondCoordinator, "co");
await assert.rejects(
  team(secondCoordinator, {
    type: "review",
    sub: admin.sub,
    role: "co",
    status: "denied",
  }),
  (e) => e.status === 403,
);
await review(secondCoordinator, "co", "denied");
await assert.rejects(
  team(secondCoordinator, { type: "members" }),
  (e) => e.status === 403,
);
let state = await team(admin);
if (state.closed) {
  await team(admin, { id: state.id, type: "reopen" });
  state = await team(admin);
}
const write = (u, type, fields = {}) =>
  team(u, { op: randomUUID(), v: state.v, id: state.id, type, ...fields });
const step = async (...args) => {
  await write(...args);
  state = await team(admin);
};
await assert.rejects(team(vol, { type: "members" }), (e) => e.status === 403);
await assert.rejects(
  write(vol, "add", { role: "co", q: 10, bad: 0 }),
  (e) => e.status === 403,
);
await assert.rejects(
  write(other, "need", {
    i: 0,
    target: 1,
    external: 0,
    deadline: 1200,
    open: true,
  }),
  (e) => e.status === 403,
);
const fake = {
  requestContext: { http: { method: "GET" }, domainName: "example.invalid" },
  headers: {},
  rawPath: "/team",
};
assert.equal((await handler(fake)).statusCode, 401);
assert.equal(
  (
    await handler({
      ...fake,
      rawPath: "/api",
      queryStringParameters: { id: state.id, role: "co" },
    })
  ).statusCode,
  404,
);
await step(lead, "add", { q: 20, bad: 0 });
await step(site, "need", {
  i: 0,
  target: 20,
  external: 0,
  deadline: 1260,
  open: true,
});
if (state.at < 1230) {
  await step(admin, "offer", { q: 20 });
  await step(vol, "claim", { capacity: 20 });
  const code = (await team(vol)).run.code;
  assert(code);
  assert(!state.run.code);
  assert(!(await team(lead)).run.code);
  await assert.rejects(review(vol, "vol", "denied"), (e) => e.status === 409);
  await step(lead, "pickup", { code, q: 20 });
  await step(vol, "arrive");
  await step(site, "receipt", { q: 20 });
  assert.equal(state.received, 20);
  console.log(
    "Authenticated membership logic: role-specific pickup and handoff passed",
  );
}
await step(admin, "close");
await review(vol, "vol", "denied");
await assert.rejects(team(vol), (e) => e.status === 403);
console.log(
  "DynamoDB Local verified approvals, role checks, protected owner, revocation, isolated demo ID and unauthenticated API refusal. Synthetic identities only.",
);
