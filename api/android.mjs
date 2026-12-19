import { randomBytes, createHash, randomUUID } from "node:crypto";
import { PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { db, get, TableName } from "./store.mjs";
import { check } from "./shift.mjs";
import { audit } from "./ledger.mjs";

// This capability reads generic alert kinds only. It cannot act as a user.
const digest = (value) => createHash("sha256").update(value).digest("hex");
const now = () => Math.floor(Date.now() / 1000);
const save = (Item) => db.send(new PutCommand({ TableName, Item }));
const live = (row) => row?.expiresAt > now();
const deviceKey = (sub, token) => ({ pk: "ANDROID#" + sub, sk: digest(token) });
const tokenPattern = /^[\w-]{1,80}\.[\w-]{43}$/;
const validCursor = (value) =>
  typeof value === "string" && /^\d{13}#[\da-f-]{0,36}$/.test(value);
export async function mobileEvent(sub, kind) {
  const at = Date.now();
  await save({
    pk: "PHONE#" + sub,
    sk: at + "#" + randomUUID(),
    kind,
    expiresAt: now() + 86400,
  });
}
export async function enrollPhone(member, input, devices) {
  const sub = member.sub;
  check(
    member.status === "approved" && /^[\w-]{1,80}$/.test(sub),
    "Approval required.",
    403,
  );
  const old = input.device;
  const reusable =
    typeof old === "string" &&
    tokenPattern.test(old) &&
    old.startsWith(sub + ".") &&
    devices.some((d) => live(d) && d.sk === digest(old));
  check(
    reusable || devices.filter(live).length < 5,
    "Turn off alerts on an older phone first.",
  );
  const device = reusable
    ? old
    : sub + "." + randomBytes(32).toString("base64url");
  const start = Date.now() + "#";
  await save({ ...deviceKey(sub, device), start, expiresAt: now() + 7776000 });
  await save(
    audit(
      "WarmLink",
      "notification",
      "Android alerts enabled for 90 days",
      "Notifications",
      { subject: sub },
    ).Put.Item,
  );
  return { device, cursor: start };
}
export async function phoneRequest(input) {
  // A non-personal connectivity test for the Android diagnostic screen.
  if (input.type === "sample")
    return { events: [{ kind: "test", id: "sample" }] };
  const token = input.device;
  check(
    typeof token === "string" && tokenPattern.test(token),
    "Device authorization required.",
    403,
  );
  const sub = token.split(".")[0];
  const key = deviceKey(sub, token);
  const session = await get(key.pk, key.sk);
  check(live(session), "Enable device alerts again.", 403);
  if (input.type === "disable") {
    await save({ ...key, expiresAt: 1 });
    return { ok: true };
  }
  const member = await get("MEMBERS", sub);
  check(member?.status === "approved", "Approval required.", 403);
  if (input.type === "ackTest") {
    check(
      typeof input.id === "string" && /^[\w-]{1,64}$/.test(input.id),
      "Invalid notice.",
    );
    const pending = await get("PHONE_TEST", sub);
    if (live(pending) && pending.id === input.id) {
      await db.send(
        new PutCommand({
          TableName,
          Item: { ...pending, expiresAt: 1 },
          ConditionExpression: "id = :i",
          ExpressionAttributeValues: { ":i": input.id },
        }),
      );
      await save(
        audit(
          "WarmLink",
          "notification",
          "Android reported posting the admin test",
          "Notifications",
          { subject: sub },
        ).Put.Item,
      );
    }
    return { ok: true };
  }
  check(
    input.type === "poll" && validCursor(input.cursor),
    "Invalid device request.",
  );
  const after = input.cursor < session.start ? session.start : input.cursor;
  const [result, pending] = await Promise.all([
    db.send(
      new QueryCommand({
        TableName,
        ConsistentRead: true,
        Limit: 40,
        ScanIndexForward: true,
        KeyConditionExpression: "pk=:p AND sk>:s",
        ExpressionAttributeValues: { ":p": "PHONE#" + sub, ":s": after },
      }),
    ),
    member.owner ? get("PHONE_TEST", sub) : null,
  ]);
  const events = result.Items.filter(live).map((r) => ({
    kind: r.kind,
    id: r.sk,
  }));
  if (live(pending)) events.push({ kind: "adminTest", id: pending.id });
  return { events, cursor: result.Items.at(-1)?.sk || after };
}
