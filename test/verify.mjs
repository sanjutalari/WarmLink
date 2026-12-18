import assert from "node:assert/strict";
const base =
  "http://127.0.0.1:" + (Number(process.env.WL_LOCAL_PORT) || 4188) + "/api";
let id;
async function call(role, a, expect) {
  const r = await fetch(
    base + "?id=" + id + "&role=" + role,
    a
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(a),
        }
      : {},
  );
  const j = await r.json();
  if (expect) assert.equal(r.status, expect, JSON.stringify(j));
  return { status: r.status, ...j };
}
for (let i = 0; i < 20; i++) {
  id = (await call("co", { type: "new", kind: "ready" }, 200)).id;
  const results = await Promise.all(
    ["maya", "dev"].map((role) =>
      call(role, {
        type: "claim",
        v: 0,
        op: crypto.randomUUID(),
        capacity: 100,
      }),
    ),
  );
  assert.deepEqual(results.map((x) => x.status).sort(), [200, 409]);
  const s = await call("co");
  assert.equal(s.reserved, 100);
  assert.equal(s.v, 1);
}
console.log(
  "20/20 DynamoDB Local contention tests passed. One owner in every pair.",
);
for (const short of [0, 2]) {
  id = (await call("co", { type: "new", kind: "change" })).id;
  let v = 0;
  async function send(role, type, data = {}) {
    const a = { type, op: crypto.randomUUID(), v, ...data };
    const r = await call(role, a, 200);
    v = r.v;
    if (type === "receipt") assert.deepEqual(await call(role, a, 200), r);
  }
  await send("co", "propose");
  await send("maya", "decision", { accept: true });
  for (let i = 0; i < 3; i++) {
    await send("maya", "arrive");
    await call(
      "dev",
      { type: "receipt", q: 1, v, op: crypto.randomUUID() },
      403,
    );
    await send("s" + i, "receipt", { q: [20, 40 - short, 40][i] });
  }
  if (short) await send("lead", "return", { q: short, bad: 0 });
  const final = await call("co");
  assert.equal(final.received, 100 - short);
  assert.equal(final.free, short);
  assert.equal(final.carried, 0);
  console.log(
    "Reconciled",
    final.received,
    "received,",
    final.free,
    "returned. Receipt retries and role checks passed.",
  );
}
