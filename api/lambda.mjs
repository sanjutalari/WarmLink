import { readFileSync, existsSync } from "node:fs";
import { auth, authenticate } from "./auth.mjs";
import { dispatch, monitor } from "./dispatch.mjs";
import { relay } from "./relay.mjs";
import { team } from "./team.mjs";
import { control } from "./control.mjs";
import { phoneRequest } from "./android.mjs";
import { check } from "./shift.mjs";
import { create, read, write } from "./store.mjs";
const messages = {
  CodeDeliveryFailureException:
    "Email delivery failed. Check your address, then choose Resend code. Contact the owner if it continues.",
  InvalidEmailRoleAccessPolicyException:
    "Email delivery is unavailable. Contact the owner to check AWS email settings.",
  UsernameExistsException:
    "Account already registered. Sign in or request a new verification code.",
  InvalidPasswordException:
    "Use at least 12 characters with upper and lower case, a number and a symbol.",
  NotAuthorizedException: "Sign in again with your email and password.",
  UserNotFoundException: "Unable to sign in. Check your email and password.",
  UserNotConfirmedException: "Verify your email first.",
  CodeMismatchException: "Check the code and try again.",
  ExpiredCodeException: "That code expired. Request a new code.",
  LimitExceededException:
    "AWS reached a request or email limit. Wait before requesting another code.",
  TooManyRequestsException: "Please wait before trying again.",
  InvalidParameterException: "Check the email, password and verification code.",
};
export async function handler(e) {
  if (
    e.source === "aws.events" &&
    e["detail-type"] === "Scheduled Event" &&
    !e.requestContext
  )
    return monitor();
  const cookies = [],
    headers = {
      "content-type": "application/json",
      "cache-control": "no-store",
      "referrer-policy": "strict-origin-when-cross-origin",
      "x-content-type-options": "nosniff",
      "content-security-policy":
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net; worker-src 'self' blob:; connect-src 'self' https://cdn.jsdelivr.net https://huggingface.co https://*.huggingface.co https://*.hf.co; frame-src https://www.google.com https://maps.google.com; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org; font-src 'self' data:; base-uri 'none'; form-action 'self'",
    };
  const reply = (obj, statusCode = 200) => ({
    statusCode,
    headers,
    cookies,
    body: JSON.stringify(obj),
  });
  try {
    const path = e.rawPath,
      method = e.requestContext.http.method,
      params = e.queryStringParameters || {};
    const cookie = e.cookies
      ?.find((x) => x.startsWith("__Host-wl="))
      ?.slice(10);
    const post = method === "POST";
    check(post || method === "GET", "Unsupported method.", 405);
    if (post) {
      check(
        e.headers["content-type"] === "application/json" &&
          e.headers.origin === "https://" + e.requestContext.domainName,
        "Same-origin JSON required.",
        403,
      );
      check(!e.isBase64Encoded && e.body?.length < 8192, "Invalid input.");
    }
    let a = null;
    if (post) {
      try {
        a = JSON.parse(e.body);
      } catch {
        return reply({ error: "Invalid JSON." }, 400);
      }
      check(
        a &&
          typeof a === "object" &&
          !Array.isArray(a) &&
          typeof a.type === "string",
        "Invalid request.",
        400,
      );
    }
    if (path === "/android") {
      check(post, "POST only.", 405);
      return reply(await phoneRequest(a));
    }
    if (path === "/control") {
      check(post, "POST only.", 405);
      return reply(await control(await authenticate(cookie), a));
    }
    if (path === "/relay") {
      check(post, "POST only.", 405);
      return reply(await relay(a));
    }
    if (path === "/auth") {
      check(post, "POST only.", 405);
      return reply(await auth(a, cookie, cookies));
    }
    if (path === "/network") {
      check(post, "POST only.", 405);
      return reply(
        await dispatch(
          a.demo || a.type === "catalog" ? null : await authenticate(cookie),
          a,
        ),
      );
    }
    if (path === "/team")
      return reply(await team(await authenticate(cookie), a));
    if (path === "/api") {
      if (a?.type === "new") return reply({ id: await create(a.kind) });
      check(/^[a-f0-9-]{36}$/.test(params.id), "Unknown demo.", 404);
      return reply(
        await (post
          ? write(params.id, params.role, a)
          : read(params.id, params.role)),
      );
    }
    check(!post, "Method unavailable", 405);
    const key = path === "/" || path === "/demo" ? "index.html" : path.slice(1);
    check(
      (key === ".well-known/assetlinks.json" ||
        key === "manifest.webmanifest" ||
        /^(assets\/)?[a-zA-Z0-9_-]+(?:\.worker-[a-zA-Z0-9_-]+)?\.(css|js|html|woff2|png|webp)$/.test(key)) &&
        existsSync("dist/" + key),
      "File unavailable.",
      404,
    );
    const ext = key.split(".").pop();
    headers["content-type"] = {
      css: "text/css",
      js: "text/javascript",
      woff2: "font/woff2",
      html: "text/html",
      png: "image/png",
      webp: "image/webp",
      webmanifest: "application/manifest+json",
      json: "application/json",
    }[ext];
    if (key.startsWith("assets/"))
      headers["cache-control"] = "public, max-age=86400";
    return {
      statusCode: 200,
      headers,
      isBase64Encoded: true,
      body: readFileSync("dist/" + key).toString("base64"),
    };
  } catch (err) {
    const known = messages[err.name];
    if (!known && !err.status)
      console.error("Request failed", err.name, e.requestContext.requestId);
    return reply(
      {
        error:
          known ||
          (err.status ? err.message : "Service unavailable. Please retry."),
        code: known ? err.name : undefined,
      },
      err.status ||
        (err.name === "NotAuthorizedException" ? 401 : known ? 400 : 503),
    );
  }
}
