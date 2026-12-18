import { TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { db, get, TableName } from "./store.mjs";
import { audit } from "./ledger.mjs";
import { notifyOwner } from "./alerts.mjs";
import { check } from "./shift.mjs";
export const reviewAfter = 90 * 86400000;
// A verified login is the clock. Cognito sessions last at most one hour.
// Preserve assignment/custody while an inactive member waits for reapproval.
export async function recordLogin(member, now = Date.now()) {
  for (let retry = 0; retry < 3; retry++) {
    const m = retry ? await get("MEMBERS", member.sub) : member;
    check(m && m.email === member.email, "Refresh your membership.", 403);
    const last = Math.max(
      m.lastLoginAt || 0,
      m.reviewedAt || 0,
      m.createdAt || 0,
    );
    const pause =
      !m.owner &&
      m.status === "approved" &&
      last > 0 &&
      now - last >= reviewAfter;
    const next = { ...m, lastLoginAt: Math.max(m.lastLoginAt || 0, now) };
    if (pause) {
      next.requested = m.role.startsWith("v:") ? "vol" : m.role;
      next.status = "pending";
      next.inactive = true;
    }
    const values = { ":r": m.role, ":s": m.status };
    const conditions = ["#role=:r", "#status=:s"];
    for (const k of ["reviewedAt", "lastLoginAt"]) {
      if (m[k] === undefined)
        conditions.push("attribute_not_exists(" + k + ")");
      else {
        conditions.push(k + "=:" + k);
        values[":" + k] = m[k];
      }
    }
    try {
      await db.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Put: {
                TableName,
                Item: next,
                ConditionExpression: conditions.join(" AND "),
                ExpressionAttributeNames: {
                  "#role": "role",
                  "#status": "status",
                },
                ExpressionAttributeValues: values,
              },
            },
            audit(m.sub, "session", "Signed in", "Account"),
            ...(pause
              ? [
                  audit(
                    "Guide",
                    "membership",
                    "Review due after 90 days without sign-in",
                    "Membership",
                    { subject: m.sub, agent: true },
                  ),
                ]
              : []),
          ],
        }),
      );
    } catch (e) {
      if (e.name === "TransactionCanceledException" && retry < 2) continue;
      throw e;
    }
    if (pause)
      await notifyOwner().catch(() =>
        console.warn("Review notice unavailable"),
      );
    return next;
  }
}
