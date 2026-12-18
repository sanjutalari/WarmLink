import { randomInt } from "node:crypto";
import {
  names,
  site,
  sum,
  plan,
  need,
  clock,
  roads,
  itinerary,
  stale,
} from "./policy.mjs";
export const roles = {
  co: "Coordinator",
  lead: "Collection lead",
  maya: "Maya",
  dev: "Dev",
  s0: "AIIMS staff",
  s1: "Safdarjung staff",
  s2: "Green Park staff",
};
export function check(ok, message, status = 422) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
function count(x, max = 500, min = 0) {
  check(
    Number.isInteger(x) && x >= min && x <= max,
    "Enter a whole number from " + min + " to " + max + ".",
  );
  return x;
}
export function seed(kind = "change") {
  check(
    ["empty", "ready", "change", "drive", "stock"].includes(kind),
    "Unknown shift",
  );
  const empty = kind === "empty",
    qty = empty ? 0 : 100;
  const change = kind === "change";
  let s = {
    kind,
    at: 1080,
    v: 0,
    stock: qty,
    free: qty,
    carried: 0,
    reserved: 0,
    damaged: 0,
    excluded: 0,
    received: 0,
    serial: 6,
    closed: false,
    sites: empty ? [site(0), site(0), site(0)] : [site(60), site(40), site(0)],
    log: [],
    batches: empty ? [] : [{ id: "WL-42", q: 100, bad: 0 }],
  };
  function log(text) {
    s.log.unshift({ at: s.at, text, who: "Demo setup" });
  }
  log(empty ? "New shift opened" : "Campus depot counted 100 blankets");
  if (["drive", "change", "ready"].includes(kind)) {
    const p = plan(s.sites, 100, 1085);
    s.free = 0;
    s.reserved = 100;
    s.serial++;
    s.run = {
      id: "R7",
      status: "offered",
      ...p,
      from: 0,
      qty: 100,
      start: 1085,
    };
    log("R7 published for 100 blankets");
    if (kind !== "ready") {
      s.at = 1085;
      s.carried = 100;
      s.reserved = 0;
      Object.assign(s.run, { status: "moving", owner: "maya" });
      log("Maya collected 100 blankets");
      if (change) {
        s.at = 1092;
        s.sites[0].external = 40;
        log("AIIMS received 40 from another group");
        s.at = 1093;
        s.sites[2].target = 40;
        log("Green Park requested 40 blankets");
      }
    }
  }
  return s;
}
// Compute expiry on every read and write. A stale pickup cannot win a race
// against a new claimant, even if nobody was online when the timer fired.
function refreshHold(s, now) {
  const r = s.run;
  while (r?.status === "claimed" && now >= r.expires) {
    const next = r.queue?.shift();
    if (next) {
      Object.assign(r, next, { expires: r.expires + 600000 });
      continue;
    }
    r.status = "offered";
    delete r.owner;
    delete r.code;
    delete r.expires;
  }
  return s;
}
export function view(s, role, now = Date.now()) {
  let out = refreshHold(structuredClone(s), now);
  if (out.run?.queue) {
    out.run.waiting = out.run.queue.some((x) => x.owner === role);
    out.run.backups = out.run.queue.length;
    delete out.run.queue;
  }
  if (out.run && role !== out.run.owner && (s.team || role !== "lead"))
    delete out.run.code;
  if (s.team && role.startsWith("s")) {
    const site = Number(role[1]);
    out.sites = out.sites.map((z, i) =>
      i === site
        ? z
        : {
            target: 0,
            external: 0,
            received: 0,
            open: false,
            deadline: 0,
            verified: 0,
          },
    );
    out.log = out.log.filter((x) => x.who === roles[role]);
    out.batches = [];
    if (out.run) {
      out.run.units = out.run.units.map((q, i) => (i === site ? q : 0));
      if (out.run.stops[0]?.i !== site) delete out.run;
      else {
        out.run.stops = out.run.stops.slice(0, 1);
        delete out.run.pending;
      }
    }
  }
  return out;
}
export function transition(old, role, a, now = Date.now()) {
  const s = refreshHold(structuredClone(old), now),
    r = s.run;
  const volunteer = /^v:[a-f0-9-]{36}$/.test(role);
  const label = (key) => roles[key] || "Volunteer " + key.slice(2, 8);
  check(volunteer || Object.hasOwn(roles, role), "Unknown actor", 403);
  if (s.team && s.at >= 1440)
    check(
      ["release", "close", "cancel", "back", "return", "receipt"].includes(
        a.type,
      ),
      "Yesterday’s shift ended. Reconcile or close it, then start a new one.",
    );
  check(!s.closed, "This shift is closed.", 409);
  const permit = (...who) =>
    check(who.includes(role), "This role cannot perform that action.", 403);
  const requireRun = (...states) =>
    check(
      r && states.includes(r.status),
      "This run has changed. Refresh to continue.",
      409,
    );
  let text = "";
  const validatePlan = (p) =>
    check(
      p && sum(p.units) > 0,
      "No eligible shelter can receive this load by its deadline.",
    );
  switch (a.type) {
    case "add": {
      permit("lead");
      let q = count(a.q, 500, 1),
        bad = count(a.bad);
      check(s.stock + q <= 500, "Shift limit is 500 usable blankets.");
      s.stock += q;
      s.free += q;
      s.excluded += bad;
      s.batches.push({ id: "WL-" + (42 + s.batches.length), q, bad });
      text = "Recorded " + q + " usable blankets at Campus depot";
      break;
    }
    case "need": {
      const i = count(a.i, 2);
      permit("s" + i);
      const z = s.sites[i];
      z.target = count(a.target);
      z.external = count(a.external);
      z.deadline = count(a.deadline, s.team ? 1439 : 1260, s.team ? 0 : 1020);
      z.open = a.open === true;
      z.verified = s.at;
      if (r) delete r.pending;
      text = names[i] + " updated · " + need(z) + " still needed";
      break;
    }
    case "offer": {
      permit("co");
      check(!r, "Finish the current run first.", 409);
      const start = s.team ? s.at : Math.max(1085, s.at),
        p = plan(s.sites, count(a.q, s.free, 1), start);
      validatePlan(p);
      const qty = sum(p.units);
      s.reserved = qty;
      s.free -= qty;
      s.run = {
        ...p,
        id: "R" + ++s.serial,
        status: "offered",
        from: 0,
        start,
        qty,
      };
      text = s.run.id + " published for " + qty + " blankets";
      break;
    }
    case "claim": {
      if (!volunteer) permit("maya", "dev");
      requireRun("offered");
      count(a.capacity, 500, r.qty);
      Object.assign(r, {
        status: "claimed",
        owner: role,
        expires: now + 600000,
        code: String(randomInt(1000, 10000)),
      });
      text = label(role) + " claimed " + r.id;
      break;
    }
    case "standby": {
      if (!volunteer) permit("maya", "dev");
      requireRun("claimed");
      count(a.capacity, 500, r.qty);
      r.queue ??= [];
      check(
        r.owner !== role &&
          !r.queue.some((x) => x.owner === role) &&
          r.queue.length < 10,
        "Backup slot unavailable.",
      );
      let code;
      do {
        code = String(randomInt(1000, 10000));
      } while (code === r.code || r.queue.some((x) => x.code === code));
      r.queue.push({ owner: role, code });
      text = label(role) + " joined standby";
      break;
    }
    case "release": {
      requireRun("claimed");
      if (r.queue?.some((x) => x.owner === role)) {
        r.queue = r.queue.filter((x) => x.owner !== role);
        text = label(role) + " left standby";
        break;
      }
      permit("co", r.owner);
      r.expires = now;
      refreshHold(s, now);
      text = "Claim released for " + r.id;
      break;
    }
    case "cancel": {
      permit("co", "lead");
      requireRun("claimed", "offered");
      s.free += s.reserved;
      s.reserved = 0;
      delete s.run;
      text = "Uncollected stock released";
      break;
    }
    case "pickup": {
      permit("lead");
      requireRun("claimed");
      check(now < r.expires, "Claim expired. Claim again before pickup.");
      check(
        a.code === r.code && a.q === r.qty,
        "Check the code and count. Cancel and recount if the load differs.",
      );
      check(
        !r.units.some(
          (v, i) =>
            v &&
            (v > need(s.sites[i]) ||
              !s.sites[i].open ||
              stale(s.sites[i], r.start)),
        ) && itinerary(s.sites, r.units, r.start),
        "Demand changed. Cancel and publish a fresh plan.",
      );
      if (s.team) {
        const current = itinerary(s.sites, r.units, s.at);
        check(
          current && !r.units.some((q, i) => q && stale(s.sites[i], s.at)),
          "Plan expired. Cancel the pickup and plan again.",
        );
        r.start = s.at;
        Object.assign(r, current);
      } else s.at = r.start;
      r.status = "moving";
      delete r.queue;
      s.carried = s.reserved;
      s.reserved = 0;
      delete r.code;
      delete r.expires;
      text = label(r.owner) + " collected " + r.qty + " blankets";
      break;
    }
    case "propose": {
      permit("co");
      requireRun("moving");
      check(!r.pending, "A proposal is already waiting.");
      const first = r.stops[0];
      const driving = first && s.at > r.start && !r.from;
      const p = plan(
        s.sites,
        s.carried,
        driving ? Math.max(s.at, first.arrive) : s.at,
        driving ? first.i + 1 : r.from,
        r.units,
      );
      validatePlan(p);
      check(
        p.units.some((n, i) => n !== r.units[i]),
        "There is no feasible change to propose.",
      );
      r.pending = p;
      text = "New stop list sent to " + label(r.owner);
      break;
    }
    case "decision": {
      requireRun("moving");
      permit(r.owner);
      check(r.pending, "This proposal is no longer current.", 409);
      if (a.accept === true) {
        if (s.team) {
          const revised = itinerary(
            s.sites,
            r.pending.units,
            Math.max(s.at, r.pending.stops[0].arrive),
            r.pending.stops[0].i + 1,
          );
          check(
            revised &&
              !r.pending.units.some((q, i) => q && stale(s.sites[i], s.at)),
            "Plan expired. Decline and refresh the site counts.",
          );
        }
        Object.assign(r, r.pending);
        text = "New route accepted";
      } else text = "Change declined · review any surplus";
      delete r.pending;
      break;
    }
    case "arrive": {
      requireRun("moving");
      permit(r.owner);
      check(!r.pending, "Review the route change first.");
      const stop = r.stops[0];
      check(stop, "No stop selected");
      r.from = stop.i + 1;
      r.status = "arrived";
      if (!s.team) s.at = Math.max(s.at, stop.arrive);
      text = "Arrived at " + names[stop.i];
      break;
    }
    case "receipt": {
      requireRun("arrived");
      const { i, q } = r.stops[0];
      permit("s" + i);
      const z = s.sites[i];
      const n = count(a.q, z.open ? Math.min(need(z), q, s.carried) : 0);
      check(
        !n || (!stale(z, s.at) && s.at + (s.team ? 0 : 5) <= z.deadline),
        "Refresh the report or refuse this handoff.",
      );
      z.received += n;
      s.received += n;
      s.carried -= n;
      if (!s.team) s.at += 5;
      r.units[i] = 0;
      r.stops.shift();
      r.status = r.stops.length ? "moving" : "returning";
      text = names[i] + " accepted " + n + " of " + q;
      if (!s.carried) {
        if (!s.team) s.at += roads[r.from][0];
        delete s.run;
        text += " · run reconciled";
      }
      break;
    }
    case "back": {
      requireRun("moving", "arrived");
      permit(r.owner);
      delete r.pending;
      r.status = "returning";
      r.units = [0, 0, 0];
      r.stops = [];
      text = "Returning remaining load to depot";
      break;
    }
    case "return": {
      permit("lead");
      requireRun("returning");
      const q = count(a.q, s.carried),
        bad = count(a.bad, s.carried - q);
      check(q + bad > 0, "Record at least one blanket.");
      s.free += q;
      s.damaged += bad;
      s.carried -= q + bad;
      if (!s.carried) {
        if (!s.team) s.at += roads[r.from][0];
        delete s.run;
      }
      text = q + " returned · " + bad + " quarantined";
      break;
    }
    case "close":
      permit("co");
      check(
        !r && !s.carried && !s.reserved,
        "Reconcile the active run before closing.",
      );
      s.closed = true;
      text = "Shift closed";
      break;
    default:
      check(false, "Unknown action");
  }
  check(
    s.stock === s.free + s.reserved + s.carried + s.received + s.damaged &&
      s.received === sum(s.sites.map((z) => z.received)) &&
      (!s.run || sum(s.run.units) <= s.carried + s.reserved),
    "Stock reconciliation failed",
    500,
  );
  s.v++;
  s.log.unshift({ text, at: s.at, who: label(role) });
  s.log = s.log.slice(0, 60);
  return s;
}
