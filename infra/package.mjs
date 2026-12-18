import { build } from "esbuild";
import { zipSync } from "fflate";
import fs from "node:fs";
import path from "node:path";
const bundle = await build({
  entryPoints: ["api/lambda.mjs"],
  target: "node24",
  platform: "node",
  format: "cjs",
  bundle: true,
  write: false,
  minify: true,
});
const files = { "index.js": bundle.outputFiles[0].contents };
for (const file of fs.readdirSync("dist", { recursive: true })) {
  // Transformers loads its versioned ONNX runtime directly, outside the Lambda response limit.
  if (file.endsWith(".wasm")) continue;
  if (file === "shift.png") continue;
  const full = "dist/" + file.split(path.sep).join("/");
  if (fs.statSync(full).isDirectory()) continue;
  const bytes = fs.readFileSync(full);
  if (bytes.length > 4400000) throw Error("Static asset too large: " + full);
  files[full] = bytes;
}
fs.mkdirSync(".local", { recursive: true });
fs.writeFileSync(".local/function.zip", zipSync(files));
console.log(
  "Prepared AWS function with " + Object.keys(files).length + " entries",
);
