import { test } from "node:test";
import assert from "node:assert/strict";
import { CognitoIdentityProviderClient } from "@aws-sdk/client-cognito-identity-provider";
import { handler } from "../api/lambda.mjs";

const origin = "https://example.invalid";
function post(body, options = {}) {
  return handler({
    rawPath: "/auth",
    requestContext: { http: { method: "POST" }, domainName: "example.invalid" },
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify(body),
    ...options,
  });
}

test("Signed-out sessions have no membership and cannot request access", async () => {
  const me = await post({ type: "me" });
  assert.equal(me.statusCode, 200);
  assert.equal(JSON.parse(me.body), null);
  assert.equal((await post({ type: "request", role: "vol" })).statusCode, 401);
});

test("Reject malformed requests, cross-origin actions and unknown roles before contacting Cognito", async (t) => {
  const sdk = t.mock.method(
    CognitoIdentityProviderClient.prototype,
    "send",
    async () => {
      throw Error("Unexpected call");
    },
  );
  for (const body of ["{", "null", "[]", "{}"]) {
    assert.equal((await post(null, { body })).statusCode, 400);
  }
  assert.equal(
    (
      await post(
        { type: "logout" },
        {
          headers: {
            "content-type": "application/json",
            origin: "https://other.invalid",
          },
        },
      )
    ).statusCode,
    403,
  );
  assert.equal(
    (
      await post({
        type: "signup",
        email: "member@example.invalid",
        role: "unknown",
      })
    ).statusCode,
    422,
  );
  assert.equal(sdk.mock.callCount(), 0);
});

test("Logout signs out Cognito and clears the secure session cookie", async (t) => {
  const sdk = t.mock.method(
    CognitoIdentityProviderClient.prototype,
    "send",
    async () => ({}),
  );
  const r = await post({ type: "logout" }, { cookies: ["__Host-wl=fixture"] });
  assert.equal(r.statusCode, 200);
  assert.equal(sdk.mock.callCount(), 1);
  const command = sdk.mock.calls[0].arguments[0];
  assert.equal(command.constructor.name, "GlobalSignOutCommand");
  assert.equal(command.input.AccessToken, "fixture");
  for (const value of [
    "__Host-wl=",
    "Path=/",
    "Secure",
    "HttpOnly",
    "SameSite=Strict",
    "Max-Age=0",
  ])
    assert(r.cookies[0].split("; ").includes(value));
});
