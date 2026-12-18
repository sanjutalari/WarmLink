import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { db, get, TableName } from "./store.mjs";
import { newTeam, apply, reviewRoutes } from "./network.mjs";
import { check } from "./shift.mjs";

// Synthetic shared rehearsal only. All roles are selectable, no user records involved.
const user = (sub) => ({
  sub,
  role: ["maya", "dev"].includes(sub) ? "v:" + sub : sub,
});
const item = "blankets";
const loads = { maya: 40, dev: 60 };
function step(s, sub, type, data = {}) {
  return apply(s, user(sub), { ...data, type });
}
export function startRoom() {
  let s = newTeam("Delhi winter relay");
  s = step(s, "co", "depot", {
    name: "Campus depot",
    address: "Sample pickup",
    point: [77.21, 28.56],
  });
  for (const [name, point] of [
    ["Park shelter", [77.2, 28.55]],
    ["Station shelter", [77.22, 28.57]],
  ])
    s = step(s, "co", "site", { name, point });
  for (const sub of ["lead", "maya", "dev", "s0", "s1"])
    s = step(s, "co", "member", {
      member: user(sub),
      site: s.sites[sub === "s1" ? 1 : 0].id,
    });
  s = step(s, "lead", "intake", { q: 100, depot: s.depots[0].id, item });
  for (const i of [0, 1])
    s = step(s, "s" + i, "request", {
      site: s.sites[i].id,
      item,
      q: i ? 40 : 100,
      until: Date.now() + 3 * 86400000,
    });
  s.log = [{ event: "100 blankets inspected at Campus depot", at: Date.now() }];
  return s;
}
export function move(s, a) {
  const { as, type } = a;
  const trip = () => s.trips.find((t) => t.owner === as);
  const allowed = (b) =>
    check(b, "This step is unavailable for the current role or stage.", 409);
  const bothMoving =
    s.trips.length === 2 && s.trips.every((t) => t.status === "moving");
  let event;
  if (type === "dispatch") {
    allowed(as === "co" && !s.sent);
    for (const [name, q] of Object.entries(loads)) {
      s = step(s, "co", "offer", {
        item,
        q,
        depot: s.depots[0].id,
        preferred: s.requests[0].id,
      });
      s.trips.at(-1).assigned = name;
    }
    s.sent = true;
    event = "Coordinator assigned 40 to Maya and 60 to Dev";
  } else if (type === "collect") {
    const t = s.trips.find((t) => t.assigned === as);
    allowed(t?.status === "open" && Object.hasOwn(loads, as));
    s = step(s, as, "claim", { trip: t.id, capacity: loads[as] });
    s = step(s, "lead", "pickup", { trip: t.id, q: t.q, code: trip().code });
    event =
      (as === "maya" ? "Maya" : "Dev") + " collected " + t.q + " blankets";
  } else if (type === "update") {
    allowed(as === "staff" && bothMoving && !s.partner);
    s = step(s, "s0", "request", {
      site: s.sites[0].id,
      item,
      q: 60,
      until: s.requests[0].until,
    });
    s.partner = true;
    for (const staff of ["s0", "s1"]) s = step(s, staff, "deskCode");
    event = "Park confirmed 40 from a partner. Remaining need fell to 60";
  } else if (type === "retry") {
    allowed(as === "co" && s.trips.some((t) => t.declined));
    s = structuredClone(s);
    delete s.trips.find((t) => t.declined).declined;
    s.v++;
    event = "Coordinator requested another review";
  } else if (type === "accept" || type === "decline") {
    allowed(trip()?.proposal);
    s = step(s, as, "decision", { trip: trip().id, accept: type === "accept" });
    if (type === "accept") s.redirected = true;
    event = s.redirected
      ? "Maya accepted Station shelter · 40 blankets"
      : "Maya declined. Coordinator review required";
  } else if (type === "scan") {
    allowed(s.redirected && trip()?.status === "moving");
    s = step(s, as, "arrive", { trip: trip().id, code: a.code });
    event =
      (as === "maya" ? "Station" : "Park") +
      " QR verified · awaiting physical count";
  } else if (type === "receipt") {
    const t = s.trips.find((t) => t.owner === a.carrier);
    allowed(as === "staff" && t?.status === "arrived" && t.verified);
    check(a.q === t.q, "Recount the blankets before confirming the full load.");
    const i = s.sites.findIndex((x) => x.id === t.stops[0].site);
    s = step(s, "s" + i, "receipt", { trip: t.id, q: a.q });
    event = s.sites[i].name + " received " + a.q + " blankets";
  } else check(false, "Unknown exercise.");
  s.timeline = [
    { event, at: Date.now() },
    ...(s.timeline || [s.log.at(-1)]),
  ].slice(0, 14);
  if (reviewRoutes(s)) s.timeline.unshift(s.log[0]);
  return s;
}
export function view(s, as) {
  return {
    id: s.id,
    v: s.v,
    log: s.timeline || s.log,
    sent: !!s.sent,
    partner: !!s.partner,
    redirected: !!s.redirected,
    delivered: s.stock[0].delivered,
    origin: s.depots[0].point,
    sites: s.sites.map(({ name, id, point, deskCode }, i) => ({
      name,
      point,
      received: s.requests[i].received,
      target: s.requests[i].target,
      inbound: s.trips
        .filter((t) => t.stops[0].site === id)
        .reduce((q, t) => q + t.q, 0),
      ...(as === "staff" && s.redirected && deskCode ? { code: deskCode } : {}),
    })),
    trips: s.trips.map((t) => ({
      name: t.assigned,
      q: t.q,
      status: t.status,
      site: s.sites.findIndex((x) => x.id === t.stops[0].site),
      declined: !!t.declined,
      reason: t.guideReason,
    })),
  };
}
export async function relay(a, retries = 2) {
  check(["co", "staff", "maya", "dev"].includes(a?.as), "Select a role.");
  const init = a.type === "new";
  check(
    init || (typeof a.room === "string" && /^[a-f0-9-]{36}$/.test(a.room)),
    "Invalid room.",
  );
  const now = Math.floor(Date.now() / 1000);
  const old = init ? null : await get("RELAY#" + a.room, "ROOM");
  check(
    init || old?.expiresAt > now,
    "Rehearsal expired. Start another room.",
    404,
  );
  if (a.type === "read") return view(old.s, a.as);
  if (a.type === "proof") {
    const check = await get("CONFIG", "LAST_CHECK");
    return {
      hosted: !!process.env.AWS_LAMBDA_FUNCTION_NAME,
      region: process.env.AWS_REGION || null,
      version: old.s.v,
      received: old.s.stock[0].delivered,
      checkedAt: check?.at || null,
    };
  }
  // Each independent transition checks its own carrier and stage and consumes a
  // single load or ticket. Re-evaluate against fresh data after a peer writes.
  const independent = ["collect", "scan", "receipt"].includes(a.type);
  check(
    init ||
      old.s.v === a.v ||
      (independent && Number.isSafeInteger(a.v) && a.v < old.s.v),
    "The room changed. Check the latest step.",
    409,
  );
  const s = init ? startRoom() : move(old.s, a);
  const guard = init
    ? { ConditionExpression: "attribute_not_exists(pk)" }
    : {
        ConditionExpression: "#s.#v=:v",
        ExpressionAttributeNames: { "#s": "s", "#v": "v" },
        ExpressionAttributeValues: { ":v": old.s.v },
      };
  try {
    await db.send(
      new PutCommand({
        TableName,
        Item: {
          pk: "RELAY#" + s.id,
          sk: "ROOM",
          expiresAt: old?.expiresAt || now + 259200,
          s,
        },
        ...guard,
      }),
    );
  } catch (e) {
    if (
      e.name === "ConditionalCheckFailedException" &&
      independent &&
      retries > 0
    )
      return relay(a, retries - 1);
    if (e.name === "ConditionalCheckFailedException")
      check(false, "Another player acted. Retry your step.", 409);
    throw e;
  }
  return view(s, a.as);
}
