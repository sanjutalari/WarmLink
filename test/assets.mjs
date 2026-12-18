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
console.log(
  "All packaged assets served by the Lambda handler, including both workers.",
);
