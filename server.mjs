import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { init, create, read, write } from "./api/store.mjs";
import { check } from "./api/shift.mjs";
import { setTimeout as delay } from "node:timers/promises";
const local = ".local/db";
const j = "C:/Program Files/Java/jdk-27.0.1.0.2/bin/java.exe";
if (!existsSync(local + "/DynamoDBLocal.jar"))
  throw Error("Install DynamoDB Local per README");
if (!existsSync("dist/index.html")) throw Error("Run npm run build");
const port = Number(process.env.WL_LOCAL_PORT || 4188);
const processDb =
  process.env.WL_REUSE_DB === "1"
    ? null
    : spawn(
        process.env.WARMLINK_JAVA || (existsSync(j) ? j : "java"),
        [
          "-Djava.library.path=./DynamoDBLocal_lib",
          "-jar",
          "DynamoDBLocal.jar",
          "-disableTelemetry",
          "-cors",
          "http://127.0.0.1:4188",
          "-sharedDb",
          "-port",
          "18273",
        ],
        { cwd: local, stdio: "inherit", windowsHide: true },
      );
process.on("exit", () => processDb?.kill());
for (let i = 0; i < 25; i++) {
  try {
    await init();
    break;
  } catch (e) {
    if (i === 24) throw e;
    await delay(500);
  }
}
const server = http.createServer(async (req, res) => {
  try {
    check(
      ["127.0.0.1:" + port, "localhost:" + port].includes(req.headers.host),
      "Local only",
      403,
    );
    const url = new URL(req.url, "http://localhost");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (url.pathname === "/") {
      res.writeHead(302, { Location: "/demo" + url.search });
      return res.end();
    }
    if (url.pathname === "/auth" || url.pathname === "/team") {
      res.writeHead(503, { "Content-Type": "application/json" });
      return res.end(
        JSON.stringify({ error: "Team sign-in is hosted on AWS." }),
      );
    }
    if (["/api", "/network", "/relay"].includes(url.pathname)) {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Content-Type", "application/json");
      const { id, role } = Object.fromEntries(url.searchParams);
      if (!/^[a-f0-9-]{36}$/.test(id) && req.method === "GET")
        check(false, "Invalid demo", 404);
      if (req.method === "GET" && url.pathname === "/api")
        return res.end(JSON.stringify(await read(id, role)));
      check(
        req.method === "POST" &&
          req.headers["content-type"] === "application/json" &&
          (!req.headers.origin ||
            req.headers.origin === "http://" + req.headers.host),
        "Local JSON only",
        403,
      );
      let buf = "";
      for await (const chunk of req) {
        buf += chunk;
        check(buf.length <= 4096, "Request too large");
      }
      const a = JSON.parse(buf);
      if (url.pathname === "/relay") {
        const { relay } = await import("./api/relay.mjs");
        return res.end(JSON.stringify(await relay(a)));
      }
      if (url.pathname === "/network") {
        check(a?.demo, "Local network requires a demo.", 403);
        const { dispatch } = await import("./api/dispatch.mjs");
        return res.end(JSON.stringify(await dispatch(null, a)));
      }
      if (a.type !== "new")
        check(/^[a-f0-9-]{36}$/.test(id), "Invalid demo", 404);
      const result =
        a.type === "new"
          ? { id: await create(a.kind) }
          : await write(id, role, a);
      return res.end(JSON.stringify(result));
    }
    const file = url.pathname === "/demo" ? "/index.html" : url.pathname;
    check(
      (file === "/.well-known/assetlinks.json" || /^\/(assets\/)?[a-zA-Z0-9_.-]+$/.test(file)) &&
        existsSync("dist" + file) &&
        !file.includes(".."),
      "Not found",
      404,
    );
    res.setHeader(
      "Content-Type",
      {
        ".html": "text/html",
        ".js": "text/javascript",
        ".css": "text/css",
        ".png": "image/png",
        ".webp": "image/webp",
        ".svg": "image/svg+xml",
        ".json": "application/json",
        ".webmanifest": "application/manifest+json",
        ".woff2": "font/woff2",
      }[path.extname(file)] || "application/octet-stream",
    );
    res.end(readFileSync("dist" + file));
  } catch (e) {
    res.statusCode = e.status || 500;
    if (!e.status) console.error(e);
    res.end(
      JSON.stringify({
        error: e.status ? e.message : "Storage unavailable. Retry the action.",
      }),
    );
  }
});
server.listen(port, "127.0.0.1", () =>
  console.log("WarmLink • http://127.0.0.1:" + port),
);
