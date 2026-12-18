import {
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";
import { db, TableName, get, read, write } from "./store.mjs";
import { check, seed } from "./shift.mjs";
import { randomUUID } from "node:crypto";
import { audit } from "./ledger.mjs";
import { notifyOwner, alertMembers } from "./alerts.mjs";
export const access = ["co", "lead", "vol", "s0", "s1", "s2", "donor"];
function exposed(m) {
  return {
    sub: m.sub,
    email: m.email,
    role: m.role,
    requested: m.requested,
    status: m.status,
    owner: m.owner,
    inactive: !!m.inactive,
    lastLoginAt: m.lastLoginAt,
  };
}
export async function enroll(identity, requested) {
  const { email, sub } = identity,
    owner = email === process.env.WL_COORDINATOR?.trim().toLowerCase();
  const governed = process.env.WL_GOVERNED === "on";
  const existing = await get("MEMBERS", sub);
  if (existing && (!owner || existing.owner)) return exposed(existing);
  const invitation = governed && !owner ? await get("INVITE", email) : null;
  const invited =
    invitation?.expiresAt > Date.now() / 1000 &&
    [...access, "audit"].includes(invitation.role);
  check(
    owner || invited || access.includes(requested),
    "Choose your team role.",
  );
  const accepted = owner
    ? "co"
    : invited
      ? invitation.role
      : !governed && requested === "donor"
        ? "donor"
        : null;
  const account = {
    pk: "MEMBERS",
    sk: sub,
    sub,
    email,
    owner,
    createdAt: Date.now(),
    requested: accepted || requested,
    status: accepted ? "approved" : "pending",
    role: accepted === "vol" ? "v:" + sub : accepted || "pending",
  };
  try {
    await db.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName,
              Item: account,
              ConditionExpression: existing
                ? "email=:e AND #r=:r"
                : "attribute_not_exists(pk)",
              ...(existing
                ? {
                    ExpressionAttributeNames: { "#r": "role" },
                    ExpressionAttributeValues: {
                      ":e": email,
                      ":r": existing.role,
                    },
                  }
                : {}),
            },
          },
          ...(owner && governed
            ? [
                {
                  Put: {
                    TableName,
                    Item: { pk: "CONFIG", sk: "OWNER", sub },
                    ConditionExpression: "attribute_not_exists(pk) OR #s=:s",
                    ExpressionAttributeNames: { "#s": "sub" },
                    ExpressionAttributeValues: { ":s": sub },
                  },
                },
              ]
            : []),
          ...(invited
            ? [
                {
                  Put: {
                    TableName,
                    Item: { ...invitation, expiresAt: 1 },
                    ConditionExpression: "#r=:r AND expiresAt=:t",
                    ExpressionAttributeNames: { "#r": "role" },
                    ExpressionAttributeValues: {
                      ":r": invitation.role,
                      ":t": invitation.expiresAt,
                    },
                  },
                },
              ]
            : []),
          audit(
            sub,
            "membership",
            accepted ? "Activated " + accepted : "Requested " + requested,
            "Membership",
          ),
        ],
      }),
    );
    if (owner)
      await notifyOwner(true).catch(() =>
        console.warn("Owner activation notice unavailable"),
      );
    else if (!accepted)
      await notifyOwner().catch(() => console.warn("Owner alert unavailable"));
  } catch (e) {
    if (
      e.name !== "TransactionCanceledException" ||
      !(await get("MEMBERS", sub))
    )
      throw e;
  }
  return exposed(await get("MEMBERS", sub));
}
export async function activeShift(prev) {
  const date = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  const pk = "TEAM#" + randomUUID();
  const s = { ...seed("empty"), date, team: true, kind: "team" };
  s.log[0] = {
    text: "Team shift opened",
    who: "WarmLink",
    at:
      new Date(Date.now() + 19800000).getUTCHours() * 60 +
      new Date(Date.now() + 19800000).getUTCMinutes(),
  };
  const put = (Item, extra = {}) => ({ Put: { TableName, Item, ...extra } });
  try {
    await db.send(
      new TransactWriteCommand({
        TransactItems: [
          put(
            { pk: "TEAM", sk: "CURRENT", id: pk },
            prev
              ? {
                  ConditionExpression: "id=:prev",
                  ExpressionAttributeValues: { ":prev": prev },
                }
              : { ConditionExpression: "attribute_not_exists(pk)" },
          ),
          put(
            { pk, sk: "STATE", s },
            { ConditionExpression: "attribute_not_exists(pk)" },
          ),
          ...(prev
            ? [
                {
                  ConditionCheck: {
                    TableName,
                    Key: { pk: prev, sk: "STATE" },
                    ConditionExpression: "#s.#closed=:yes",
                    ExpressionAttributeNames: {
                      "#s": "s",
                      "#closed": "closed",
                    },
                    ExpressionAttributeValues: { ":yes": true },
                  },
                },
              ]
            : []),
        ],
      }),
    );
  } catch (e) {
    if (e.name !== "TransactionCanceledException") throw e;
    if (prev)
      check(false, "Close your current shift before starting another.", 409);
  }
  return (await get("TEAM", "CURRENT")).id;
}
export async function team(identity, a) {
  const m = await get("MEMBERS", identity.sub);
  check(m?.status === "approved", "Access is waiting for approval.", 403);
  check(
    !["donor", "audit"].includes(m.role),
    "This role cannot access the shift.",
    403,
  );
  const co = m.role === "co";
  if (a?.type === "members") {
    check(co, "Coordinator access required.", 403);
    const items = [];
    let key;
    do {
      const page = await db.send(
        new QueryCommand({
          TableName,
          KeyConditionExpression: "pk=:m",
          ExpressionAttributeValues: { ":m": "MEMBERS" },
          ConsistentRead: true,
          ExclusiveStartKey: key,
        }),
      );
      items.push(...page.Items.map(exposed));
      key = page.LastEvaluatedKey;
    } while (key);
    return items
      .filter(
        (x) =>
          m.owner ||
          process.env.WL_GOVERNED !== "on" ||
          (x.status === "approved" &&
            !["audit", "donor", "co"].includes(x.role)),
      )
      .sort(
        (x, y) =>
          Number(y.status === "pending") - Number(x.status === "pending"),
      );
  }
  if (a?.type === "review") {
    check(
      co &&
        a.sub !== identity.sub &&
        (process.env.WL_GOVERNED !== "on" ||
          (m.owner &&
            m.email === process.env.WL_COORDINATOR &&
            identity.email === m.email)),
      "Owner approval required.",
      403,
    );
    const target = await get("MEMBERS", a.sub);
    check(
      target && !target.owner && target.email !== process.env.WL_COORDINATOR,
      "Member unavailable.",
      403,
    );
    check(
      (access.includes(a.role) || (a.role === "audit" && m.owner)) &&
        ["approved", "denied"].includes(a.status),
      "Invalid assignment.",
    );
    const role =
      a.status === "approved"
        ? a.role === "vol"
          ? "v:" + target.sub
          : a.role
        : "denied";
    const checks = [
      {
        ConditionCheck: {
          TableName,
          Key: { pk: "MEMBERS", sk: m.sub },
          ConditionExpression: "#r=:co",
          ExpressionAttributeNames: { "#r": "role" },
          ExpressionAttributeValues: { ":co": "co" },
        },
      },
    ];
    if (target.role.startsWith("v:") && target.role !== role) {
      checks.push({
        ConditionCheck: {
          TableName,
          Key: { pk: "CUSTODY", sk: target.sub },
          ConditionExpression: "attribute_not_exists(pk) OR assignment=:free",
          ExpressionAttributeValues: { ":free": "free" },
        },
      });
      const id = (await get("TEAM", "CURRENT"))?.id;
      if (id)
        checks.push({
          ConditionCheck: {
            TableName,
            Key: { pk: id, sk: "STATE" },
            ConditionExpression:
              "attribute_not_exists(#s.#run.#owner) OR #s.#run.#owner <> :sub OR #s.#run.#expires <= :now",
            ExpressionAttributeNames: {
              "#s": "s",
              "#run": "run",
              "#owner": "owner",
              "#expires": "expires",
            },
            ExpressionAttributeValues: {
              ":sub": target.role,
              ":now": Date.now(),
            },
          },
        });
    }
    try {
      await db.send(
        new TransactWriteCommand({
          TransactItems: [
            ...checks,
            audit(
              m.sub,
              "membership",
              a.status === "approved" ? "Granted " + a.role : "Removed access",
              "Membership",
              { subject: target.sub },
            ),
            {
              Put: {
                TableName,
                Item: {
                  ...target,
                  status: a.status,
                  role,
                  reviewer: m.sub,
                  inactive: false,
                  requested:
                    a.status === "approved" ? a.role : target.requested,
                  reviewedAt: Date.now(),
                },
                ConditionExpression:
                  "#r=:old AND #status=:status AND " +
                  (target.lastLoginAt
                    ? "lastLoginAt=:last"
                    : "attribute_not_exists(lastLoginAt)"),
                ExpressionAttributeNames: { "#r": "role", "#status": "status" },
                ExpressionAttributeValues: {
                  ":old": target.role,
                  ":status": target.status,
                  ...(target.lastLoginAt
                    ? { ":last": target.lastLoginAt }
                    : {}),
                },
              },
            },
          ],
        }),
      );
    } catch (e) {
      if (e.name === "TransactionCanceledException")
        check(
          false,
          "Refresh membership and finish any active pickup first.",
          409,
        );
      throw e;
    }
    await alertMembers([target.sub], "access");
    return { ok: true };
  }
  const id = (await get("TEAM", "CURRENT"))?.id || (await activeShift());
  if (!a) return { ...(await read(id, m.role)), id, sessionRole: m.role };
  check(a.id === id, "Shift changed. Refresh the current shift.", 409);
  if (a.type === "reopen") {
    check(co, "Only a coordinator may start a shift.", 403);
    return { id: await activeShift(id) };
  }
  return write(id, m.role, a, m);
}
