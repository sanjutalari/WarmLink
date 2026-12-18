// Scheduled check against the dedicated local test table, with no browser open.
import assert from "node:assert/strict";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
if (process.env.WL_TABLE) throw Error("Run against DynamoDB Local only.");
process.env.WL_TEST = "1";
const { db, get, TableName, init } = await import("../api/store.mjs");
const { handler } = await import("../api/lambda.mjs");
const { startRoom, move } = await import("../api/relay.mjs");
await init();
let s = startRoom();
for (const [as, type] of [
  ["co", "dispatch"],
  ["maya", "collect"],
  ["dev", "collect"],
])
  s = move(s, { as, type });
s.requests[0].until = Date.now() - 1;
const Item = { pk: "NETWORK", sk: s.id, s };
await db.send(
  new PutCommand({
    TableName,
    Item,
    ConditionExpression: "attribute_not_exists(pk)",
  }),
);
const event = { source: "aws.events", "detail-type": "Scheduled Event" };
const first = await handler(event);
assert.ok(first.changes >= 1);
const read = async () => (await get("NETWORK", s.id)).s;
const a = await read();
assert.equal(a.trips[0].proposal[0].site, s.sites[1].id);
assert.equal(a.trips[0].stops[0].site, s.sites[0].id);
assert.equal(a.trips[1].proposal, undefined);
await handler(event);
assert.equal((await read()).v, a.v);
console.log(
  "Background review proposed exactly one route on expiration. No browser or duplicate action.",
);
