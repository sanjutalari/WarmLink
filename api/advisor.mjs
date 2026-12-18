// Advice is derived only from the same role-filtered view that the viewer receives.
// Never include handover codes, identities, position or unrestricted records here.
import { need, names, sum, plan } from "./policy.mjs";
const card = (title, detail, target, label, urgent = false) => ({
  title,
  detail,
  target,
  label,
  urgent,
});
const minutes = (until, now) => Math.max(0, Math.ceil((until - now) / 60000));
const wait = (detail, target = "Dispatch") =>
  card("Waiting for the team", detail, target, "Check progress");
export function shiftAdvice(s, role, now = Date.now()) {
  const r = s.run,
    stage = r?.status,
    stop = r?.stops[0],
    mine = r?.owner === role;
  const staff = role.startsWith("s"),
    co = role === "co",
    lead = role === "lead";
  const normal = staff ? "My shelter" : lead ? "Inventory" : "Dispatch";
  if (s.closed)
    return card(
      "Shift complete",
      "Check receipts and reconcile the final counts before starting again.",
      co ? "Impact" : "History",
      "View records",
    );
  if (s.team && s.at >= 1440)
    return card(
      "This shift has ended",
      "Reconcile any remaining load. The coordinator can close the shift once stock is balanced.",
      co && !r ? "Inventory" : normal,
      "Review shift",
      true,
    );
  if (staff) {
    const i = Number(role[1]),
      site = s.sites[i];
    if (stage === "arrived" && stop?.i === i)
      return card(
        "Confirm the delivery",
        stop.q +
          " planned. Count the blankets and record only what you accept.",
        "receipt",
        "Check receipt",
        true,
      );
    const incoming = r?.units[i] || 0;
    return card(
      incoming > need(site)
        ? "Check excess supply"
        : "Confirm your shelter count",
      need(site) +
        " still needed · " +
        incoming +
        " assigned. Include supplies received from other groups when updating your request.",
      "edit",
      "Update need",
      incoming > need(site),
    );
  }
  if (lead) {
    if (stage === "claimed")
      return card(
        "Check the handover",
        r.qty +
          " blankets reserved. Count the load and verify the volunteer’s code before release.",
        "pickup",
        "Verify pickup",
        true,
      );
    if (stage === "returning")
      return card(
        "Account for " + s.carried + " blankets",
        "Separate usable returns from damaged blankets before adding them back.",
        "return",
        "Review return",
        true,
      );
    return card(
      "Record inspected stock",
      s.free + " available. Exclude damaged donations from usable stock.",
      "batch",
      "Add a batch",
    );
  }
  if (co) {
    if (r?.pending)
      return wait(
        "The volunteer must review the proposed stops while parked. The original plan is still active.",
      );
    if (stage === "moving") {
      const proposed = plan(
        s.sites,
        s.carried,
        s.at > r.start && !r.from ? Math.max(s.at, stop?.arrive ?? s.at) : s.at,
        s.at > r.start && !r.from ? (stop?.i ?? 0) + 1 : r.from,
        r.units,
      );
      const moved = sum(
        proposed.units.map((q, i) => Math.max(0, q - r.units[i])),
      );
      const excess = sum(
        r.units.map((q, i) => Math.max(0, q - need(s.sites[i]))),
      );
      if (
        sum(proposed.units) &&
        proposed.units.some((q, i) => q !== r.units[i])
      )
        return card(
          moved ? "Redirect " + moved + " blankets" : "Review excess supply",
          proposed.units
            .map((q, i) =>
              q > r.units[i]
                ? names[i] + " can use " + (q - r.units[i]) + " more."
                : "",
            )
            .filter(Boolean)
            .join(" ") + " Compare both routes before asking the carrier.",
          "proposal",
          "Compare routes",
          true,
        );
      if (excess)
        return card(
          "Check " + excess + " extra blankets",
          "Ask the carrier to pause safely and verify remaining needs before handover.",
          "Dispatch",
          "Review stops",
          true,
        );
    }
    if (!r) {
      const gap = sum(s.sites.map(need));
      if (
        s.free &&
        gap &&
        plan(s.sites, s.free, s.team ? s.at : Math.max(1085, s.at)).stops.length
      )
        return card(
          "Plan the next pickup",
          gap +
            " requested · " +
            s.free +
            " available. Review coverage and deadlines before publishing.",
          "plan",
          "Review plan",
        );
      if (!gap && s.received)
        return card(
          "All reported needs covered",
          s.received +
            " blankets accepted. Check the receipts before closing the shift.",
          "Impact",
          "See impact",
        );
      return card(
        "Check supply and deadlines",
        gap +
          " outstanding · " +
          s.free +
          " free. Confirm open shelters, current counts and receiving times.",
        "Overview",
        "Review needs",
      );
    }
    return wait(
      {
        offered: "A volunteer can claim the published pickup.",
        claimed: "The collection lead must verify the load and code.",
        arrived: "Shelter staff must confirm the physical count.",
        returning: "The lead must reconcile returned stock.",
      }[stage] || "The delivery is moving. Check the next stop and deadline.",
    );
  }
  if (mine && r.pending)
    return card(
      "Review changed stops",
      "Stop safely. Compare the new route with the current one before you decide.",
      "proposal",
      "Compare routes",
      true,
    );
  if (mine && stage === "claimed")
    return card(
      "Collect within " + minutes(r.expires, now) + " min",
      "At the depot, show your code only to the collection lead.",
      "Dispatch",
      "Show pickup",
      true,
    );
  if (stage === "offered")
    return card(
      "Pickup available",
      "Check that you can carry " +
        r.qty +
        " blankets and reach the depot within ten minutes.",
      "claim",
      "Check capacity",
    );
  if (mine && stage === "moving")
    return card(
      "Next · " + names[stop.i],
      stop.q +
        " planned here. The shift map is illustrative. Only mark arrival once you are on site.",
      "Dispatch",
      "View delivery",
    );
  if (mine && stage === "returning")
    return card(
      "Return to the depot",
      "Hand the remaining load to the lead for reconciliation.",
      "Dispatch",
      "Check load",
    );
  if (stage === "claimed" && !r.waiting)
    return card(
      "Join the backup queue",
      "The current hold has " +
        minutes(r.expires, now) +
        " min left. Join only if you can collect promptly.",
      "standby",
      "Review standby",
    );
  return wait(
    mine
      ? "Wait for shelter staff to record what they accepted."
      : r?.waiting
        ? "You are on standby. Wait for your own code."
        : "Watch for an available pickup. Do not collect without an assignment.",
  );
}

export function networkAdvice(b, now = Date.now()) {
  const {
    role,
    trips = [],
    requests = [],
    stock = [],
    depots = [],
    sites = [],
    pledges = [],
  } = b;
  const trip = (t, title, detail, urgent = false) =>
    card(title, detail, "trip-" + t.id, "View delivery", urgent);
  if (role === "donor") {
    const p = pledges[0],
      n = b.needs[0];
    if (p)
      return card(
        "Bring " + p.q + " " + p.item,
        "Show your QR code at " +
          depots.find((d) => d.id === p.depot)?.name +
          " before your pledge expires.",
        "pledge-" + p.id,
        "View pledge",
      );
    return card(
      n ? "Help supply " + n.item : "No unmatched requests",
      n
        ? n.q +
            " still needed by " +
            b.name +
            ". Pledge only what you can deliver within 24 hours."
        : "Search other teams or check again later.",
      "donations",
      "Find supplies",
    );
  }
  if (role === "vol") {
    const t = trips.find((t) => t.mine);
    if (t) {
      if (t.proposal)
        return trip(
          t,
          "Route changed",
          "Stop safely. Review proposed stops before accepting or declining. The old route remains active until you decide.",
          true,
        );
      if (t.status === "arrived")
        return trip(
          t,
          "Wait for the receipt",
          "Ask shelter staff to count and confirm accepted units before leaving.",
        );
      const held = t.status === "claimed",
        back = t.status === "returning",
        next = t.stops[0];
      const dest =
        held || back
          ? depots.find((d) => d.id === t.depot)
          : sites.find((d) => d.id === next?.site);
      const late = !held && !back && next?.until <= now;
      return trip(
        t,
        late
          ? "Receiving deadline passed"
          : "Next · " + (dest?.name || "Review stop"),
        late
          ? "Stop safely and ask the coordinator to confirm the request or arrange a return."
          : held
            ? minutes(t.expires, now) +
              " min to collect " +
              t.q +
              " " +
              t.item +
              ". Show your code only at the desk."
            : back
              ? "Return remaining items to the collection lead."
              : next?.q +
                " " +
                t.item +
                " for this stop. Check the map while parked and mark arrival only on site.",
        late || held,
      );
    }
    const open = trips.find((t) => t.status === "open"),
      queued = trips.find((t) => t.waiting);
    if (queued)
      return trip(
        queued,
        "You’re on standby",
        "Wait for your code before collecting. Check this screen if the current reservation expires.",
      );
    if (open)
      return trip(
        open,
        "Pickup available",
        open.q +
          " " +
          open.item +
          ". Check capacity and travel time before reserving. You have ten minutes to collect.",
      );
    if (trips.length)
      return trip(
        trips[0],
        "Standby available",
        "Join the queue if you can collect at short notice.",
      );
    return wait(
      "No pickup assigned. Open offers appear here automatically.",
      "deliveries",
    );
  }
  if (role === "lead") {
    const t =
      trips.find((t) => t.status === "returning") ||
      trips.find((t) => t.status === "claimed");
    if (t)
      return trip(
        t,
        t.status === "returning" ? "Reconcile the return" : "Verify pickup",
        t.q +
          " " +
          t.item +
          ". " +
          (t.status === "returning"
            ? "Count good and damaged items separately."
            : "Check the physical count against the reservation and scan the volunteer’s code."),
        true,
      );
    if (pledges.length)
      return card(
        "Donation expected",
        "Verify the donor’s code and count the goods before updating stock.",
        "dropoff",
        "Check donation",
      );
    return depots.length
      ? card(
          "Record usable supplies",
          "Add only inspected items. Match the supply name on the shelter request.",
          "intake",
          "Record supplies",
        )
      : wait("Ask your coordinator to add a depot.", "deliveries");
  }
  if (role === "staff" && trips.length)
    return trip(
      trips[0],
      "Confirm actual receipt",
      "Up to " +
        trips[0].stops[0].q +
        " " +
        trips[0].item +
        " planned. Enter zero if refused. Never count rejected items.",
      true,
    );
  if (role === "co") {
    if (!depots.length || !sites.length)
      return card(
        "Set up verified locations",
        "Use the actual coordinates of the entrance. Make only public drop-off desks visible to donors.",
        !depots.length ? "depot" : "site",
        !depots.length ? "Add depot" : "Add shelter",
      );
    const changes = trips.find((t) => t.proposal);
    if (changes)
      return trip(
        changes,
        "Route decision pending",
        "Wait for the carrier to accept or decline. Check the existing route before proposing further changes.",
      );
    const assigned = new Map();
    for (const t of trips)
      for (const z of t.stops)
        assigned.set(z.request, (assigned.get(z.request) || 0) + z.q);
    const conflict = trips.find((t) =>
      t.stops.some((z) => {
        const r = requests.find((r) => r.id === z.request);
        return (
          !r ||
          r.until <= now ||
          r.target - r.received < assigned.get(z.request)
        );
      }),
    );
    if (conflict)
      return trip(
        conflict,
        "Recheck " + conflict.item + " allocation",
        "A request expired or assigned stock exceeds need. " +
          (conflict.status === "moving"
            ? "Review a new allocation with the carrier or arrange a return."
            : conflict.status === "arrived"
              ? "Confirm what staff can accept."
              : "Review the offer before pickup and cancel it if necessary."),
        true,
      );
  }
  const expired = requests.find((r) => r.until <= now && r.target > r.received);
  if (expired)
    return card(
      "Refresh the deadline",
      expired.item +
        " still has an outstanding balance. Confirm the quantity and receiving time before dispatch.",
      "request",
      "Check request",
      true,
    );
  if (role === "co") {
    for (const [i, x] of stock.entries()) {
      const gap = sum(
        requests
          .filter((r) => r.item === x.item && r.until > now)
          .map((r) => r.remaining),
      );
      if (gap && x.free)
        return card(
          "Offer up to " + Math.min(gap, x.free, 10000) + " " + x.item,
          gap +
            " unassigned · " +
            x.free +
            " available here. Check the carrying limit before publishing.",
          "stock-" + i,
          "Review stock",
        );
    }
    if (trips.length)
      return trip(
        trips[0],
        "Check active deliveries",
        trips.length +
          " active. Verify handovers and monitor the next deadline.",
      );
    if (!b.members?.length)
      return card(
        "Assign the team",
        "Assign approved members to the depot, routes and shelters.",
        "members",
        "Assign members",
      );
  }
  const open = requests
    .filter((r) => r.remaining > 0)
    .sort((a, b) => a.until - b.until)[0];
  return card(
    open ? "Check " + open.item + " needs" : "Confirm shelter needs",
    open
      ? open.remaining +
          " unassigned. " +
          minutes(open.until, now) +
          " min until the earliest open deadline. Check incoming stock before making changes."
      : "Enter the outstanding count including supplies already on the way.",
    "request",
    "Review need",
  );
}
