import webpush from "web-push";
import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";
import { PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { createHash } from "node:crypto";
import { db, get, TableName } from "./store.mjs";
import { check } from "./shift.mjs";
import { audit } from "./ledger.mjs";
import { mobileEvent } from "./android.mjs";
const sns = new SNSClient({ maxAttempts: 1 });
const put = (Item, extra = {}) =>
  db.send(new PutCommand({ TableName, Item, ...extra }));
export async function rows(pk, limit = 0, before) {
  const out = [];
  let key;
  do {
    const r = await db.send(
      new QueryCommand({
        TableName,
        KeyConditionExpression: "pk=:p" + (before ? " AND sk<:b" : ""),
        ExpressionAttributeValues: {
          ":p": pk,
          ...(before ? { ":b": before } : {}),
        },
        ConsistentRead: true,
        ScanIndexForward: false,
        ExclusiveStartKey: key,
        ...(limit ? { Limit: limit - out.length } : {}),
      }),
    );
    out.push(...r.Items);
    key = r.LastEvaluatedKey;
  } while (key && (!limit || out.length < limit));
  return out;
}
async function keys() {
  const pk = "CONFIG",
    sk = "VAPID",
    old = await get(pk, sk);
  if (old) return old;
  const k = { pk, sk, ...webpush.generateVAPIDKeys() };
  try {
    await put(k, { ConditionExpression: "attribute_not_exists(pk)" });
    return k;
  } catch (e) {
    if (e.name !== "ConditionalCheckFailedException") throw e;
    return get(pk, sk);
  }
}
const hash = (x) => createHash("sha256").update(x).digest("hex");
export function validEndpoint(endpoint) {
  try {
    const u = new URL(endpoint);
    return (
      typeof endpoint === "string" &&
      endpoint.length < 2000 &&
      u.protocol === "https:" &&
      !u.port &&
      !u.username &&
      !u.password &&
      !u.hash &&
      u.pathname.length > 2 &&
      ([
        "fcm.googleapis.com",
        "updates.push.services.mozilla.com",
        "web.push.apple.com",
      ].includes(u.hostname) ||
        /^[a-z0-9-]+\.notify\.windows\.com$/.test(u.hostname))
    );
  } catch {
    return false;
  }
}
async function deliver(session, kind) {
  const k = await keys();
  const data = JSON.stringify({ kind });
  try {
    await webpush.sendNotification(session.subscription, data, {
      vapidDetails: {
        subject: "mailto:" + process.env.WL_COORDINATOR,
        publicKey: k.publicKey,
        privateKey: k.privateKey,
      },
      TTL: 600,
      timeout: 3600,
      urgency: "high",
    });
    return true;
  } catch (e) {
    if ([410, 404].includes(e.statusCode))
      await put({ pk: session.pk, sk: session.sk, expiresAt: 1 });
    console.warn("Push unavailable", e.statusCode || 0);
    return false;
  }
}
export async function subscription(m, a) {
  if (a.type === "pushKey") return { key: (await keys()).publicKey };
  const sub = a.subscription;
  check(
    validEndpoint(sub?.endpoint),
    "This browser’s push service is unsupported.",
  );
  const pk = "PUSH#" + m.sub,
    sk = hash(sub.endpoint);
  if (a.type === "pushOff") {
    await put({ pk, sk, expiresAt: 1 });
    return { ok: true };
  }
  const prev = await get(pk, sk);
  if (a.type === "pushTest") {
    check(
      prev?.subscription && prev.expiresAt > Date.now() / 1000,
      "Enable alerts first.",
    );
    check(
      await deliver(prev, "test"),
      "Push service rejected the notification.",
      503,
    );
    return { ok: true };
  }
  check(
    a.type === "pushOn" &&
      /^[\w-]{87}$/.test(sub.keys?.p256dh) &&
      /^[\w-]{22}$/.test(sub.keys?.auth),
    "Invalid browser subscription.",
  );
  const sessions = await rows(pk);
  check(
    prev?.subscription ||
      sessions.filter((r) => r.expiresAt > Date.now() / 1000).length < 5,
    "Remove an old device first.",
  );
  await put({
    pk,
    sk,
    subscription: {
      endpoint: sub.endpoint,
      keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    },
    expiresAt: Math.floor(Date.now() / 1000) + 7776000,
  });
  return { ok: true };
}
export async function alertMembers(ids, kind) {
  if (!process.env.WL_TABLE) return;
  try {
    const targets = [...new Set(ids.filter(Boolean))];
    await Promise.allSettled(
      targets.map(async (sub) => {
        const member = await get("MEMBERS", sub);
        if (!member || (member.status !== "approved" && kind !== "access"))
          return;
        if (member.status === "approved") {
          await mobileEvent(sub,kind).catch(() => console.warn("Android notification unavailable"));
        }
        const sessions = (await rows("PUSH#" + sub)).filter(
          (r) => r.expiresAt > Date.now() / 1000 && r.subscription,
        );
        if (!sessions.length) return;
        const result = await Promise.allSettled(
          sessions.map((r) => deliver(r, kind)),
        );
        const sent = result.filter((r) => r.value).length;
        await put(
          audit(
            "Guide",
            "notification",
            kind +
              " alert accepted by push service for " +
              sent +
              " of " +
              sessions.length +
              " devices",
            "Notifications",
            { subject: sub },
          ).Put.Item,
        );
      }),
    );
  } catch {
    console.warn("Push dispatch unavailable");
  }
}
export async function notifyOwner(activated = false) {
  if (!process.env.WL_OWNER_TOPIC) return;
  let event;
  try {
    await sns.send(
      new PublishCommand({
        TopicArn: process.env.WL_OWNER_TOPIC,
        Subject: activated
          ? "WarmLink owner account activated"
          : "WarmLink access request",
        Message: activated
          ? "Your verified owner account is active. Open Admin centre on your saved WarmLink website to check outstanding requests. There is no self-approval step. If you did not sign in, secure your account immediately."
          : "A verified member is waiting for your final review. Open your saved WarmLink website and sign in to Admin centre. Verify the person and their requested role before approving. No approval can be granted by email.",
      }),
      { abortSignal: AbortSignal.timeout(3500) },
    );
    event = activated
      ? "Owner activation email submitted to SNS"
      : "Owner approval email submitted to SNS";
  } catch {
    event = "Owner approval email could not be submitted";
  }
  await put(audit("Guide", "notification", event, "Membership").Put.Item).catch(
    () => {},
  );
  if (activated) return;
  const owner = (await rows("MEMBERS")).find(
    (x) => x.owner && x.email === process.env.WL_COORDINATOR,
  );
  if (owner) await alertMembers([owner.sub], "review");
}
