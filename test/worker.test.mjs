import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
test("Push worker can notify with no tabs and opens only app pages", async () => {
  const listeners = {},
    captured = [];
  const self = {
    addEventListener: (kind, callback) => (listeners[kind] = callback),
    registration: {
      showNotification: async (title, detail) =>
        captured.push({ title, detail }),
    },
    clients: { openWindow: async (url) => captured.push(url) },
  };
  runInNewContext(readFileSync("public/sw.js", "utf8"), { self });
  let wait;
  const waitUntil = (p) => {
    wait = p;
  };
  for (const kind of [
    "route",
    "access",
    "arrival",
    "receipt",
    "review",
    "dispatch",
    "assignment",
    "test",
  ]) {
    listeners.push({ data: { json: () => ({ kind }) }, waitUntil });
    await wait;
    const { title, detail } = captured.pop();
    assert.match(title, /WarmLink/);
    listeners.notificationclick({
      notification: { data: detail.data, close() {} },
      waitUntil,
    });
    await wait;
    assert.ok(["/", "/#network", "/#admin"].includes(captured.pop()));
  }
  listeners.notificationclick({
    notification: { data: { url: "https://example.com" }, close() {} },
    waitUntil,
  });
  await wait;
  assert.equal(captured.pop(), "/");
});
