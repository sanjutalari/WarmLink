import React, { useEffect, useState, useRef } from "react";
import {
  Layers,
  RefreshCw,
  ShieldCheck,
  Users,
  Truck,
  Activity,
} from "lucide-react";
import {
  account,
  demo,
  post,
  adminOptions,
  label,
  SignOut,
  People,
} from "./Login";
import Guide, { jumpTo } from "./Guide.jsx";
import Push from "./Push.jsx";
import { GlassBar, ModeStrip } from "./ui.jsx";
import "./admin.css";
const call = (a) => post(a, "/control");
const clock = (t) =>
  new Date(t).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });
const preview = () => ({
  owner: false,
  check: { at: Date.now() - 41000, teams: 1, changes: 1 },
  members: ["co", "v:maya", "v:dev", "s0", "lead", "audit", "pending"].map(
    (r, i) => ({
      sub: ["co", "maya", "dev", "park", "depot", "auditor", "new"][i],
      email:
        ["owner", "maya", "dev", "park", "depot", "auditor", "new"][i] +
        "@example.invalid",
      role: r,
      status: r === "pending" ? "pending" : "approved",
      requested: "vol",
      owner: i === 0,
    }),
  ),
  teams: [
    {
      name: "South Delhi Relief",
      id: "team",
      stock: [{ item: "blankets", delivered: 60, free: 0 }],
      trips: [
        {
          id: "t1",
          owner: "maya",
          q: 40,
          item: "blankets",
          status: "moving",
          site: "Station shelter",
        },
      ],
    },
  ],
  log: [
    ["park", "receipt", "Park shelter confirmed 60 blankets from Dev"],
    ["maya", "decision", "Accepted Station shelter"],
    [
      "Guide",
      "reroute",
      "Proposed moving 40 blankets to Station. Other commitments cover Park.",
    ],
    ["park", "request", "Partner delivered 40 at Park"],
    ["depot", "pickup", "Released 60 blankets to Dev"],
    ["depot", "pickup", "Released 40 blankets to Maya"],
    ["co", "membership", "Approved Maya and Dev"],
  ].map(([actor, kind, event], i) => ({
    actor,
    kind,
    event,
    at: Date.now() - 60000 * (i + 1),
    sk: i,
    scope: "South Delhi Relief",
  })),
});
function Invite({ refresh, invites }) {
  const [message, set] = useState(""),
    [busy, lock] = useState(false);
  async function update(a) {
    lock(true);
    try {
      await call(a);
      set(
        a.type === "invite"
          ? "Preapproved for seven days. Share the team link privately. They must verify this email and sign in."
          : "Invitation cancelled.",
      );
      await refresh();
    } catch (e) {
      set(e.message);
    } finally {
      lock(false);
    }
  }
  return (
    <div className="ad-invite">
      <h3>Add a member</h3>
      <p>
        Preapprove an email address and role. Sub-admins can inspect activity.
        Only you can grant or revoke access.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = e.currentTarget;
          update({ type: "invite", ...Object.fromEntries(new FormData(f)) });
        }}
      >
        <input
          aria-label="Member email"
          type="email"
          name="email"
          required
          maxLength={254}
          placeholder="Member email"
        />
        <select aria-label="New member role" name="role" defaultValue="vol">
          {Object.entries(adminOptions).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <button disabled={busy} className="primary">
          Preapprove
        </button>
      </form>
      <button
        onClick={() =>
          navigator.clipboard.writeText(location.origin + "/").then(
            () => set("Team link copied."),
            () => set(location.origin + "/"),
          )
        }
      >
        Copy team link
      </button>
      <p role="status">{message}</p>
      {invites.map((x) => (
        <div key={x.email} className="ad-line">
          {x.email} · {label(x.role)}
          <button
            disabled={busy}
            onClick={() => update({ type: "cancel", email: x.email })}
          >
            Cancel invitation
          </button>
        </div>
      ))}
    </div>
  );
}
export default function Admin() {
  const [data, set] = useState(demo ? preview : null),
    [err, msg] = useState(""),
    [filter, pick] = useState("all"),
    [query, search] = useState(""),
    [older, more] = useState([]),
    [end, done] = useState(false),
    [busy, loading] = useState(false),
    seq = useRef(0);
  async function refresh() {
    if (demo) return;
    const id = ++seq.current;
    try {
      const d = await call({ type: "overview" });
      if (seq.current === id) {
        set(d);
        msg("");
      }
    } catch (e) {
      set(null);
      msg(e.message);
    }
  }
  useEffect(() => {
    if (demo) return;
    refresh();
    const t = setInterval(() => {
      if (!document.hidden) refresh();
    }, 30000);
    return () => clearInterval(t);
  }, []);
  if (!data)
    return (
      <main className="wrap">
        <h2>{err || "Opening Admin centre…"}</h2>
        <a href="/">Return to sign-in</a>
      </main>
    );
  const { members, owner, teams } = data,
    log = Array.from(
      new Map([...data.log, ...older].map((x) => [x.sk, x])).values(),
    );
  const name = (id) => members.find((m) => m.sub === id)?.email || id;
  const pending = members.filter((x) => x.status === "pending").length;
  const trips = teams.flatMap((t) => t.trips),
    n = trips.filter((t) => t.proposal).length;
  const advice = {
    title: pending
      ? pending + " awaiting approval"
      : n
        ? n + " routes need a decision"
        : "Review the latest activity",
    detail: owner
      ? "Verify each identity and role. Check dispatches and Guide recommendations before acting."
      : "You have read-only access. The owner controls roles.",
    target: pending ? "people" : "journal",
    label: pending ? "View members" : "Activity",
  };
  const show = log.filter(
    (l) =>
      (filter === "all" ||
        (filter === "guide" && (l.agent || l.actor === "Guide" || l.review)) ||
        (filter === "team" && ["session", "membership"].includes(l.kind)) ||
        (filter === "dispatch" &&
          !["conversation", "notification", "membership", "session"].includes(
            l.kind,
          ))) &&
      [
        name(l.actor),
        name(l.subject),
        l.scope,
        l.kind,
        l.event,
        l.review,
        l.trip,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <div className="ad-root">
      <GlassBar
        brandLabel="WarmLink"
        brandHref={demo ? "/demo" : "/"}
        right={
          <div className="wl-actions">
            {demo ? (
              <a className="wl-mode-chip" href="/demo#relay">Four-player relay</a>
            ) : (
              <>
                {owner && <a className="wl-mode-chip" href="/">Team workspace</a>}
                <SignOut />
              </>
            )}
          </div>
        }
      />
      <main className="wrap">
        <ModeStrip
          active="admin"
          modes={[
            { key: "shift", label: "Shift", icon: Layers, href: demo ? "/demo" : "/" },
            ...(demo
              ? [{ key: "relay", label: "4-person relay", icon: Users, href: "/demo#relay" }]
              : []),
            { key: "network", label: "Dispatch network", icon: Truck, href: (demo ? "/demo" : "/") + "#network" },
            { key: "admin", label: "Admin", icon: ShieldCheck, href: (demo ? "/demo" : "/") + "#admin" },
          ]}
        />
        <div className="ad-line">
          <div>
            <small>
              <ShieldCheck size={15} />{" "}
              {demo
                ? "Teacher preview · Synthetic records"
                : owner
                  ? "Owner · Final approvals"
                  : "Sub-admin · Read only"}
            </small>
            <h1>Admin centre</h1>
          </div>
          {!demo && (
            <button onClick={refresh}>
              <RefreshCw /> Refresh
            </button>
          )}
        </div>
        <div className="ad-summary">
          {[
            [Users, "Members", members.length, "people"],
            [ShieldCheck, "Pending", pending, "people"],
            [
              Truck,
              trips.length === 1 ? "Active trip" : "Active trips",
              trips.length,
              "fleet",
            ],
            [Activity, "Route reviews", n, "journal"],
          ].map(([I, text, v, id]) => (
            <button key={text} onClick={() => jumpTo(id)}>
              <I />
              <strong>{v}</strong>
              {text}
            </button>
          ))}
        </div>
        <Guide
          role={owner ? "owner" : "audit"}
          demo={demo}
          advice={advice}
          board={{ ...data, admin: true, log }}
          go={jumpTo}
        />
        {!demo && <Push user={account} />}
        <div className="ad-grid">
          <div>
            <section id="guide-journal">
              <h2>Activity &amp; Guide audit</h2>
              <p>
                {data.check
                  ? "Last automatic review · " +
                    clock(data.check.at) +
                    " IST · " +
                    data.check.teams +
                    (data.check.teams === 1 ? " team · " : " teams · ") +
                    data.check.changes +
                    (data.check.changes === 1 ? " proposal" : " proposals")
                  : "Waiting for the first automatic review"}
              </p>
              <div className="ad-line">
                <input
                  type="search"
                  placeholder="Search member, trip or event"
                  aria-label="Search activity"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                <select
                  value={filter}
                  onChange={(e) => pick(e.target.value)}
                  aria-label="Activity type"
                >
                  <option value="all">All events</option>
                  <option value="guide">Guide activity</option>
                  <option value="dispatch">Dispatches</option>
                  <option value="team">Access</option>
                </select>
              </div>
              {show.map((l) => (
                <article key={l.sk}>
                  <small>
                    {clock(l.at)} IST · {l.scope} · {l.kind}
                  </small>
                  <h3>{l.event}</h3>
                  <div>
                    {name(l.actor)} {l.subject && "→ " + name(l.subject)}
                  </div>
                  {l.review && <p>Guide · {l.review}</p>}
                  {l.trip && <small>Trip {l.trip}</small>}
                </article>
              ))}
              {!show.length && <p>No matching events in this view.</p>}
              {!demo && !end && log.length >= 60 && (
                <button
                  disabled={busy}
                  onClick={async () => {
                    loading(true);
                    try {
                      const page = await call({
                        type: "history",
                        before: log.at(-1).sk,
                      });
                      more([...log, ...page]);
                      done(page.length < 60);
                    } catch (e) {
                      msg(e.message);
                    } finally {
                      loading(false);
                    }
                  }}
                >
                  Load earlier events
                </button>
              )}
              {err && <p role="alert">{err}</p>}
            </section>
          </div>
          <div>
            <section id="guide-fleet">
              <h2>Dispatches</h2>
              {data.shift && (
                <p>
                  Team shift · {data.shift.status} · {data.shift.received}{" "}
                  blankets received
                </p>
              )}
              {!teams.length && <p>No teams have been created.</p>}
              {teams.map((t) => (
                <article key={t.id}>
                  <h3>{t.name}</h3>
                  {t.stock.map((x, i) => (
                    <p key={i}>
                      {x.item} · {x.delivered} received · {x.free} free
                    </p>
                  ))}
                  {t.trips.map((x) => (
                    <div key={x.id}>
                      <b>
                        {x.q} {x.item} → {x.site || "Depot"}
                      </b>
                      <p>
                        {name(x.owner) || "Open"} · {x.status}
                        {x.proposal ? " · Change proposed" : ""}
                      </p>
                      <small>Trip {x.id}</small>
                    </div>
                  ))}
                </article>
              ))}
            </section>
            <section id="guide-people">
              <h2>Members &amp; access</h2>
              {owner ? (
                <>
                  <Invite refresh={refresh} invites={data.invites} />
                  <People onChange={refresh} roster={members} />
                </>
              ) : (
                members.map((m) => (
                  <article key={m.sub}>
                    <b>{m.email}</b>
                    <p>
                      {m.owner ? "Owner" : label(m.role) || label(m.requested)}{" "}
                      · {m.status}
                    </p>
                  </article>
                ))
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
