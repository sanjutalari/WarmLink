import { randomUUID } from "node:crypto";
export function audit(actor, kind, event, scope = "Workspace", details = {}) {
  const at = Date.now();
  return {
    Put: {
      TableName:
        process.env.WL_TABLE ||
        (process.env.WL_TEST === "1" ? "WarmLinkTests" : "WarmLinkLocal"),
      Item: {
        pk: "AUDIT",
        sk: at + "#" + randomUUID(),
        at,
        actor,
        kind,
        event: String(event).slice(0, 400),
        scope,
        ...details,
      },
      ConditionExpression: "attribute_not_exists(pk)",
    },
  };
}
