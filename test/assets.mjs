import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";
import assert from "node:assert/strict";
import { handler } from "../api/lambda.mjs";
const files = unzipSync(readFileSync(".local/function.zip"));
let worker = false;
for (const name in files) {
  if (!name.startsWith("dist/")) continue;
  const result = await handler({
    rawPath: name.slice(4),
    requestContext: { http: { method: "GET" } },
  });
  assert.equal(result.statusCode, 200, name);
  assert.deepEqual(
    Buffer.from(result.body, "base64"),
    Buffer.from(files[name]),
  );
  if (name.includes(".worker-")) worker = true;
}
assert.ok(worker && files["dist/sw.js"]);
for (const key of [
  "offline.html",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
  ".well-known/assetlinks.json",
]) {
  assert.ok(files["dist/" + key], "Missing app resource " + key);
}
const manifest = JSON.parse(
  Buffer.from(files["dist/manifest.webmanifest"]).toString(),
);
assert.equal(manifest.display, "standalone");
const android = JSON.parse(
  Buffer.from(files["dist/.well-known/assetlinks.json"]).toString(),
);
assert.equal(android[0].target.package_name, "org.warmlink.relief");
assert.match(
  android[0].target.sha256_cert_fingerprints[0],
  /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/,
);
console.log(
  "All packaged assets served by the Lambda handler, including both workers.",
);
