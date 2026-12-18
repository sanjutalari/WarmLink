import { QueryCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { db, get, TableName, custody } from "./store.mjs";
import { check } from "./shift.mjs";
import {
  newTeam,
  apply,
  boardView,
  catalog,
  refresh,
  reviewRoutes,
  accessFor,
} from "./network.mjs";
import { notify, traffic } from "./services.mjs";
import { networkAdvice } from "./advisor.mjs";
import { audit } from "./ledger.mjs";
import { alertMembers, rows } from "./alerts.mjs";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
function decision(s) {
  const t = s.trips.find((t) => t.proposal && t.guideReason);
  return audit(
    "Guide",
    "reroute",
    s.log[0].event + ". " + (t?.guideReason || ""),
    s.name,
    { team: s.id, trip: t?.id || "", subject: t?.owner || "", agent: true },
  );
}
async function fanout(s, old, a, generated) {
  if (!process.env.WL_TABLE) return;
  try {
    const t =
      s.trips.find((t) => t.id === a.trip) ||
      old?.trips.find((t) => t.id === a.trip);
    const proposed = s.trips.find((x) => x.proposal && x.guideReason);
    const actions = [];
    if (generated || a.type === "propose")
      actions.push(
        alertMembers([generated ? proposed?.owner : t?.owner], "route"),
      );
    if (a.type === "member") actions.push(alertMembers([a.sub], "assignment"));
    if (a.type === "arrive")
      actions.push(
        alertMembers(
          s.members
            .filter((m) => m.site === t?.stops[0]?.site && m.site)
            .map((m) => m.sub),
          "arrival",
        ),
      );
    if (a.type === "receipt") actions.push(alertMembers([t?.owner], "receipt"));
    if (a.type === "offer")
      actions.push(
        alertMembers(
          s.members.filter((m) => m.role.startsWith("v:")).map((m) => m.sub),
          "pickup",
        ),
      );
    if (
      generated ||
      ["receipt", "decision", "request", "back"].includes(a.type)
    ) {
      const coords = (await rows("MEMBERS"))
        .filter((m) => m.role === "co")
        .map((m) => m.sub);
      actions.push(
        alertMembers(coords, generated ? "reviewRoute" : "dispatch"),
      );
    }
    await Promise.allSettled(actions);
  } catch {
    console.warn("Dispatch notice unavailable");
  }
}
const examples = {
  co: "co",
  lead: "lead",
  maya: "v:maya",
  dev: "v:dev",
  s0: "s0",
  s1: "s1",
  donor: "donor",
};
const mock = (sub) => ({ role: examples[sub], sub, status: "approved" });
function example() {
  let s = newTeam("South Delhi Relief");
  const step = (type, data, sub = "co") => {
    s = apply(s, mock(sub), { ...data, type });
  };
  step("depot", {
    name: "Campus depot",
    address: "Example pickup desk",
    public: true,
    point: [77.21, 28.56],
  });
  step("depot", {
    name: "East depot",
    address: "Example east gate",
    public: true,
    point: [77.24, 28.56],
  });
  step("site", { name: "Park shelter", point: [77.2, 28.55] });
  step("site", { name: "Station shelter", point: [77.22, 28.57] });
  for (const sub of ["maya", "dev", "lead", "s0", "s1"])
    step("member", {
      member: mock(sub),
      site: s.sites[sub === "s1" ? 1 : 0].id,
    });
  for (const [i, item] of ["blankets", "water bottles"].entries()) {
    step("intake", { depot: s.depots[i].id, item, q: 50 }, "lead");
    step("request", {
      site: s.sites[i].id,
      item,
      q: 70,
      until: Date.now() + 86400000,
    });
    step("offer", { depot: s.depots[i].id, item, q: 25 });
  }
  return s;
}
async function teams(pk) {
  let cursor,
    rows = [];
  do {
    const page = await db.send(
      new QueryCommand({
        TableName,
        KeyConditionExpression: "pk=:key",
        ExpressionAttributeValues: { ":key": pk },
        ExclusiveStartKey: cursor,
        ConsistentRead: true,
      }),
    );
    rows.push(...page.Items.map((x) => refresh(x.s)));
    cursor = page.LastEvaluatedKey;
  } while (cursor);
  return rows;
}
const guard = (m) => ({
  ConditionCheck: {
    TableName,
    Key: { pk: "MEMBERS", sk: m.sub },
    ConditionExpression: "#role=:role AND #st=:ok",
    ExpressionAttributeNames: { "#role": "role", "#st": "status" },
    ExpressionAttributeValues: { ":role": m.role, ":ok": "approved" },
  },
});
export async function monitor() {
  const rows = await teams("NETWORK");
  let changes = 0;
  for (const s of rows) {
    const v = s.v;
    if (!reviewRoutes(s)) continue;
    try {
      await db.send(
        new TransactWriteCommand({
          TransactItems: [
            decision(s),
            {
              Put: {
                TableName,
                Item: { pk: "NETWORK", sk: s.id, s, review: s.log[0].event },
                ConditionExpression: "#s.#v=:v",
                ExpressionAttributeNames: { "#s": "s", "#v": "v" },
                ExpressionAttributeValues: { ":v": v },
              },
            },
          ],
        }),
      );
      changes++;
      await fanout(s, null, {}, true);
    } catch (err) {
      if (err.name !== "TransactionCanceledException") throw err;
    }
  }
  console.info("Guide review complete", rows.length, changes);
  await db.send(
    new PutCommand({
      TableName,
      Item: {
        pk: "CONFIG",
        sk: "LAST_CHECK",
        at: Date.now(),
        teams: rows.length,
        changes,
      },
    }),
  );
  return { checked: rows.length, changes };
}
export async function dispatch(identity, a) {
  const demo = !!a.demo;
  let pk = "NETWORK",
    m;
  if (demo) {
    check(
      typeof a.demo === "string" &&
        /^[a-f0-9-]{36}$/.test(a.demo) &&
        Object.hasOwn(examples, a.as),
      "Invalid example.",
    );
    check((await get(a.demo, "STATE"))?.s, "Open a new demo.", 404);
    pk = "DEMO#" + a.demo;
    m = mock(a.as);
  } else if (a.type !== "catalog") {
    m = await get("MEMBERS", identity?.sub);
    check(m?.status === "approved", "Team access required.", 403);
    check(m.role !== "audit", "Use the read-only admin dashboard.", 403);
  }
  if (a.type === "catalog")
    return (await teams(pk))
      .map((s) => catalog(s))
      .filter((s) => s.depots.length && s.needs.length);
  if (a.type === "boards") {
    const rows = await teams(pk);
    if (demo && !rows.length) {
      let s = example();
      s.id = "sample";
      try {
        await put(s);
      } catch (e) {
        if (e.status !== 409) throw e;
        s = (await get(pk, "sample")).s;
      }
      rows.push(s);
    }
    const boards = rows.map((s) => boardView(s, m)).filter(Boolean);
    for (const board of boards) board.advice = networkAdvice(board);
    return {
      boards,
      role: m.role,
      traffic: !demo && process.env.WL_TRAFFIC === "on",
      sms: !demo && !!process.env.WL_SMS_PREFIX,
    };
  }
  async function put(s, old, member, generated = false) {
    const carrier = (state) =>
      state?.trips.find(
        (t) =>
          t.id === a.trip &&
          ["moving", "arrived", "returning"].includes(t.status),
      )?.owner || null;
    const Item = {
      pk,
      sk: s.id,
      review: networkAdvice(boardView(s, { role: "co", sub: "system" })).title,
      s,
      ...(demo ? { expiresAt: Math.floor(Date.now() / 1000) + 259200 } : {}),
    };
    const condition = old
      ? {
          ConditionExpression: "#s.#v=:v",
          ExpressionAttributeNames: { "#s": "s", "#v": "v" },
          ExpressionAttributeValues: { ":v": old.v },
        }
      : { ConditionExpression: "attribute_not_exists(pk)" };
    try {
      await db.send(
        new TransactWriteCommand({
          TransactItems: [
            ...(demo
              ? []
              : [
                  ...custody(carrier(old), carrier(s), s.id + "#" + a.trip),
                  guard(m),
                  audit(
                    m.sub,
                    a.type,
                    s.log[generated ? 1 : 0]?.event || "Team created",
                    s.name,
                    {
                      team: s.id,
                      trip:
                        typeof a.trip === "string" ? a.trip.slice(0, 40) : "",
                      subject: member?.sub || "",
                      version: s.v,
                      review: Item.review,
                    },
                  ),
                  ...(generated ? [decision(s)] : []),
                  ...(member ? [guard(member)] : []),
                ]),
            { Put: { TableName, Item, ...condition } },
          ],
        }),
      );
    } catch (e) {
      if (e.name === "TransactionCanceledException")
        check(
          false,
          "Team changed. Review the refreshed list and try again.",
          409,
        );
      throw e;
    }
  }
  if (a.type === "createTeam") {
    check(m.role === "co", "Coordinator required.", 403);
    const s = newTeam(a.name);
    await put(s);
    return { id: s.id, message: "Team created." };
  }
  check(
    typeof a.team === "string" && a.team.length <= 36 && a.team,
    "Choose a team.",
  );
  const old = (await get(pk, a.team))?.s;
  check(old && accessFor(old, m), "Team unavailable.", 403);
  if (a.type === "traffic") {
    check(
      !demo && process.env.WL_TRAFFIC === "on",
      "Live traffic is disabled.",
      403,
    );
    const t = refresh(old).trips.find(
      (t) => t.id === a.trip && t.owner === m.sub,
    );
    check(
      t && m.role === "v:" + m.sub,
      "Only your own route is available.",
      403,
    );
    const dest = ["claimed", "returning"].includes(t.status)
      ? old.depots.find((z) => z.id === t.depot)
      : old.sites.find((z) => z.id === t.stops[0]?.site);
    check(dest && dest.id === a.destination, "Refresh your destination.", 409);
    return traffic(a.origin, dest.point);
  }
  check(old.v === a.v, "Team changed. Review the refreshed list.", 409);
  let member;
  if (a.type === "member") {
    check(
      m.role === "co" && typeof a.sub === "string" && a.sub && m.sub !== a.sub,
      "Choose a team member.",
      403,
    );
    member = demo ? mock(a.sub) : await get("MEMBERS", a.sub);
    check(member?.status === "approved", "Approve the member first.");
  }
  const s = apply(old, m, { ...a, member });
  const generated = reviewRoutes(s);
  await put(s, old, member, generated);
  if (!demo) await fanout(s, old, a, generated);
  const alert =
    a.type === "propose" && !demo
      ? await notify(s.trips.find((t) => t.id === a.trip).owner)
      : "";
  return { message: [s.log[0].event, alert].filter(Boolean).join(" · ") };
}
