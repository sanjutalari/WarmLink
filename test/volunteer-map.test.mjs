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

test("Volunteer directions remove straight navigation controls without removing Google Maps", () => {
  const html = directions({
    name: "Campus depot",
    point: [77.21, 28.56],
    address: "Example desk",
  });
  assert.match(html, /Next · Campus depot/);
  assert.doesNotMatch(html, /Show map|Hide map|wl-dispatch-map/);
  assert.doesNotMatch(html, /Start GPS|Navigate in map|Use while stopped|OpenStreetMap/);
  assert.doesNotMatch(html, /Google Maps|google\.com\/maps|destination=/);
  assert.doesNotMatch(
    html,
    /tile\.openstreetmap\.org|<img|<iframe|Check traffic/,
  );
});
test("Names remain plain text and polar coordinates retain a coverage warning", () => {
  const html = directions({ name: "<img src=x>", point: [0, 89] });
  assert.match(html, /&lt;img src=x&gt;/);
  assert.match(html, /outside street map coverage/);
  assert.doesNotMatch(html, /Start GPS|Navigate in map|Use while stopped|OpenStreetMap/);
  assert.doesNotMatch(html, /<img|Show map|Google Maps|target="_blank"/);
});

test("Start is a direct Maps link for accepted live stops, previews never request navigation", () => {
  for (const sample of [true, false]) {
    const html = renderToStaticMarkup(
      React.createElement(module.exports.Directions, {
        external: true,
        sample,
        destination: { name: "Park", point: [77, 28] },
      }),
    );
    assert.ok(
      html.includes(sample ? "Preview in Google Maps" : "Start in Google Maps"),
    );
    assert.equal(html.includes("dir_action=navigate"), !sample);
    assert.ok(html.includes("destination=28%2C77"));
    assert.doesNotMatch(html, /Show map|Hide map|wl-dispatch-map/);
    assert.doesNotMatch(html, /Start GPS|Navigate in map|Use while stopped|OpenStreetMap/);
    assert.match(html, /Show Google Maps here/);
    assert.match(html, /Road directions in Google Maps/);
    assert.match(html, /travelmode=walking/);
    assert.match(html, /travelmode=driving/);
  }
});
