import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { buildSync } from "esbuild";
import { createRequire } from "node:module";

const { outputFiles } = buildSync({
  entryPoints: ["src/FieldTools.jsx"],
  bundle: true,
  platform: "node",
  format: "cjs",
  write: false,
  external: ["react", "lucide-react", "qrcode.react", "jsqr"],
  loader: { ".css": "empty" },
});
const module = { exports: {} };
const require = createRequire(import.meta.url);
new Function("require", "module", outputFiles[0].text)(require, module);
const directions = (destination) =>
  renderToStaticMarkup(
    React.createElement(module.exports.Directions, { destination }),
  );

test("Street map is opt-in and navigation stays in the page", () => {
  const html = directions({
    name: "Campus depot",
    point: [77.21, 28.56],
    address: "Example desk",
  });
  assert.match(html, /Next · Campus depot/);
  assert.match(html, /Show map/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /Start GPS/);
  assert.match(html, /Navigate in map/);
  assert.doesNotMatch(html, /Google Maps|google\.com\/maps|destination=/);
  assert.doesNotMatch(
    html,
    /tile\.openstreetmap\.org|<img|<iframe|Check traffic/,
  );
});
test("Names remain plain text, polar coordinates keep the in-page guide", () => {
  const html = directions({ name: "<img src=x>", point: [0, 89] });
  assert.match(html, /&lt;img src=x&gt;/);
  assert.match(html, /outside street map coverage/);
  assert.match(html, /Navigate in map/);
  assert.doesNotMatch(html, /<img|Show map|Google Maps|target="_blank"/);
});
