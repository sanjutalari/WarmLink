import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
if (process.env.WL_TABLE || process.env.WL_OWNER_TOPIC)
  throw Error("Local tests only");
process.env.WL_TEST = "1";
process.env.WL_GOVERNED = "on";
const { enroll, team } = await import("../api/team.mjs");
const { control } = await import("../api/control.mjs");
const { validEndpoint } = await import("../api/alerts.mjs");
const { init } = await import("../api/store.mjs");
await init();
const person = () => ({
  email: randomUUID() + "@example.invalid",
  sub: randomUUID(),
});
const owner = {
    email: "validated-owner@example.invalid",
    sub: "local-validated-owner",
  },
  co = person(),
  auditor = person(),
  newbie = person();
process.env.WL_COORDINATOR = owner.email;
assert.ok((await enroll(owner, "donor")).owner);
assert.equal((await enroll(co, "co")).status, "pending");
const review = (u, v, r) =>
  team(u, { type: "review", sub: v.sub, role: r, status: "approved" });
await review(owner, co, "co");
await control(owner, { type: "invite", email: auditor.email, role: "audit" });
assert.equal((await enroll(auditor, "co")).role, "audit");
assert.equal((await enroll(newbie, "donor")).status, "pending");
await assert.rejects(review(co, newbie, "co"));
await assert.rejects(review(auditor, newbie, "co"));
await assert.rejects(control(co, { type: "overview" }));
await assert.rejects(
  control(auditor, { type: "invite", email: newbie.email, role: "co" }),
);
await assert.rejects(review(owner, owner, "lead"));
await review(owner, newbie, "vol");
await control(newbie, { type: "asked", topic: "route" });
const data = await control(auditor, { type: "overview" });
assert.ok(
  !data.owner &&
    data.log.some((x) => x.kind === "conversation") &&
    data.log.some((x) => x.subject === newbie.sub),
);
assert.ok(!JSON.stringify(data).includes("deskCode"));
assert.ok((await control(owner, { type: "pushKey" })).key.length > 40);
assert.equal(
  validEndpoint("https://fcm.googleapis.com.evil.example/push"),
  false,
);
assert.equal(validEndpoint("https://fcm.googleapis.com/fcm/send/abcd"), true);
const push = (await import("web-push")).default;
const crypto = await import("node:crypto");
const subscription = {
  endpoint: "https://fcm.googleapis.com/fcm/send/synthetic-" + randomUUID(),
  keys: {
    p256dh: push.generateVAPIDKeys().publicKey,
    auth: crypto.randomBytes(16).toString("base64url"),
  },
};
const send = push.sendNotification;
let encrypted = false;
push.sendNotification = async (device, payload, opts) => {
  const request = push.generateRequestDetails(device, payload, opts);
  encrypted =
    !!request.headers.Authorization && request.body.length > payload.length;
};
try {
  await control(owner, { type: "pushOn", subscription });
  await control(owner, { type: "pushTest", subscription });
  assert.ok(encrypted);
  await control(owner, { type: "pushOff", subscription });
  await assert.rejects(control(owner, { type: "pushTest", subscription }));
} finally {
  push.sendNotification = send;
}
await team(owner, {
  type: "review",
  sub: auditor.sub,
  role: "audit",
  status: "denied",
});
await assert.rejects(control(auditor, { type: "overview" }));
console.log(
  "Owner approval, invite, audit access, sub-admin revocation and push checks passed.",
);
