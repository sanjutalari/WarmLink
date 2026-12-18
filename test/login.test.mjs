import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { createRequire } from "node:module";
import { buildSync } from "esbuild";
import React from "react";

// Adapted from the OpenCode Big Pickle regression test. Run the real form
// handler without browser credentials or a connection to Cognito.
const require = createRequire(import.meta.url);
const code = buildSync({
  entryPoints: ["src/Login.jsx"],
  bundle: true,
  platform: "node",
  format: "cjs",
  write: false,
  packages: "external",
  loader: { ".css": "empty" },
}).outputFiles[0].text;

function findForm(node) {
  if (!React.isValidElement(node)) return;
  if (node.type === "form") return node;
  for (const child of React.Children.toArray(node.props.children)) {
    const form = findForm(child);
    if (form) return form;
  }
}

async function submit(stage, fields, saved = {}) {
  const calls = [];
  const module = { exports: {} };
  const mock = {
    ...React,
    useEffect() {},
    useState(initial) {
      if (initial === "loading")
        return [
          stage,
          (next) => {
            stage = next;
          },
        ];
      return [initial, () => {}];
    },
  };
  vm.runInNewContext(code, {
    module,
    require: (id) => (id === "react" ? mock : require(id)),
    location: { pathname: "/" },
    sessionStorage: {
      getItem: (key) => saved[key] ?? null,
      removeItem: (key) => delete saved[key],
      setItem: (key, value) => {
        saved[key] = value;
      },
    },
    FormData: class {
      constructor() {
        return Object.entries(fields);
      }
    },
    fetch: async (url, options) => {
      calls.push({ url, options });
      return { ok: true, json: async () => ({ status: "pending" }) };
    },
  });
  const form = findForm(module.exports.Gate({}));
  assert.ok(form);
  await form.props.onSubmit({ preventDefault() {}, target: {} });
  assert.equal(calls.length, 1);
  const [{ url, options }] = calls;
  assert.equal(url, "/auth");
  assert.equal(options.method, "POST");
  assert.equal(options.headers["Content-Type"], "application/json");
  return { stage, body: JSON.parse(options.body) };
}

test("First login submits a role request and opens Awaiting approval", async () => {
  for (const role of ["co", "lead", "vol", "s0", "s1", "s2"]) {
    const result = await submit("register", { role });
    assert.equal(result.body.type, "request");
    assert.equal(result.body.role, role);
    assert.equal(result.stage, "pending");
  }
});

test("Signing in does not reuse a different person's requested role", async () => {
  const saved = { wlrequest: "co", wlrequestEmail: "another@example.invalid" };
  const result = await submit("login", {}, saved);
  assert.equal(result.body.type, "login");
  assert.equal(result.body.role, undefined);
  assert.deepEqual(saved, {});
});
