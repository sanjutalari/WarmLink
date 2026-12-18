import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { CognitoIdentityProviderClient } from "@aws-sdk/client-cognito-identity-provider";
if (process.env.WL_TABLE || process.env.WL_OWNER_TOPIC)
  throw Error("Local only");
process.env.WL_TEST = "1";
process.env.WL_GOVERNED = "on";
process.env.WL_CLIENT = "mock";
const { init, get } = await import("../api/store.mjs");
const { recordLogin, reviewAfter } = await import("../api/activity.mjs");
const { auth } = await import("../api/auth.mjs");
const { team, enroll } = await import("../api/team.mjs");
const { control } = await import("../api/control.mjs");
const { gmailHint } = await import("../email.mjs");
await init();
const owner = {
  email: "validated-owner@example.invalid",
  sub: "local-validated-owner",
};
process.env.WL_COORDINATOR = owner.email;
await enroll(owner, "co");
let current = owner,
  verified = true;
const token =
  "header." +
  Buffer.from(
    JSON.stringify({ client_id: "mock", token_use: "access" }),
  ).toString("base64url") +
  ".signature";
const original = CognitoIdentityProviderClient.prototype.send;
let calls = [];
CognitoIdentityProviderClient.prototype.send = async (cmd) => {
  calls.push(cmd.constructor.name);
  if (cmd.constructor.name === "InitiateAuthCommand")
    return { AuthenticationResult: { AccessToken: token, ExpiresIn: 3600 } };
  if (cmd.constructor.name === "GetUserCommand")
    return {
      UserAttributes: [
        { Name: "sub", Value: current.sub },
        { Name: "email", Value: current.email },
        { Name: "email_verified", Value: String(verified) },
      ],
    };
  return {};
};
const login = (role) =>
  auth({ type: "login", role, email: current.email }, null, []);
try {
  assert.equal((await login("donor")).owner, true);
  assert.equal(
    (
      await recordLogin(
        await get("MEMBERS", owner.sub),
        Date.now() + 2 * reviewAfter,
      )
    ).status,
    "approved",
  );
  for (const role of [
    "co",
    "lead",
    "vol",
    "s0",
    "s1",
    "s2",
    "donor",
    "audit",
  ]) {
    current = { sub: randomUUID(), email: randomUUID() + "@example.invalid" };
    verified = false;
    await assert.rejects(login("co"), (e) => e.status === 403);
    verified = true;
    const m = await login(role === "audit" ? "vol" : role);
    assert.equal(m.status, "pending");
    const approve = () =>
      team(owner, {
        type: "review",
        role,
        status: "approved",
        sub: current.sub,
      });
    await approve();
    const expected = role === "vol" ? "v:" + current.sub : role;
    const active = await login("co");
    assert.equal(active.role, expected);
    await auth({ type: "logout" }, token, []);
    assert.equal((await login("donor")).role, expected);
    const read = () => get("MEMBERS", current.sub);
    let stored = await read();
    const fresh = await recordLogin(
      stored,
      stored.lastLoginAt + reviewAfter - 1,
    );
    assert.equal(fresh.status, "approved");
    const inactive = await recordLogin(fresh, fresh.lastLoginAt + reviewAfter);
    assert.equal(inactive.status, "pending");
    await assert.rejects(control(current, { type: "overview" }));
    assert.equal((await login("co")).status, "pending");
    await approve();
    assert.equal((await login("vol")).role, expected);
    await team(owner, {
      type: "review",
      role,
      status: "denied",
      sub: current.sub,
    });
    assert.equal((await login("co")).status, "denied");
  }
  calls = [];
  for (const typo of ["gamil.com", "gmail.con", "gmai.com", "gmial.com"]) {
    const email = "sample@" + typo;
    assert.equal(gmailHint(email), "sample@gmail.com");
    await assert.rejects(auth({ type: "signup", role: "co", email }, null, []));
  }
  assert.equal(calls.length, 0);
  await auth({ type: "resend", email: "sample@example.invalid" }, null, []);
  assert.deepEqual(calls, ["ResendConfirmationCodeCommand"]);
  console.log(
    "Owner and all eight assignable roles passed verification, repeat login, day 89, day 90, reapproval and revocation. Cognito simulated, DynamoDB Local.",
  );
} finally {
  CognitoIdentityProviderClient.prototype.send = original;
}
