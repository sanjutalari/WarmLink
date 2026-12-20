import { predict } from "./intent.mjs";
// All intents resolve to plain text and an allowlisted destination, never to a write.
export function answerGuide(input, { board: b, role, network, advice, demo }) {
  let q = input.toLowerCase().trim();
  if (/^(update|upgrade|check for updates?)$|\b(update|upgrade|install|download|version)\b.*\b(apk|app|android|warmlink)\b|\b(apk|app|android|warmlink)\b.*\b(updates?|upgrade|version)\b/.test(q) && !/blanket|stock|shelter|route|inventory|request|delivery/.test(q))
    return {
      title: "Update WarmLink for Android",
      detail: "Check the latest signed APK. Keep WarmLink installed to preserve your settings. Android will ask before installing.",
      target: "app-update",
      label: "Check for updates",
    };
  const topic = predict(q);
  if (b?.admin) {
    const answer = (
      title,
      detail,
      target = "journal",
      label = "Review activity",
    ) => ({ title, detail, target, label });
    const pending = b.members.filter((x) => x.status === "pending");
    const trips = b.teams.flatMap((t) => t.trips);
    const display = (id) => b.members.find((x) => x.sub === id)?.email || id;
    if (/pending|request|approv|invite/.test(q))
      return answer(
        pending.length + " awaiting approval",
        pending.map((x) => x.email + " • " + x.requested).join(", ") ||
          "No pending requests. Only the owner grants access.",
        "people",
        "View members",
      );
    if (/member|access|admin|coordinator/.test(q))
      return answer(
        "Approved members",
        b.members
          .filter((x) => x.status === "approved")
          .map(
            (x) =>
              x.email +
              " • " +
              (x.owner
                ? "owner"
                : x.role.startsWith("v:")
                  ? "volunteer"
                  : x.role),
          )
          .join(", ") || "No approved members.",
        "people",
        "View members",
      );
    if (/deliver|receipt|dispatch|stock|trip|load|shelter/.test(q))
      return answer(
        trips.length + " active trips",
        b.teams
          .map(
            (t) =>
              t.name +
              " · " +
              t.stock
                .map((z) => z.delivered + " " + z.item + " delivered")
                .join(", "),
          )
          .join(". ") +
          ". " +
          (b.shift
            ? "Shift receipts · " + b.shift.received + " blankets. "
            : "") +
          trips
            .map(
              (t) =>
                (display(t.owner) || "Available") +
                " · " +
                t.q +
                " " +
                t.item +
                " · " +
                t.status +
                " · " +
                (t.site || "depot"),
            )
            .join(". "),
        "fleet",
        "View dispatches",
      );
    if (!q) return advice;
    const agent = /agent|guide|you|automati|recommend/.test(q);
    const who = b.members.find((m) => q.includes(m.email.toLowerCase()));
    const hits = b.log
      .filter(
        (l) =>
          (!who || l.actor === who.sub || l.subject === who.sub) &&
          (!agent || l.agent || l.actor === "Guide" || l.review),
      )
      .slice(0, 6);
    return answer(
      agent ? "Guide activity" : "Recent activity",
      hits
        .map(
          (l) =>
            display(l.actor) +
            " · " +
            l.event +
            (l.review ? " · " + l.review : ""),
        )
        .join(". ") ||
        "No matching actions in the loaded history. Load older events for more context.",
    );
  }
  if (b?.relay) {
    const explain = (title, detail) => ({ ...advice, title, detail });
    if (
      (/chang|latest|history/.test(q) && !q.includes("why")) ||
      topic === "history"
    )
      return explain("Last update", b.log[0].event + ". " + advice.title);
    if (/why|rerout|redirect|duplicate/.test(q) || topic === "plan")
      return explain(
        "Why move 40?",
        b.partner
          ? "Park needs 100. A partner provided 40 and Dev can cover the other 60. Maya’s 40 match the entire gap at Station. Only Maya can accept the new stop."
          : "Park currently needs both loads. When both volunteers set off, shelter staff can record a partner delivery.",
      );
    if (/qr|scan|code/.test(q) || topic === "verify" || topic === "receipt")
      return explain(
        "Two checks at the door",
        "After the route change, open Shelters on a second phone. The volunteer scans the matching shelter QR or enters six digits. Staff must then count and confirm the blankets.",
      );
    if (/impact|stock|count/.test(q) || topic === "count")
      return explain(
        "Confirmed deliveries",
        b.delivered +
          " of 100 team blankets received. " +
          (b.partner
            ? "40 supplied separately by a partner."
            : "No partner delivery yet.") +
          " Reserved loads are excluded.",
      );
    if (topic === "route" || /map|gps|navig/.test(q))
      return explain(
        "Route preview",
        "Choose a volunteer after pickup to see the route from Campus depot. Accept a change while stopped to update Google Maps. These are sample locations.",
      );
    return advice;
  }
  if (topic === "verify" && network && (role === "staff" || role === "vol")) {
    if (role === "staff" && b)
      return {
        title: "Verify a shelter arrival",
        detail:
          "Show a one-use QR to the volunteer. Confirm the physical count after check-in.",
        target: "desk",
        label: "Open shelter QR",
      };
    if (b?.trips?.some((t) => t.mine && t.status === "moving"))
      return {
        ...advice,
        title: "Scan at the assigned shelter",
        detail:
          "Use the shelter QR or six digits if staff issued one. After arrival, staff confirm the physical quantity.",
      };
  }
  if (
    !/next|what.*chang|team|access|assign|approv|member|navig|where|route|map|gps|direction|lost|code|qr|scan|receipt|accept|arriv|donat|stock|impact|blanket|pickup|claim|hold|why/.test(
      q,
    )
  )
    q =
      {
        route: "map",
        history: "latest",
        verify: "qr",
        count: "stock",
        members: "team",
        plan: "why",
        pickup: "pickup",
        receipt: "receipt",
        donate: "donation",
        help: "next",
      }[topic] || q;
  const answer = (title, detail, target, label) => ({
    title,
    detail,
    target,
    label,
  });
  const co = role === "co",
    staff = role === "staff",
    vol = role === "vol",
    donor = role === "donor",
    lead = role === "lead";
  if (
    !q ||
    /^(next step|next|help)$|what (should|do) i do|what.*next|priority|urgent/.test(
      q,
    )
  )
    return advice;
  if (/what.*chang|recent|latest|history|activity|updates/.test(q)) {
    const last = b?.log?.[0];
    const event = last?.event || last?.text;
    return answer(
      event ? "Latest recorded change" : "Current recommendation",
      event ? event + ". " + advice.title + "." : advice.detail,
      advice.target,
      advice.label,
    );
  }
  if (/team|access|assign|approv|member/.test(q)) {
    if (!co)
      return answer(
        "Owner approval",
        "The owner reviews membership in Admin centre. A coordinator can then assign you in the dispatch network.",
      );
    if (network && b)
      return answer(
        "Assign approved members",
        "The owner reviews access in Admin centre. Assign approved members here. Shelter staff need a specific site.",
        "members",
        "Review assignments",
      );
    if (!network && !demo)
      return answer(
        "Review access",
        "The owner verifies the person and requested role in Admin centre. Coordinators then assign approved staff in Dispatch network.",
        "account",
        "Manage members",
      );
    return advice;
  }
  if (/navig|where|route|map|gps|direction|lost/.test(q)) {
    if (!network)
      return answer(
        "Street navigation",
        "The original shift uses a schematic. For GPS, choose an assigned pickup in Dispatch network. Stock and trips are separate there.",
        "network",
        "Open network",
      );
    if (vol && b) {
      const t = b?.trips?.find((t) => t.mine);
      if (t && !t.proposal && t.status !== "arrived")
        return answer(
          "Use the current stop",
          "While parked, tap Start in Google Maps for the accepted stop. Google Maps uses your location. After accepting a reroute, start again for the new stop. Demo stops are previews only.",
          "trip-" + t.id,
          "Find my stop",
        );
      if (!t)
        return answer(
          "Choose a pickup first",
          "Reserve a load that fits your capacity. Navigation appears on your assigned delivery.",
          "deliveries",
          "See pickups",
        );
    }
    if (
      (co || lead || staff) &&
      b &&
      (b.sites.length || b.depots.length) &&
      /map|gps|where/.test(q)
    )
      return answer(
        "Team locations",
        "View the depots and shelters available to your role. Verify the entrances with staff before dispatch.",
        "places",
        "Find locations",
      );
    if (co && b?.trips?.length && !advice.urgent)
      return answer(
        "Review route options",
        "Update the shelter count first. On an in-transit delivery, propose a change for the carrier to review while stopped.",
        "deliveries",
        "Review deliveries",
      );
    return advice;
  }
  if (/code|qr|scan|handover|hand.?off/.test(q))
    return answer(
      "Verify in person",
      lead
        ? "Scan the volunteer or donor QR at the desk, or enter the six digits. Verify the physical quantity before confirming."
        : "Only the person holding the reservation should show the code to the collection lead. Never paste a code here. Expired codes cannot be reused.",
      advice.target,
      advice.label,
    );
  if (/receipt|accept|arriv|refus/.test(q))
    return answer(
      "Count before confirming",
      staff
        ? "Confirm only the units physically received. A refused delivery is zero. Any remainder stays with the volunteer."
        : "The volunteer marks arrival. Shelter staff record the accepted count. Only confirmed receipts count toward delivery totals.",
      advice.target,
      advice.label,
    );
  if (/donat|pledge|drop.?off/.test(q))
    return answer(
      "Donation handover",
      "Pledge an outstanding supply at a listed public desk. Bring it within 24 hours and show the code to the lead. Stock changes only after inspection.",
      donor ? "donations" : advice.target,
      donor ? "See donations" : advice.label,
    );
  if (
    /stock|available|inventory|impact|blanket|deliver.*how many|count/.test(
      q,
    ) &&
    b &&
    (lead || co)
  ) {
    if (network)
      return answer(
        "Depot counts",
        b.stock.length
          ? b.stock
              .map((x) =>
                [
                  b.depots.find((d) => d.id === x.depot)?.name,
                  x.item,
                  x.free + " free",
                  x.delivered + " delivered",
                  x.damaged + " damaged",
                ].join(" · "),
              )
              .join(". ")
          : "No usable stock recorded yet.",
        b.stock.length ? "stock-0" : advice.target,
        b.stock.length ? "Review stock" : advice.label,
      );
    return answer(
      "Blanket balance",
      b.stock +
        " inspected · " +
        b.free +
        " free · " +
        b.reserved +
        " reserved · " +
        b.carried +
        " carried · " +
        b.received +
        " received · " +
        b.damaged +
        " damaged.",
      "Inventory",
      "Review inventory",
    );
  }
  if (/hold|standby|backup|pickup|claim|collect/.test(q))
    return answer(
      "Pickup reservations",
      "One slot per team. A hold lasts ten minutes. If it expires, the next backup gets their own code or the pickup reopens.",
      advice.target,
      advice.label,
    );
  if (/need|deadline|late|return|shelter|why|plan|short|load/.test(q))
    return advice;
  return answer(
    "I can help with this workspace",
    "Try asking about the next step, changed counts, QR codes or navigation. For anything else, contact your coordinator.",
    advice.target,
    advice.label,
  );
}
