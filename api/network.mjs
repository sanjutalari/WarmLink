import { randomInt, randomUUID } from "node:crypto";
import { check } from "./shift.mjs";

const hold = 600000;
const code = () => String(randomInt(100000, 1000000));
const id = () => randomUUID().slice(0, 12);
const list = (array, key) => {
  const item = array.find((x) => x.id === key);
  check(item, "Selection changed. Refresh the list.", 409);
  return item;
};
const qty = (n, min = 1) => {
  check(
    Number.isSafeInteger(n) && n >= min && n <= 10000,
    "Check the quantity (up to 10,000).",
  );
  return n;
};
function label(value, max = 60) {
  check(
    typeof value === "string" &&
      value.trim() &&
      value.length <= max &&
      !/[\x00-\x1f<>]/.test(value),
    "Enter a valid name or address.",
  );
  return value.trim();
}
export function coordinates(point) {
  check(
    Array.isArray(point) &&
      point.length === 2 &&
      point.every(Number.isFinite) &&
      Math.abs(point[0]) <= 180 &&
      Math.abs(point[1]) <= 90,
    "Check the longitude and latitude.",
  );
  return point;
}
export const newTeam = (name) => ({
  id: randomUUID(),
  name: label(name),
  v: 0,
  members: [],
  depots: [],
  sites: [],
  stock: [],
  requests: [],
  trips: [],
  pledges: [],
  log: [],
});
const total = (xs) => xs.reduce((a, b) => a + b, 0);
const stockFor = (s, depot, item) =>
  s.stock.find((x) => x.depot === depot && x.item === item);
function receive(s, depot, item, q) {
  const entry = stockFor(s, depot, item);
  if (entry) {
    entry.free += q;
    entry.intake += q;
  } else
    s.stock.push({ depot, item, free: q, intake: q, delivered: 0, damaged: 0 });
}
function remaining(s, request, exclude) {
  const committed = total(
    s.trips
      .filter((t) => t.id !== exclude)
      .flatMap((t) =>
        t.stops.filter((z) => z.request === request.id).map((z) => z.q),
      ),
  );
  return Math.max(0, request.target - request.received - committed);
}
// The backup's code is generated on joining, never regenerated during polling.
// Elapsed slots are skipped even after a long offline interval.
export function refresh(s, now = Date.now()) {
  for (const t of s.trips) {
    while (t.status === "claimed" && now >= t.expires) {
      const next = t.queue.shift();
      if (next) Object.assign(t, next, { expires: t.expires + hold });
      else {
        t.status = "open";
        delete t.owner;
        delete t.code;
        delete t.expires;
      }
    }
  }
  s.pledges = s.pledges.filter((p) => p.expires > now);
  return s;
}
export function catalog(s, now = Date.now()) {
  const depots = s.depots
    .filter((d) => d.public)
    .map(({ id, name, address }) => ({ id, name, address }));
  const items = [...new Set(s.requests.map((r) => r.item))];
  const needs = items
    .map((item) => {
      const incoming = total(
        s.pledges.filter((p) => p.item === item).map((p) => p.q),
      );
      const available = total(
        s.stock.filter((x) => x.item === item).map((x) => x.free),
      );
      const demand = total(
        s.requests
          .filter((r) => r.item === item && r.until > now)
          .map((r) => remaining(s, r)),
      );
      return { item, q: Math.max(0, demand - available - incoming) };
    })
    .filter((x) => x.q > 0);
  return { id: s.id, name: s.name, v: s.v, depots, needs };
}
export function accessFor(s, m) {
  if (m.role === "co" || m.role === "donor") return m.role;
  const assigned = s.members.find((x) => x.sub === m.sub && x.role === m.role);
  if (assigned)
    return m.role.startsWith("v:")
      ? "vol"
      : m.role === "lead"
        ? "lead"
        : "staff";
}
export function boardView(s, m, now = Date.now()) {
  refresh(s, now);
  const role = accessFor(s, m);
  if (!role) return null;
  if (role === "donor") {
    const publicData = catalog(s, now);
    const pledges = s.pledges
      .filter((p) => p.sub === m.sub)
      .map(({ sub, ...p }) => p);
    return publicData.depots.length ? { ...publicData, pledges, role } : null;
  }
  const data = structuredClone(s);
  data.role = role;
  const mine = data.members.find((x) => x.sub === m.sub);
  for (const site of data.sites)
    if (role !== "staff" || site.id !== mine?.site) delete site.deskCode;
  if (role !== "co") delete data.members;
  if (role !== "co" && role !== "lead") {
    data.log = [];
    data.stock = [];
  }
  data.pledges =
    role === "lead"
      ? data.pledges.map(({ id, depot, item, q }) => ({ id, depot, item, q }))
      : [];
  data.requests = data.requests.map((r) => ({
    ...r,
    remaining: remaining(s, r),
  }));
  data.trips = data.trips.map((t) => {
    const own = t.owner === m.sub;
    if (!own) delete t.code;
    t.mine = own;
    t.waiting = t.queue.some((x) => x.owner === m.sub);
    t.backups = t.queue.length;
    delete t.queue;
    if (role !== "co") delete t.owner;
    if (role !== "co" && !own) {
      delete t.proposal;
      delete t.guideReason;
    }
    return t;
  });
  if (role === "staff") {
    data.depots = [];
    data.sites = data.sites.filter((z) => z.id === mine.site);
    data.requests = data.requests.filter((r) => r.site === mine.site);
    data.trips = data.trips
      .filter((t) => t.status === "arrived" && t.stops[0].site === mine.site)
      .map(({ id, item, status, stops, verified }) => ({
        verified: !!verified,
        id,
        item,
        status,
        stops: stops.slice(0, 1),
      }));
  }
  if (role === "vol") {
    data.trips = data.trips.filter(
      (t) => t.mine || ["open", "claimed"].includes(t.status),
    );
    data.sites = data.sites.filter((z) =>
      data.trips.some((t) =>
        [...t.stops, ...(t.proposal || [])].some((x) => x.site === z.id),
      ),
    );
    data.requests = [];
  }
  return data;
}

// Compare committed stops with the latest need. Move one whole load at a time.
// While a proposal is open, keep its original commitment and hold the new space.
export function reviewRoutes(s, now = Date.now()) {
  if (s.trips.some((t) => t.proposal)) return false;
  const candidates = [];
  for (const t of s.trips) {
    if (
      t.status !== "moving" ||
      t.declined ||
      t.stops.length !== 1 ||
      t.q !== t.stops[0].q
    )
      continue;
    const z = t.stops[0],
      old = list(s.requests, z.request);
    const free = old.until <= now ? 0 : remaining(s, old, t.id);
    if (free > 0) continue;
    for (const r of s.requests) {
      if (r.item !== t.item || r.site === old.site || r.until <= now) continue;
      const gap = remaining(s, r);
      if (gap >= t.q) candidates.push({ t, r, gap, expired: old.until <= now });
    }
  }
  candidates.sort(
    (a, b) => b.t.q - a.t.q || a.r.until - b.r.until || a.gap - b.gap,
  );
  if (!candidates.length) return false;
  const { t, r, gap, expired } = candidates[0];
  t.proposal = [{ site: r.site, request: r.id, q: t.q, until: r.until }];
  t.guideReason =
    (expired
      ? "The original deadline passed."
      : "Other commitments cover the current stop.") +
    " " +
    list(s.sites, r.site).name +
    " still needs " +
    gap +
    " " +
    t.item +
    ". Your full load fits.";
  s.log = [
    {
      at: now,
      actor: "guide",
      event:
        "Guide proposed moving " +
        t.q +
        " " +
        t.item +
        " to " +
        list(s.sites, r.site).name,
    },
    ...s.log,
  ].slice(0, 40);
  s.v++;
  return true;
}
function allocation(s, item, amount, now, exclude, preferred) {
  let candidates = s.requests
    .filter((r) => r.item === item && r.until > now)
    .map((r) => ({
      site: r.site,
      request: r.id,
      capacity: Math.max(
        0,
        remaining(s, r, exclude) -
          total(
            s.trips
              .filter((t) => t.id !== exclude && t.guideReason)
              .flatMap((t) =>
                (t.proposal || [])
                  .filter((z) => z.request === r.id)
                  .map((z) => z.q),
              ),
          ),
      ),
      until: r.until,
      target: r.target,
      q: 0,
    }))
    .filter((z) => z.capacity);
  if (preferred) {
    const first = candidates.find((z) => z.request === preferred);
    check(first, "Choose a request that still needs supplies.");
    first.q = Math.min(first.capacity, amount);
    amount -= first.q;
  }
  // Allocate the next unit to the least covered request. Ties favour earlier deadlines.
  while (amount-- > 0) {
    let best = null,
      score = Infinity;
    for (const z of candidates) {
      if (z.q === z.capacity) continue;
      const fraction = 1 - (z.capacity - z.q) / z.target;
      if (fraction < score || (fraction === score && z.until < best.until)) {
        best = z;
        score = fraction;
      }
    }
    if (!best) break;
    best.q++;
  }
  const result = candidates
    .filter((z) => z.q)
    .sort((a, b) => a.until - b.until)
    .map(({ site, request, q, until }) => ({ site, request, q, until }));
  check(result.length, "No outstanding request for this supply.");
  return result;
}
function valid(s, t, stops, now) {
  for (const z of stops) {
    const r = list(s.requests, z.request);
    check(
      r.until > now && remaining(s, r, t.id) >= z.q,
      "Needs changed. Review the route again.",
      409,
    );
  }
}
export function apply(old, m, a, now = Date.now()) {
  const s = refresh(structuredClone(old), now);
  const role = accessFor(s, m);
  const permit = (...roles) =>
    check(roles.includes(role), "This action requires another role.", 403);
  const staffSite = s.members.find((x) => x.sub === m.sub)?.site;
  const trip = () => list(s.trips, a.trip);
  const drop = (t) => {
    s.trips = s.trips.filter((x) => x !== t);
  };
  const own = (t) => {
    permit("vol");
    check(t.owner === m.sub, "Only the assigned carrier can do this.", 403);
  };
  const stage = (t, ...states) =>
    check(states.includes(t.status), "Trip changed. Refresh first.", 409);
  let event;
  switch (a.type) {
    case "member": {
      permit("co");
      const { sub, role: assignment } = a.member;
      check(
        ["lead", "s0", "s1", "s2", "v:" + sub].includes(assignment),
        "Choose an approved field member.",
      );
      check(
        !s.trips.some(
          (t) => t.owner === sub || t.queue.some((b) => b.owner === sub),
        ),
        "Finish or leave this pickup before removal.",
      );
      s.members = s.members.filter((x) => x.sub !== sub);
      if (!a.remove)
        s.members.push({
          sub,
          role: assignment,
          ...(assignment.startsWith("s")
            ? { site: list(s.sites, a.site).id }
            : {}),
        });
      event = a.remove ? "Team access removed" : "Team access updated";
      break;
    }
    case "deskCode": {
      permit("staff");
      const site = list(s.sites, staffSite);
      do {
        site.deskCode = code();
      } while (s.sites.some((x) => x !== site && x.deskCode === site.deskCode));
      event = "Shelter check-in QR issued";
      break;
    }
    case "depot":
    case "site": {
      permit("co");
      const entries = a.type === "depot" ? s.depots : s.sites;
      const name = label(a.name);
      check(
        !entries.some((z) => z.name.toLowerCase() === name.toLowerCase()),
        "Name already used.",
      );
      entries.push({
        id: id(),
        name,
        point: coordinates(a.point),
        ...(a.type === "depot"
          ? { address: label(a.address, 140), public: a.public === true }
          : {}),
      });
      event = "Added " + name;
      break;
    }
    case "visibility": {
      permit("co");
      const depot = list(s.depots, a.depot);
      check(
        a.public === true || !s.pledges.some((p) => p.depot === depot.id),
        "Reconcile outstanding donations first.",
      );
      depot.public = a.public === true;
      event = "Updated drop-off visibility";
      break;
    }
    case "intake": {
      permit("lead");
      list(s.depots, a.depot);
      const item = label(a.item, 32).toLowerCase();
      receive(s, a.depot, item, qty(a.q));
      event = "Counted " + a.q + " " + item;
      break;
    }
    case "request": {
      permit("staff", "co");
      list(s.sites, a.site);
      check(role === "co" || staffSite === a.site, "Different shelter.", 403);
      const item = label(a.item, 32).toLowerCase();
      const target = qty(a.q, 0);
      check(
        Number.isSafeInteger(a.until) &&
          a.until > now &&
          a.until <= now + 31 * 86400000,
        "Choose a deadline within 31 days.",
      );
      let r = s.requests.find((r) => r.site === a.site && r.item === item);
      if (!r) {
        r = { site: a.site, id: id(), item, received: 0 };
        s.requests.push(r);
      }
      r.target = target + r.received;
      r.until = a.until;
      for (const t of s.trips)
        if (t.item === item) {
          delete t.proposal;
          delete t.guideReason;
          delete t.declined;
        }
      event = "Updated need for " + item;
      break;
    }
    case "pledge": {
      permit("donor");
      check(list(s.depots, a.depot).public, "Drop-off unavailable.");
      check(
        !s.pledges.some((p) => p.sub === m.sub),
        "Finish or cancel your existing pledge first.",
      );
      const need = catalog(s, now).needs.find((x) => x.item === a.item);
      check(need && qty(a.q) <= need.q, "Check the current unmet need.");
      s.pledges.push({
        sub: m.sub,
        id: id(),
        depot: a.depot,
        item: a.item,
        q: a.q,
        code: code(),
        expires: now + 86400000,
      });
      event = "Drop-off pledged";
      break;
    }
    case "withdraw":
    case "collect": {
      const p = list(s.pledges, a.pledge);
      if (a.type === "collect") {
        permit("lead");
        check(
          a.code === p.code && a.q === p.q,
          "Check the donor code and quantity.",
        );
        receive(s, p.depot, p.item, p.q);
        event = "Received " + p.q + " " + p.item;
      } else {
        permit("donor", "co");
        check(role === "co" || p.sub === m.sub, "Different donor.", 403);
        event = "Pledge withdrawn";
      }
      s.pledges = s.pledges.filter((x) => x !== p);
      break;
    }
    case "offer": {
      permit("co");
      const entry = stockFor(s, a.depot, a.item);
      check(entry && qty(a.q) <= entry.free, "Insufficient available stock.");
      const stops = allocation(s, a.item, a.q, now, null, a.preferred);
      const q = total(stops.map((x) => x.q));
      entry.free -= q;
      s.trips.push({
        id: id(),
        item: a.item,
        depot: a.depot,
        q,
        stops,
        status: "open",
        queue: [],
      });
      event = "Offered " + q + " " + a.item;
      break;
    }
    case "claim":
    case "standby": {
      permit("vol");
      const t = trip();
      stage(t, a.type === "claim" ? "open" : "claimed");
      check(
        !s.trips.some(
          (x) => x.owner === m.sub || x.queue.some((b) => b.owner === m.sub),
        ),
        "You already have a pickup or backup slot here.",
      );
      check(qty(a.capacity) >= t.q, "Not enough capacity.");
      valid(s, t, t.stops, now);
      const assignment = { owner: m.sub, code: code() };
      while (
        assignment.code === t.code ||
        t.queue.some((x) => x.code === assignment.code)
      )
        assignment.code = code();
      if (a.type === "claim")
        Object.assign(t, assignment, {
          status: "claimed",
          expires: now + hold,
        });
      else t.queue.push(assignment);
      event = a.type === "claim" ? "Pickup reserved" : "Backup joined";
      break;
    }
    case "release": {
      const t = trip();
      stage(t, "claimed");
      if (t.queue.some((b) => b.owner === m.sub))
        t.queue = t.queue.filter((b) => b.owner !== m.sub);
      else {
        if (role !== "co") own(t);
        t.expires = now;
        refresh(s, now);
      }
      event = "Reservation released";
      break;
    }
    case "cancel": {
      permit("co", "lead");
      const t = trip();
      stage(t, "claimed", "open");
      stockFor(s, t.depot, t.item).free += t.q;
      drop(t);
      event = "Stock released";
      break;
    }
    case "pickup": {
      permit("lead");
      const t = trip();
      stage(t, "claimed");
      check(
        a.code === t.code && a.q === t.q,
        "Check the pickup code and physical count.",
      );
      valid(s, t, t.stops, now);
      delete t.code;
      delete t.expires;
      t.queue = [];
      t.status = "moving";
      event = "Collected " + t.q + " " + t.item;
      break;
    }
    case "propose": {
      permit("co");
      const t = trip();
      stage(t, "moving");
      const stops = allocation(s, t.item, t.q, now, t.id, a.preferred);
      check(
        JSON.stringify(stops) !== JSON.stringify(t.stops) && !t.proposal,
        "No new route available.",
      );
      t.proposal = stops;
      event = "Route change proposed";
      break;
    }
    case "decision": {
      const t = trip();
      own(t);
      stage(t, "moving");
      check(t.proposal, "No outstanding proposal.");
      if (a.accept === true) {
        valid(s, t, t.proposal, now);
        t.stops = t.proposal;
        delete t.declined;
      } else t.declined = true;
      delete t.guideReason;
      delete t.proposal;
      event = a.accept === true ? "Route accepted" : "Route declined";
      break;
    }
    case "arrive": {
      const t = trip();
      own(t);
      stage(t, "moving");
      check(!t.proposal && t.stops.length, "Review the change first.");
      const desk = list(s.sites, t.stops[0].site);
      check(
        !a.code || !!desk.deskCode,
        "That QR is no longer active here. Ask the assigned shelter for a fresh one.",
      );
      if (desk.deskCode) {
        check(
          a.code === desk.deskCode,
          "Scan the current QR at the assigned shelter or enter its six digits.",
        );
        delete desk.deskCode;
        t.verified = true;
      }
      t.status = "arrived";
      event = "Arrived at shelter";
      break;
    }
    case "receipt": {
      permit("staff");
      const t = trip();
      stage(t, "arrived");
      const z = t.stops[0],
        r = list(s.requests, z.request);
      check(z.site === staffSite, "Different shelter.", 403);
      check(
        qty(a.q, 0) <= Math.min(z.q, r.target - r.received) &&
          (a.q === 0 || now <= r.until),
        "Check the current need, deadline and delivered count.",
      );
      r.received += a.q;
      t.q -= a.q;
      stockFor(s, t.depot, t.item).delivered += a.q;
      t.stops.shift();
      delete t.verified;
      t.status = t.stops.length ? "moving" : "returning";
      if (!t.q) drop(t);
      event = "Shelter accepted " + a.q + " " + t.item;
      break;
    }
    case "back": {
      const t = trip();
      own(t);
      stage(t, "moving", "arrived");
      delete t.guideReason;
      t.status = "returning";
      t.stops = [];
      delete t.proposal;
      event = "Returning to depot";
      break;
    }
    case "return": {
      permit("lead");
      const t = trip();
      stage(t, "returning");
      check(
        qty(a.q, 0) + qty(a.bad, 0) === t.q,
        "Reconcile the entire remaining load.",
      );
      const entry = stockFor(s, t.depot, t.item);
      entry.free += a.q;
      entry.damaged += a.bad;
      drop(t);
      event = "Reconciled return";
      break;
    }
    default:
      check(false, "Unknown action.");
  }
  for (const entry of s.stock) {
    const out = total(
      s.trips
        .filter((t) => t.depot === entry.depot && t.item === entry.item)
        .map((t) => t.q),
    );
    check(
      entry.free >= 0 &&
        entry.intake === entry.free + out + entry.delivered + entry.damaged,
      "Stock out of balance.",
      500,
    );
  }
  s.v++;
  s.log = [{ at: now, event, actor: m.sub }, ...s.log].slice(0, 40);
  check(
    Buffer.byteLength(JSON.stringify(s)) < 250000,
    "Team record full. Reconcile loads or create another team.",
  );
  return s;
}
