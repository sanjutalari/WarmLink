import React, { useState, useEffect, useRef } from "react";
import {
  Layers,
  Truck,
  Building2,
  Users,
  Share2,
  CheckCircle2,
  ArrowRight,
  MapPin,
  Radio,
  Route,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { post } from "./Login";
import { GoogleRoute, Ticket, Scan } from "./FieldTools";
import Guide, { jumpTo } from "./Guide.jsx";
import { GlassBar, ModeStrip, JourneyRail } from "./ui.jsx";
import "./relay.css";

const params = new URLSearchParams(location.search),
  room = params.get("room");
const players = {
  co: "Coordinator",
  maya: "Maya",
  dev: "Dev",
  staff: "Shelters",
};
const as = Object.hasOwn(players, params.get("as")) ? params.get("as") : "co";
const isVol = as === "maya" || as === "dev",
  staff = as === "staff";
const link = (id, role) =>
  location.origin + "/demo?room=" + id + "&as=" + role + "#relay";
function advice(s, t) {
  let title,
    detail,
    urgent = false;
  if (s.delivered === 100) {
    title = "All 100 team blankets received";
    detail =
      "Park received 60 from Dev plus 40 from the partner. Maya delivered the other 40 to Station.";
  } else if (!s.sent) {
    title =
      as === "co"
        ? "Check both capacities and dispatch"
        : "Waiting for coordinator dispatch";
    detail =
      "Maya can carry 40 and Dev can carry 60. Park needs all 100. Station still needs 40.";
  } else if (t?.status === "open") {
    title = "Collect " + t.q + " blankets";
    detail = "Check your count at Campus depot before leaving.";
  } else if (!s.trips.every((x) => x.status !== "open")) {
    title = "Waiting for both pickups";
    detail =
      "Each volunteer confirms their own collection. The next update comes from Park shelter.";
  } else if (!s.partner) {
    title = staff
      ? "Record the partner delivery at Park"
      : "Both loads are heading to Park";
    detail =
      "Shelter staff can now report the 40 blankets delivered by another group.";
  } else if (!s.redirected) {
    const declined = s.trips.some((x) => x.declined);
    urgent = as === "maya" || as === "co";
    title = declined
      ? "Route paused for coordinator review"
      : as === "maya"
        ? "Stop safely · 40 blankets needed at Station"
        : "Maya’s load can cover Station";
    detail = declined
      ? "The coordinator can recheck both destinations and send a fresh proposal."
      : "Park needs only 60 more. Dev has 60. Maya must accept before her route changes.";
  } else if (staff) {
    title = s.trips.some((x) => x.status === "arrived")
      ? "Check the physical count"
      : "Show the correct shelter QR";
    detail =
      "Switch between Park and Station below. Check-in alone does not count as a delivery.";
  } else if (isVol) {
    title = !t
      ? "Your delivery is confirmed"
      : t.status === "arrived"
        ? "Waiting for a shelter receipt"
        : "Next stop · " + s.sites[t.site].name;
    detail =
      t?.status === "moving"
        ? "At the door, scan the matching QR on the shelter phone."
        : "Staff confirm the number received. The board updates automatically.";
  } else {
    title = "Follow both receipts";
    detail =
      "Each volunteer scans their destination QR. Shelter staff count and confirm separately.";
  }
  return { title, detail, urgent, target: "relay", label: "View step" };
}
function Share({ id }) {
  const [role, select] = useState("maya"),
    [copied, set] = useState("");
  const url = link(id, role);
  return (
    <details className="rl-share">
      <summary>
        <Share2 size={16} /> Invite players
      </summary>
      <div>
        <h3>One room on four phones</h3>
        <p>
          Keep Coordinator here. Choose each role and scan with that player’s
          phone camera.
        </p>
        <select
          aria-label="Invite role"
          value={role}
          onChange={(e) => {
            select(e.target.value);
            set("");
          }}
        >
          {Object.entries(players).map(([k, n]) => (
            <option key={k} value={k}>
              {n}
            </option>
          ))}
        </select>
        <QRCodeSVG
          value={url}
          size={172}
          marginSize={3}
          title="Join rehearsal"
        />
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              set("Copied");
            } catch {
              set("Select the link below");
            }
          }}
        >
          {copied || "Copy player link"}
        </button>
        <input
          aria-label="Player link"
          value={url}
          readOnly
          onFocus={(e) => e.target.select()}
        />
        <small>
          Anyone with a link can switch roles. Sample data only. Room expires
          after 72 hours.
        </small>
      </div>
    </details>
  );
}
function Volunteer({ s, t, send }) {
  const site = t && s.sites[t.site];
  if (!t)
    return <h2>{s.sent ? "Receipt confirmed" : "Waiting for assignment"}</h2>;
  return (
    <>
      <h2>
        {players[as]} · {t.q} blankets
      </h2>
      {t.status === "open" ? (
        <>
          <p>
            Pickup at Campus depot for {site.name}. Verify the sample load with
            the desk.
          </p>
          <button className="primary" onClick={() => send("collect")}>
            Collect {t.q} blankets
          </button>
        </>
      ) : t.status === "arrived" ? (
        <p>
          QR verified at {site.name}. Ask staff to confirm {t.q} blankets.
        </p>
      ) : t.declined ? (
        <p>Stay stopped and contact the coordinator for another route.</p>
      ) : (
        <>
          {t.reason && (
            <div className="rl-alert" role="alert">
              <b>Route change · Park → Station</b>
              <p>
                Park needs 100. A partner delivered 40 and Dev has 60. Station
                still needs your full load of 40. Review while stopped.
              </p>
              <div className="rl-row">
                <button className="primary" onClick={() => send("accept")}>
                  Accept new route
                </button>
                <button onClick={() => send("decline")}>Decline</button>
              </div>
            </div>
          )}
          <p>
            <MapPin size={15} />{" "}
            {t.reason ? "Current stop until accepted" : "Destination"} ·{" "}
            <b>{site.name}</b>
          </p>
          {s.redirected && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send("scan", { code: e.currentTarget.elements.code.value });
              }}
            >
              <Scan />
              <div className="rl-row">
                <input
                  name="code"
                  inputMode="numeric"
                  aria-label="Shelter code"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  placeholder="6-digit code"
                  required
                />
                <button className="primary">Verify arrival</button>
              </div>
            </form>
          )}
          <GoogleRoute sample origin={s.origin} destination={site} />
        </>
      )}
    </>
  );
}
function Staff({ s, send }) {
  if (!s.partner)
    return (
      <>
        <h2>Park shelter</h2>
        <p>
          Another group has delivered 40 blankets. Confirm this only after both
          volunteers leave the depot.
        </p>
        <button
          className="primary"
          disabled={!s.sent || s.trips.some((t) => t.status === "open")}
          onClick={() => send("update")}
        >
          Record 40 from partner
        </button>
      </>
    );
  if (!s.redirected)
    return (
      <>
        <h2>Park now needs 60</h2>
        <p>Waiting for Maya to confirm the new stop before check-in.</p>
      </>
    );
  return (
    <>
      <h2>Receiving desks</h2>
      {s.sites.map((site, i) => {
        const t = s.trips.find((t) => t.site === i);
        return (
          <div className="rl-desk" key={site.name}>
            <strong>
              {site.name} ·{" "}
              {t ? players[t.name] + " / " + t.q : site.received + " received"}
            </strong>
            {site.code ? (
              <Ticket code={site.code} label="Show to volunteer" />
            ) : t ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  send("receipt", {
                    carrier: t.name,
                    q: Number(e.currentTarget.elements.q.value),
                  });
                }}
              >
                <p>QR verified. Count the blankets before confirming.</p>
                <div className="rl-row">
                  <input
                    name="q"
                    aria-label={site.name + " count"}
                    type="number"
                    min="1"
                    max="100"
                    required
                    placeholder="Count"
                  />
                  <button className="primary">Confirm {players[t.name]}</button>
                </div>
              </form>
            ) : (
              <CheckCircle2 />
            )}
          </div>
        );
      })}
    </>
  );
}
function Coordinator({ s, send }) {
  return (
    <>
      <h2>{!s.sent ? "Check volunteer capacity" : "Dispatch board"}</h2>
      {["maya", "dev"].map((k, i) => {
        const t = s.trips.find((t) => t.name === k);
        return (
          <div key={k} className="rl-driver">
            <span>
              <Truck size={20} />
            </span>
            <div>
              <strong>
                {players[k]} · {i ? 60 : 40} blankets
              </strong>
              <small>
                {!s.sent
                  ? "Available · Campus depot"
                  : !t
                    ? "Receipt confirmed"
                    : t.reason
                      ? "Reroute waiting for Maya"
                      : t.declined
                        ? "Declined · Review needed"
                        : {
                            open: "Awaiting pickup",
                            moving: "En route",
                            arrived: "QR verified",
                          }[t.status]}
              </small>
            </div>
            <b>
              {
                (t
                  ? s.sites[t.site].name
                  : !s.sent || i
                    ? "Park"
                    : "Station"
                ).split(" ")[0]
              }
            </b>
          </div>
        );
      })}
      {!s.sent && (
        <>
          <p>
            Park needs 100 first. Both volunteers fit their loads exactly.
            Station still needs 40.
          </p>
          <button className="primary" onClick={() => send("dispatch")}>
            Assign both to Park <ArrowRight />
          </button>
        </>
      )}
      {s.trips.some((t) => t.declined) && (
        <button onClick={() => send("retry")}>Review and resend</button>
      )}
      {s.partner && (
        <p>
          40 delivered by a partner + Dev’s 60 cover Park. Maya’s 40 can fill
          Station’s gap.
        </p>
      )}
    </>
  );
}
function Evidence({ version }) {
  const [record, set] = useState(),
    [error, msg] = useState(""),
    [busy, wait] = useState(false);
  async function refresh() {
    wait(true);
    msg("");
    try {
      set(await post({ type: "proof", as, room }, "/relay"));
    } catch (e) {
      msg(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="rl-notes evidence">
      <small className="rl-eyebrow">Behind this rehearsal</small>
      <h2>Verify the live record</h2>
      <p>Read the saved room again and compare it with the screen.</p>
      <button className="primary" onClick={refresh} disabled={busy}>
        {busy ? "Checking…" : "Verify AWS activity"}
      </button>
      {error && <p role="alert">{error}</p>}
      {record && (
        <div role="status">
          <div className="rl-site">
            <b>{record.hosted ? "AWS Lambda" : "Local server"}</b>
            <p>
              {record.hosted
                ? "Request handled in " + record.region
                : "Local rehearsal"}
            </p>
          </div>
          <div className="rl-site">
            <b>{record.hosted ? "Amazon DynamoDB" : "DynamoDB Local"}</b>
            <p>
              Saved v{record.version} · {record.received} team blankets received
            </p>
            <small>
              {record.version === version
                ? "Matches this screen"
                : "Room updated. Verify again."}
            </small>
          </div>
          {record.hosted && (
            <div className="rl-site">
              <b>Amazon EventBridge</b>
              <p>
                {record.checkedAt
                  ? "Last team review · " +
                    new Date(record.checkedAt).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    }) +
                    " IST"
                  : "Waiting for the next review"}
              </p>
              <small>
                The scheduler checks real teams. This room uses sample data.
              </small>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
export default function Relay() {
  const [s, set] = useState(null),
    [busy, lock] = useState(false),
    [error, msg] = useState(""),
    [offline, warn] = useState(false);
  const writing = useRef(false);
  const commit = (x) => set((prev) => (!prev || x.v > prev.v ? x : prev));
  useEffect(() => {
    let done = false,
      reading = false;
    async function load() {
      if (done || reading || writing.current || document.hidden) return;
      reading = true;
      try {
        const x = await post(
          { type: room ? "read" : "new", room, as },
          "/relay",
        );
        if (!done) {
          if (!room) location.replace(link(x.id, as));
          else {
            commit(x);
            warn(false);
          }
        }
      } catch (e) {
        if (!done) {
          warn(true);
          if (!s && (!room || e.message.includes("expired"))) msg(e.message);
        }
      } finally {
        reading = false;
      }
    }
    load();
    const timer = room && setInterval(load, 3300);
    document.addEventListener("visibilitychange", load);
    return () => {
      done = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);
  async function send(type, data = {}) {
    if (writing.current) return;
    writing.current = true;
    lock(true);
    msg("");
    try {
      commit(await post({ type, room, v: s.v, as, ...data }, "/relay"));
      warn(false);
    } catch (e) {
      msg(e.message);
      try {
        commit(await post({ type: "read", room, as }, "/relay"));
      } catch {
        warn(true);
      }
    } finally {
      writing.current = false;
      lock(false);
    }
  }
  if (!s)
    return (
      <main className="wrap">
        <h2>{error || (offline ? "Connection lost" : "Opening the relay…")}</h2>
        <a href="/demo#relay">New rehearsal</a>
      </main>
    );
  const t = s.trips.find((t) => t.name === as),
    tip = advice(s, t),
    done = s.delivered === 100;
  const stage = done ? 4 : s.redirected ? 3 : s.partner ? 2 : s.sent ? 1 : 0;
  return (
    <div className="rl">
      <GlassBar
        brandLabel="WarmLink"
        brandHref="/demo"
        right={<Share id={room} />}
      />
      <main className="rl-wrap">
        <div className="rl-title">
          <div>
            <small>
              <Radio size={14} /> {offline ? "Reconnecting" : "Shared demo"} ·
              Delhi · Sample data
            </small>
            <h1>{done ? "Both shelters covered" : "Winter relay"}</h1>
          </div>
          <a href="/demo#relay">New room</a>
        </div>
        <ModeStrip
          active="relay"
          modes={[
            { key: "shift", label: "Shift", icon: Layers, href: "/demo" },
            { key: "relay", label: "4-person relay", icon: Users, href: "/demo#relay" },
            { key: "network", label: "Dispatch network", icon: Route, href: "/demo#network" },
            { key: "admin", label: "Admin", icon: CheckCircle2, href: "/demo#admin" },
          ]}
        />
        <div className="rl-tabs">
          {Object.entries(players).map(([k, n], i) => {
            const Icon = [Users, Truck, Truck, Building2][i];
            return (
              <a
                key={k}
                aria-current={as === k ? "page" : undefined}
                href={link(room, k)}
              >
                <Icon size={17} />
                {n}
              </a>
            );
          })}
        </div>
        <JourneyRail
          steps={["Assign", "Collect", "Reroute", "Verify", "Impact"]}
          currentIndex={stage}
        />
        <Guide
          board={{ ...s, relay: true }}
          role={as}
          demo
          advice={tip}
          go={jumpTo}
        />
        {done && (
          <div className="rl-win">
            <CheckCircle2 />
            <div>
              <h2>100 of 100 delivered · 40 redirected</h2>With fixed routes,
              only 60 team blankets would fit at Park. Rerouting covered 40 more
              at Station. Including the partner’s 40, both shelters received all
              140 requested.
            </div>
          </div>
        )}
        <div className="rl-grid">
          <div>
            <section className="rl-box" id="guide-relay">
              <small className="rl-eyebrow">
                {isVol
                  ? "Volunteer · " + players[as]
                  : staff
                    ? "Shelter staff · Two desks"
                    : "Coordinator · Campus depot"}
              </small>
              <fieldset disabled={busy || offline}>
                {isVol ? (
                  <Volunteer {...{ s, t, send }} />
                ) : staff ? (
                  <Staff {...{ s, send }} />
                ) : (
                  <Coordinator {...{ s, send }} />
                )}
                {error && (
                  <p className="rl-alert" role="alert">
                    {error}
                  </p>
                )}
                {offline && (
                  <p role="alert">Waiting for the latest room data…</p>
                )}
              </fieldset>
            </section>
          </div>
          <div>
            <section className="rl-box">
              <small className="rl-eyebrow">Shelter coverage</small>
              <div className="rl-total">
                <b>{s.delivered}</b> / 100 team blankets received
              </div>
              {s.sites.map((z, i) => {
                const partner = !i && s.partner ? 40 : 0,
                  total = z.target + partner;
                return (
                  <div className="rl-site" key={i}>
                    <div className="rl-row">
                      <strong>{z.name}</strong>
                      <b>
                        {z.received + partner} / {total}
                      </b>
                    </div>
                    <div className="rl-meter">
                      <span
                        style={{
                          width: ((z.received + partner) * 100) / total + "%",
                        }}
                      />
                      <i style={{ width: (z.inbound * 100) / total + "%" }} />
                    </div>
                    <small>
                      {z.received} received{partner ? " + 40 partner" : ""} ·{" "}
                      {z.inbound} assigned
                      {z.inbound > z.target ? " · 40 surplus" : ""}
                    </small>
                  </div>
                );
              })}
            </section>
            <section className="rl-box">
              <small className="rl-eyebrow">Activity · v{s.v}</small>
              {s.log.slice(0, 5).map((l, i) => (
                <div key={i} className="rl-log">
                  <time>{new Date(l.at).toLocaleTimeString("en-GB")}</time>
                  {l.event}
                </div>
              ))}
            </section>
          </div>
        </div>
        <Evidence version={s.v} />
        <details className="rl-notes">
          <summary>How to play with four people</summary>
          <p>
            Open Invite players and share one link per actor. A single person
            can also use the four tabs. The shelter actor runs both desks. Keep
            all screens open for updates.
          </p>
          <p>
            Assign both loads → collect on each volunteer phone → record the
            partner delivery at Park → Maya reviews while stopped and accepts →
            both volunteers scan their own shelter QR → staff count and confirm.
            Use the six digits if a camera is unavailable.
          </p>
        </details>
        <p className="rl-foot">
          Simulation only · Shared for 72 hours ·{" "}
          <a href="/demo#network">Dispatch network</a> ·{" "}
          <a href="/">Team sign-in</a>
        </p>
      </main>
    </div>
  );
}
