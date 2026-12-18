import {
  DynamoDBClient,
  CreateTableCommand,
  DescribeTableCommand,
} from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";
import { createHash, randomUUID } from "node:crypto";
import { check, seed, transition, view, roles } from "./shift.mjs";
import { shiftAdvice } from "./advisor.mjs";
import { audit } from "./ledger.mjs";
export const TableName =
  process.env.WL_TABLE ||
  (process.env.WL_TEST === "1" ? "WarmLinkTests" : "WarmLinkLocal");
const raw = new DynamoDBClient(
  process.env.WL_TABLE
    ? { maxAttempts: 3 }
    : {
        region: "ap-south-1",
        maxAttempts: 2,
        endpoint: "http://127.0.0.1:18273",
        credentials: { accessKeyId: "localdemo", secretAccessKey: "localdemo" },
      },
);
export const db = DynamoDBDocumentClient.from(raw);
export async function init() {
  try {
    await raw.send(new DescribeTableCommand({ TableName }));
  } catch (e) {
    if (e.name !== "ResourceNotFoundException") throw e;
    await raw.send(
      new CreateTableCommand({
        TableName,
        KeySchema: [
          { AttributeName: "pk", KeyType: "HASH" },
          { AttributeName: "sk", KeyType: "RANGE" },
        ],
        AttributeDefinitions: ["pk", "sk"].map((AttributeName) => ({
          AttributeName,
          AttributeType: "S",
        })),
        BillingMode: "PAY_PER_REQUEST",
      }),
    );
  }
}
export const get = async (pk, sk) =>
  (
    await db.send(
      new GetCommand({ TableName, Key: { pk, sk }, ConsistentRead: true }),
    )
  ).Item;
export async function create(kind) {
  const pk = randomUUID(),
    s = seed(kind);
  await db.send(
    new PutCommand({
      TableName,
      Item: {
        pk,
        sk: "STATE",
        s,
        expiresAt: Math.floor(Date.now() / 1000) + 86400 * 3,
      },
      ConditionExpression: "attribute_not_exists(pk)",
    }),
  );
  return pk;
}
export async function read(pk, role) {
  check(
    Object.hasOwn(roles, role) || /^v:[a-f0-9-]{36}$/.test(role),
    "Unknown role",
  );
  const item = await get(pk, "STATE");
  check(item, "Shift unavailable. Open a new scenario.", 404);
  const snapshot = view(fresh(item.s), role);
  return { ...snapshot, advice: shiftAdvice(snapshot, role) };
}
function fresh(s) {
  if (s?.team) {
    const ist = new Date(Date.now() + 19800000);
    s.at = ist.getUTCHours() * 60 + ist.getUTCMinutes();
    if (s.date !== ist.toISOString().slice(0, 10)) s.at += 1440;
  }
  return s;
}
// One physical load per volunteer, even across workspaces. This lock is
// written atomically with the handover and released on reconciliation.
export function custody(before, after, key) {
  if (before === after) return [];
  const sub = before || after;
  const changes = [
    {
      Put: {
        TableName,
        Item: { pk: "CUSTODY", sk: sub, assignment: after ? key : "free" },
        ConditionExpression: after
          ? "attribute_not_exists(pk) OR assignment=:expected"
          : "assignment=:expected OR attribute_not_exists(pk)",
        ExpressionAttributeValues: { ":expected": after ? "free" : key },
      },
    },
  ];
  if (after)
    changes.push({
      ConditionCheck: {
        TableName,
        Key: { pk: "MEMBERS", sk: sub },
        ConditionExpression: "#r=:expected",
        ExpressionAttributeNames: { "#r": "role" },
        ExpressionAttributeValues: { ":expected": "v:" + sub },
      },
    });
  return changes;
}
export async function write(pk, role, a, member) {
  check(
    typeof a?.op === "string" && /^[a-f0-9-]{36}$/.test(a.op),
    "Missing operation ID",
  );
  const sk = "OP#" + (member?.sub || role) + "#" + a.op,
    hash = createHash("sha256").update(JSON.stringify(a)).digest("hex");
  async function saved() {
    const hit = await get(pk, sk);
    if (!hit) return null;
    check(hash === hit.hash, "Request key already used.", 409);
    return hit.result;
  }
  const hit = await saved();
  if (hit) return hit;
  const old = fresh((await get(pk, "STATE"))?.s);
  if (old?.team)
    check(member && member.role === role, "Team login required", 403);
  check(old, "Unknown shift", 404);
  const conflict =
    a.type === "claim"
      ? "Already taken or changed. Refresh available pickups."
      : "Counts changed. Review again.";
  if (old.v !== a.v) {
    const result = await saved();
    if (result) return result;
    check(false, conflict, 409);
  }
  const s = transition(old, role, a),
    result = { v: s.v, message: s.log[0].text };
  const insert = (sk, data) => ({
    Put: {
      TableName,
      Item: {
        pk,
        sk,
        ...data,
        ...(!member
          ? { expiresAt: Math.floor(Date.now() / 1000) + 86400 * 3 }
          : {}),
      },
      ConditionExpression: "attribute_not_exists(pk)",
    },
  });
  try {
    await db.send(
      new TransactWriteCommand({
        TransactItems: [
          ...(member
            ? custody(
                old.carried ? old.run.owner.slice(2) : null,
                s.carried ? s.run.owner.slice(2) : null,
                pk,
              )
            : []),
          ...(member
            ? [
                {
                  ConditionCheck: {
                    TableName,
                    Key: { pk: "MEMBERS", sk: member.sub },
                    ConditionExpression: "#role=:role AND #status=:approved",
                    ExpressionAttributeNames: {
                      "#role": "role",
                      "#status": "status",
                    },
                    ExpressionAttributeValues: {
                      ":role": role,
                      ":approved": "approved",
                    },
                  },
                },
              ]
            : []),
          {
            Put: {
              TableName,
              Item: {
                pk,
                sk: "STATE",
                s,
                ...(!member
                  ? { expiresAt: Math.floor(Date.now() / 1000) + 86400 * 3 }
                  : {}),
              },
              ConditionExpression: "#s.#v = :old",
              ExpressionAttributeNames: { "#s": "s", "#v": "v" },
              ExpressionAttributeValues: { ":old": old.v },
            },
          },
          insert("EVT#" + String(s.v).padStart(8, "0"), {
            action: a.type,
            review: shiftAdvice(view(s, "co"), "co").title,
            op: a.op,
            event: s.log[0],
            actor: role,
            subject: member?.sub || role,
            version: s.v,
          }),
          insert(sk, { hash, result }),
          ...(member
            ? [
                audit(member.sub, a.type, s.log[0].text, "Team shift", {
                  team: pk,
                  version: s.v,
                  review: shiftAdvice(view(s, "co"), "co").title,
                }),
              ]
            : []),
        ],
      }),
    );
  } catch (e) {
    const savedResult = await saved();
    if (savedResult) return savedResult;
    if (e.name === "TransactionCanceledException") check(false, conflict, 409);
    throw e;
  }
  if (member && a.type === "propose") {
    const { alertMembers } = await import("./alerts.mjs");
    await alertMembers([s.run.owner.slice(2)], "shiftRoute");
    const { notify } = await import("./services.mjs");
    result.message += " · " + (await notify(s.run.owner.slice(2)));
  }
  if (
    member &&
    process.env.WL_TABLE &&
    ["receipt", "arrive", "decision", "offer", "need"].includes(a.type)
  ) {
    try {
      const { alertMembers, rows } = await import("./alerts.mjs");
      const ids = (await rows("MEMBERS"))
        .filter((x) =>
          a.type === "offer"
            ? x.role.startsWith("v:")
            : a.type === "arrive"
              ? /^s[012]$/.test(x.role)
              : x.role === "co",
        )
        .map((x) => x.sub);
      await alertMembers(ids, "shift");
    } catch {
      console.warn("Shift alerts unavailable");
    }
  }
  console.log(
    "DynamoDB TransactWriteItems",
    a.type,
    pk.slice(0, 8),
    "version",
    s.v,
  );
  return result;
}
