import { TransactWriteCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { get, db, TableName } from "./store.mjs";
import { check } from "./shift.mjs";
import { audit } from "./ledger.mjs";
import { rows, subscription } from "./alerts.mjs";
import { access } from "./team.mjs";
import { enrollPhone } from "./android.mjs";
export const isOwner = (m) =>
  !!m?.owner &&
  m.email === process.env.WL_COORDINATOR?.toLowerCase() &&
  m.role === "co" &&
  m.status === "approved";
export async function control(identity, a) {
  const m = await get("MEMBERS", identity.sub);
  check(
    m?.status === "approved" && identity.email === m.email,
    "Approved account required.",
    403,
  );
  if (a.type === "androidOn") return enrollPhone(m,a,await rows("ANDROID#" + m.sub));
  if (a.type.startsWith("push")) return subscription(m, a);
  const owner = isOwner(m);
  if (a.type === "asked") {
    const topic = [
      "route",
      "history",
      "verify",
      "count",
      "members",
      "plan",
      "pickup",
      "receipt",
      "donate",
      "help",
    ].includes(a.topic)
      ? a.topic
      : "help";
    await db.send(
      new PutCommand({
        ...audit(m.sub, "conversation", "Asked Guide about " + topic, "Guide", {
          agent: true,
        }).Put,
      }),
    );
    return { ok: true };
  }
  check(owner || m.role === "audit", "Administrator required.", 403);
  if (a.type === "history") {
    check(
      typeof a.before === "string" && /^\d{13}#[a-f0-9-]{36}$/.test(a.before),
      "Choose a page.",
    );
    return rows("AUDIT", 60, a.before);
  }
  if (a.type === "overview") {
    const [members, log, teams, invites, current] = await Promise.all([
      rows("MEMBERS"),
      rows("AUDIT", 60),
      rows("NETWORK"),
      owner ? rows("INVITE") : [],
      get("TEAM", "CURRENT"),
    ]);
    const shift = current ? (await get(current.id, "STATE"))?.s : null;
    return {
      owner,
      check: await get("CONFIG", "LAST_CHECK"),
      members: members.map(
        ({
          email,
          sub,
          status,
          role,
          requested,
          owner,
          inactive,
          lastLoginAt,
        }) => ({
          inactive,
          lastLoginAt,
          email,
          sub,
          status,
          role,
          requested,
          owner,
        }),
      ),
      log,
      invites: invites
        .filter((x) => x.expiresAt > Date.now() / 1000)
        .map(({ sk, role }) => ({ email: sk, role })),
      teams: teams.map(({ s }) => ({
        id: s.id,
        name: s.name,
        stock: s.stock.map(({ item, delivered, free }) => ({
          item,
          delivered,
          free,
        })),
        trips: s.trips.map((t) => ({
          id: t.id,
          owner: t.owner,
          item: t.item,
          q: t.q,
          status: t.status,
          site: s.sites.find((z) => z.id === t.stops[0]?.site)?.name,
          proposal: !!t.proposal,
        })),
      })),
      shift: shift
        ? {
            status: shift.closed ? "Closed" : "Open",
            received: shift.received,
            stock: shift.stock,
          }
        : null,
    };
  }
  check(owner, "Only the owner can add members or grant access.", 403);
  const email = String(a.email || "")
    .trim()
    .toLowerCase();
  check(
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
      email.length <= 254 &&
      email !== m.email,
    "Enter another person’s email.",
  );
  check(
    a.type === "cancel" ||
      (a.type === "invite" && [...access, "audit"].includes(a.role)),
    "Choose a valid role.",
  );
  const cancel = a.type === "cancel";
  if (!cancel)
    check(
      !(await rows("MEMBERS")).some((x) => x.email === email),
      "Already registered. Review that member instead.",
    );
  await db.send(
    new TransactWriteCommand({
      TransactItems: [
        {
          ConditionCheck: {
            TableName,
            Key: { pk: "MEMBERS", sk: m.sub },
            ConditionExpression: "#o=:yes AND email=:email",
            ExpressionAttributeNames: { "#o": "owner" },
            ExpressionAttributeValues: { ":yes": true, ":email": m.email },
          },
        },
        {
          Put: {
            TableName,
            Item: {
              pk: "INVITE",
              sk: email,
              role: cancel ? "cancelled" : a.role,
              expiresAt: cancel ? 1 : Math.floor(Date.now() / 1000) + 604800,
              by: m.sub,
            },
          },
        },
        audit(
          m.sub,
          "membership",
          cancel
            ? "Cancelled invitation for " + email
            : "Preapproved " + email + " as " + a.role,
          "Membership",
        ),
      ],
    }),
  );
  return { ok: true };
}
