import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  Box,
  Truck,
  Route,
  ChartNoAxesCombined,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  MapPin,
  Clock3,
  Warehouse,
  HeartHandshake,
  Building2,
  PackageCheck,
  ArrowLeftRight,
  Plus,
  History as Log,
  Download,
  Maximize2,
  Check,
  Users,
  RefreshCw,
  Link2,
  CalendarDays,
  Layers,
  CheckCircle2,
  CircleAlert,
  Navigation,
  BookOpen,
  Activity,
} from "lucide-react";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/lora";
import { flushSync } from "react-dom";
import "./theme.css";
import "./style.css";
import { MotionRoot, GlassBar, ModeStrip, JourneyRail, MotionStage, PineDivider } from "./ui.jsx";
import RouteMap from "./RouteMap";
import { Fields, History, Compare, Impact, Icon, Modal, csv } from "./AppParts";
import { plan, names, clock, need, net, sum, stale } from "../api/policy.mjs";
import Network, { PublicNeeds } from "./Network";
import Guide from "./Guide.jsx";
import Relay from "./Relay.jsx";
import Admin from "./Admin.jsx";
import { Ticket, Scan, Voice } from "./FieldTools";
import { Gate, account, demo, AccountPanel, SignOut } from "./Login";
const roles = {
  co: "Coordinator",
  lead: "Collection lead",
  maya: "Maya · Volunteer",
  dev: "Dev · Volunteer",
  s0: "AIIMS staff",
  s1: "Safdarjung staff",
  s2: "Green Park staff",
};
const kinds = {
  change: ["Route change", "100 in transit · 40 to redirect"],
  ready: ["Competing claims", "Open offer · two volunteers"],
  drive: ["Original route", "On the road · update a shelter"],
  stock: ["Plan from stock", "100 blankets · no offer yet"],
  empty: ["Blank shift", "Add stock and shelter requests"],
};
const idFromUrl = () => new URLSearchParams(location.search).get("shift");
let id = demo ? idFromUrl() || localStorage.getItem("wlshift") : null;
async function api(role, action) {
  const resp = await fetch(
    demo ? "/api?id=" + id + "&role=" + role : "/team",
    action
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(action),
        }
      : {},
  );
  const d = await resp.json();
  if (!demo && (resp.status === 401 || resp.status === 403)) {
    location.replace("/");
    throw Error("Session ended");
  }
  if (!demo && !action && resp.ok) {
    if (d.sessionRole !== account.role) {
      location.reload();
      throw Error("Assignment changed");
    }
    if (id?.startsWith("TEAM#") && id !== d.id) location.reload();
    id = d.id;
    if (d.run?.owner)
      roles[d.run.owner] = "Volunteer " + d.run.owner.slice(2, 8);
  }
  if (!resp.ok)
    throw Object.assign(Error(d.error), { known: resp.status < 500 });
  return d;
}
function useShift() {
  const [role, setRole] = useState(
      demo ? sessionStorage.getItem("wlrole") || "co" : account.role,
    ),
    [s, set] = useState(null),
    [err, error] = useState(""),
    [offline, off] = useState(false),
    [busy, wait] = useState(false),
    [flash, msg] = useState(""),
    [page, go] = useState("Overview"),
    [modal, show] = useState(""),
    [retry, setRetry] = useState(null);
  const lock = useRef(false),
    timer = useRef(),
    base = useRef();
  function toast(x) {
    msg(x);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => msg(""), 4000);
  }
  function open(k) {
    error("");
    show(k);
    base.current = s?.v;
  }
  function nav(x) {
    open("");
    go(x);
    scrollTo(0, 0);
  }
  function change(x) {
    sessionStorage.setItem("wlrole", x);
    set(null);
    setRole(x);
    nav(
      x === "co"
        ? "Overview"
        : x === "lead"
          ? "Inventory"
          : x.startsWith("s")
            ? "My shelter"
            : "Dispatch",
    );
  }
  async function start(kind) {
    try {
      const a = await api(role, { type: "new", kind });
      localStorage.setItem("wlshift", a.id);
      sessionStorage.setItem("wlrole", "co");
      location.replace("/demo?shift=" + a.id);
    } catch (e) {
      error(e.message);
      off(true);
    }
  }
  useEffect(() => {
    let active = true;
    if (demo && !id) {
      start("change");
      return;
    }
    if (demo && !idFromUrl())
      history.replaceState(null, "", "/demo?shift=" + id);
    async function load() {
      try {
        const z = await api(role);
        if (active) {
          set((old) => (old && old.v > z.v ? old : z));
          off(false);
        }
      } catch (e) {
        if (active) {
          off(true);
          if (e.known) error(e.message);
        }
      }
    }
    load();
    const interval = setInterval(
      () => {
        if (!document.hidden) load();
      },
      demo ? 5000 : 9000,
    );
    window.addEventListener("focus", load);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener("focus", load);
    };
  }, [role]);
  async function send(a, exact = false) {
    if (lock.current) return;
    const body = exact
      ? a
      : { ...a, id, v: modal ? base.current : s.v, op: crypto.randomUUID() };
    lock.current = true;
    wait(true);
    error("");
    try {
      const result = await api(role, body);
      if (a.type === "reopen") {
        location.reload();
        return;
      }
      setRetry(null);
      show("");
      toast(result.message);
      const z = await api(role);
      set((prev) => (prev && prev.v > z.v ? prev : z));
      off(false);
    } catch (e) {
      if (!e.known) {
        setRetry(body);
        error("No confirmation yet. Check this update before continuing.");
      } else {
        setRetry(null);
        show("");
        error(e.message);
        try {
          set(await api(role));
        } catch {
          off(true);
        }
      }
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return {
    role,
    s,
    err,
    offline,
    busy,
    flash,
    page,
    modal,
    nav,
    open,
    change,
    start,
    send,
    toast,
    retry,
  };
}
function App() {
  const {
    role,
    s,
    err,
    offline,
    busy,
    flash,
    page,
    modal,
    nav,
    open,
    change,
    start,
    send,
    toast,
    retry,
  } = useShift();
  const [qty, setQty] = useState(100),
    [filter, filterBy] = useState("all");
  const [tick, setTick] = useState(Date.now());
  useEffect(() => {
    if (!s?.run?.expires) return;
    const t = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, [s?.run?.expires]);
  if (!s)
    return (
      <main>
        <h2>WarmLink</h2>
        <p>{err || "Opening your shift…"}</p>
        {offline && (
          <>
            <button onClick={() => location.reload()}>Reconnect</button>
            {demo && err && (
              <button className="primary" onClick={() => start("change")}>
                Start a fresh demo
              </button>
            )}
          </>
        )}
      </main>
    );
  const r = s.run,
    co = role === "co",
    lead = role === "lead",
    staff = role.startsWith("s"),
    vol = role.startsWith("v:") || role === "maya" || role === "dev",
    owner = r?.owner === role,
    si = Number(role[1]);
  const unit = (i) => r?.units[i] || 0;
  const gap = (i) => Math.max(0, need(s.sites[i]) - unit(i));
  const extra = sum(s.sites.map((z, i) => Math.max(0, unit(i) - need(z))));
  const openCount = sum(s.sites.map((_, i) => gap(i)));
  const suggested =
    r?.status === "moving"
      ? plan(
          s.sites,
          s.carried,
          s.at > r.start && !r.from ? Math.max(s.at, r.stops[0].arrive) : s.at,
          s.at > r.start && !r.from ? r.stops[0].i + 1 : r.from,
          r.units,
        )
      : null;
  const p =
    r?.pending ||
    (suggested &&
    sum(suggested.units) > 0 &&
    suggested.units.some((v, i) => v !== unit(i))
      ? suggested
      : null);
  const preview = plan(
    s.sites,
    Math.min(s.free, Math.max(0, Math.floor(qty || 0))),
    s.team ? s.at : Math.max(1085, s.at),
  );
  const detail = (i) => (i < 0 ? nav("Inventory") : open("site" + i));
  const menu = co
    ? ["Overview", "Dispatch", "Inventory", "Impact"]
    : staff
      ? ["My shelter", "History"]
      : lead
        ? ["Inventory", "Dispatch", "History"]
        : ["Dispatch", "History"];
  const current = menu.includes(page) ? page : menu[0];
  const icons = {
    Overview: LayoutDashboard,
    Inventory: Box,
    Dispatch: Route,
    Impact: ChartNoAxesCombined,
    History: Log,
    "My shelter": Building2,
  };
  const title = {
    Overview: "Shift overview",
    Dispatch: vol ? "My deliveries" : "Dispatch board",
    Inventory: "Depot inventory",
    Impact: "Impact & replay",
    History: "Activity log",
    "My shelter": names[si],
  };
  if (!demo && vol) roles[role] = "Volunteer";
  const showRole = (who) =>
    !demo ? (
      <small>Next action · {who === "maya" ? "Volunteer" : roles[who]}</small>
    ) : (
      <button className="primary" onClick={() => change(who)}>
        Continue as {roles[who]} <ArrowRight />
      </button>
    );
  const switcher = !demo ? (
    <SignOut />
  ) : (
    <button onClick={() => open("roles")}>
      <Users />
      Switch role
    </button>
  );
  const planButton = (
    <button
      className="primary"
      onClick={() => {
        setQty(s.free);
        open("plan");
      }}
    >
      <Plus />
      Plan delivery
    </button>
  );
  const routeBtn = (
    <button className="primary" onClick={() => open("proposal")}>
      {r?.pending ? "Review proposal" : "Review change"}
      <ArrowRight />
    </button>
  );
  const remaining = Math.max(0, Math.ceil(((r?.expires || 0) - tick) / 1000));
  const action = (type, label, primary = false) => (
    <button className={primary ? "primary" : ""} onClick={() => send({ type })}>
      {label}
    </button>
  );
  const slot = r?.stops[0];
  const nextRole =
    r?.status === "arrived"
      ? "s" + slot.i
      : r?.status === "claimed" || r?.status === "returning"
        ? "lead"
        : r?.owner || "maya";
  const status = {
    offered: "Open for pickup",
    claimed: "Reserved",
    moving: "In transit",
    arrived: "Awaiting receipt",
    returning: "Return required",
  };
  function sitePanel(i) {
    const z = s.sites[i];
    return (
      <>
        <div className="row">
          Total target<b className="push">{z.target}</b>
        </div>
        <div className="row">
          Other donations<b className="push">{z.external}</b>
        </div>
        <div className="row">
          Received through WarmLink<b className="push">{z.received}</b>
        </div>
        <div className="row">
          Incoming<b className="push">{unit(i)}</b>
        </div>
        <div className="row">
          Unassigned need<b className="push">{gap(i)}</b>
        </div>
        <p>
          {z.open
            ? "Accepting until " + clock(z.deadline)
            : "Closed for deliveries"}{" "}
          · Updated {clock(z.verified)}
        </p>
        {unit(i) > need(z) && (
          <p className="notice">
            {unit(i) - need(z)} extra incoming. Review before handoff.
          </p>
        )}
        {!s.closed &&
          (role === "s" + i ? (
            <button className="primary" onClick={() => open("edit")}>
              Update requirement
            </button>
          ) : (
            showRole("s" + i)
          ))}
      </>
    );
  }
  const dispatch = (
    <section className="card">
      <header>
        <h2>{r ? "Run " + r.id : "Pickup board"}</h2>
        {r && <span className="tag">{status[r.status]}</span>}
      </header>
      {!r ? (
        <>
          <p>
            {s.closed
              ? "This shift is closed."
              : "No active pickup. The coordinator can publish a delivery from available stock."}
          </p>
          {!s.closed &&
            (co && s.free
              ? planButton
              : !co
                ? showRole("co")
                : showRole("lead"))}
        </>
      ) : (
        <>
          <div className="row">
            <Icon I={Truck} />
            <div>
              <b>Campus depot · {r.qty} blankets</b>
              <small>
                {r.owner ? roles[r.owner] : "Waiting for a volunteer"}
              </small>
            </div>
          </div>
          {r.stops.map((z, j) => (
            <div className="row" key={z.i}>
              <span className="letter">{"ABC"[z.i]}</span>
              <div>
                <b>{names[z.i]}</b>
                <small>
                  {!j && r.status === "arrived"
                    ? "Arrived"
                    : "ETA " + clock(z.arrive)}{" "}
                  · Needs {need(s.sites[z.i])}
                </small>
              </div>
              <b className="push">{z.q} blankets</b>
            </div>
          ))}
          <div className="actions">
            {r.status === "offered" &&
              (vol ? (
                <button className="primary" onClick={() => open("claim")}>
                  Claim pickup
                </button>
              ) : (
                showRole("maya")
              ))}
            {r.status === "claimed" && (
              <>
                <p className="notice full">
                  {remaining
                    ? "Claim expires in " +
                      Math.floor(remaining / 60) +
                      ":" +
                      String(remaining % 60).padStart(2, "0")
                    : "Hold ended. The offer reopens automatically."}
                  {remaining && r.code ? " · Pickup code " + r.code : ""}
                </p>
                {owner && r.code && remaining > 0 && <Ticket code={r.code} />}
                {lead ? (
                  <button
                    className="primary"
                    disabled={!remaining}
                    onClick={() => open("pickup")}
                  >
                    Verify pickup
                  </button>
                ) : remaining ? (
                  showRole("lead")
                ) : !co && !owner ? (
                  showRole("co")
                ) : null}
                {(co || owner) && action("release", "Release claim")}
                {vol &&
                  !owner &&
                  (r.waiting ? (
                    action("release", "Leave standby")
                  ) : (
                    <button onClick={() => open("standby")}>
                      Join standby
                    </button>
                  ))}
                {!!r.backups && <small>{r.backups} on standby</small>}
              </>
            )}
            {["claimed", "offered"].includes(r.status) &&
              (co || lead) &&
              action("cancel", "Cancel offer")}
            {r.status === "moving" && (
              <>
                {s.carried > sum(r.units) && (
                  <p className="notice full">
                    {s.carried - sum(r.units)} still on board without a
                    destination. Reassign or return to the depot.
                  </p>
                )}
                {p && (co || (r.pending && owner)) && routeBtn}
                {!owner && showRole(r.owner)}
                {owner &&
                  !r.pending &&
                  action("arrive", "Mark arrival at " + "ABC"[slot.i], true)}
                {owner && !r.pending && (
                  <button onClick={() => open("back")}>Return to depot</button>
                )}
                {owner && p && !r.pending && showRole("co")}
              </>
            )}
            {r.status === "arrived" &&
              (role === nextRole ? (
                <button className="primary" onClick={() => open("receipt")}>
                  Confirm receipt
                </button>
              ) : (
                showRole(nextRole)
              ))}
            {r.status === "arrived" && owner && (
              <button onClick={() => open("back")}>Staff unavailable</button>
            )}
            {r.status === "returning" &&
              (lead ? (
                <button className="primary" onClick={() => open("return")}>
                  Reconcile return
                </button>
              ) : (
                showRole("lead")
              ))}
          </div>
        </>
      )}
    </section>
  );
  const map = (
    <section className="card mapcard">
      <header>
        <h2>Delivery route</h2>
        <div className="inline">
          {r && <span className="tag">Run {r.id}</span>}
          <button
            className="sq"
            aria-label="Expand route"
            onClick={() => open("map")}
          >
            <Maximize2 />
          </button>
        </div>
      </header>
      <RouteMap run={r} p={p} detail={detail} />
      <div className="legend">
        <span>Current route</span>
        <span>Proposed</span>
        <small>Schematic map</small>
      </div>
      {r && (
        <button
          className="driver"
          onClick={() => {
            if (co || lead) nav("Dispatch");
            else open(demo ? "roles" : "account");
          }}
        >
          <Icon I={Truck} />
          <div>
            <b>
              {r.owner
                ? roles[r.owner].split(" ·")[0] + " · " + status[r.status]
                : status[r.status]}
            </b>
            <small>
              {r.stops.length} stops left · {r.qty} blanket pickup
            </small>
          </div>
          <ChevronRight className="push" />
        </button>
      )}
    </section>
  );
  const needs = (
    <section className="card needs">
      <header>
        <h2>Shelter needs</h2>
        <select
          aria-label="Filter shelters"
          value={filter}
          onChange={(e) => filterBy(e.target.value)}
        >
          <option value="all">All shelters</option>
          <option value="gap">Shortage</option>
          <option value="extra">Surplus</option>
          <option value="stale">Outdated</option>
        </select>
      </header>
      {s.sites.map((z, i) => {
        const surplus = unit(i) - need(z);
        if (
          (filter === "gap" && !gap(i)) ||
          (filter === "extra" && surplus <= 0) ||
          (filter === "stale" && !stale(z, s.at))
        )
          return null;
        return (
          <button key={i} className="shelter" onClick={() => detail(i)}>
            <span className="letter">{"ABC"[i]}</span>
            <div className="grow">
              <header>
                <b>{names[i]}</b>
                <span
                  className={
                    "tag " + (surplus > 0 ? "orange" : gap(i) ? "red" : "")
                  }
                >
                  {!z.open
                    ? "Closed"
                    : stale(z, s.at)
                      ? "Outdated"
                      : surplus > 0
                        ? surplus + " extra"
                        : gap(i)
                          ? gap(i) + " short"
                          : unit(i)
                            ? "On track"
                            : need(z) === 0
                              ? "Covered"
                              : "Open"}
                </span>
              </header>
              <div className="track">
                <div
                  style={{
                    width:
                      (z.target
                        ? Math.min(
                            100,
                            ((z.external + z.received) * 100) / z.target,
                          )
                        : 0) + "%",
                  }}
                />
                {z.target > 0 && (
                  <div
                    className="striped"
                    style={{
                      width:
                        (Math.min(unit(i), need(z)) * 100) / z.target + "%",
                    }}
                  />
                )}
              </div>
              <header>
                <small>
                  {need(z)} needed · {unit(i)} incoming
                </small>
                <small>By {clock(z.deadline)}</small>
              </header>
            </div>
            <ChevronRight />
          </button>
        );
      })}
      {filter !== "all" &&
        !s.sites.some((z, i) =>
          filter === "gap"
            ? gap(i) > 0
            : filter === "extra"
              ? unit(i) > need(z)
              : stale(z, s.at),
        ) && <p>No shelters match this filter.</p>}
      {filter !== "all" && (
        <button className="text" onClick={() => filterBy("all")}>
          Show all shelters
        </button>
      )}
      <div className="legend counts">
        <span>Supplied</span>
        <span>Incoming</span>
        <span>Open gap</span>
      </div>
    </section>
  );
  const overview = (
    <>
      {p && (
        <div className="banner">
          <Icon I={ArrowLeftRight} color="orange" />
          <div className="grow">
            <h3>
              {r.pending
                ? "Waiting for volunteer approval"
                : extra
                  ? extra + " blankets can be redirected"
                  : "A route change is available"}
            </h3>
            <span>
              {r.pending
                ? "The original route stays active until " +
                  roles[r.owner].split(" ")[0] +
                  " accepts."
                : names[p.units.findIndex((q, i) => q > unit(i))]
                  ? names[p.units.findIndex((q, i) => q > unit(i))] +
                    " has an open request. Review the revised delivery plan."
                  : "Review outstanding commitments and depot returns."}
            </span>
          </div>
          {routeBtn}
        </div>
      )}
      <div className="metrics">
        {[
          [Warehouse, "Available", s.free, "At campus depot", "green"],
          [Truck, "In transit", s.carried, "With volunteers", "blue"],
          [
            HeartHandshake,
            "Unmet need",
            openCount,
            "Without a delivery",
            "orange",
          ],
          [
            PackageCheck,
            "Delivered",
            s.received,
            "Shelter confirmed",
            "purple",
          ],
        ].map(([I, n, q, sub, color]) => (
          <div className="metric" key={n}>
            <Icon I={I} color={color} />
            <div>
              <span>{n}</span>
              <strong>{q}</strong>
              <small>{sub}</small>
            </div>
          </div>
        ))}
      </div>
      <div className="dual">
        {map}
        {needs}
      </div>
      <div className="dual low">
        <History s={s} />
        <div className="art">
          <div>
            {!demo ? (
              <>
                <span>COORDINATOR</span>
                <h2>Team access</h2>
                <p>Approve new members and review site assignments.</p>
                {account.owner && (
                  <button
                    className="primary"
                    onClick={() => (location.hash = "admin")}
                  >
                    Admin centre
                  </button>
                )}
                <button onClick={() => open("account")}>
                  Manage team <Users />
                </button>
              </>
            ) : (
              <>
                <span>DEMO WORKSPACE</span>
                <h2>Walk through a shift</h2>
                <p>Try a pickup race or start a new delivery.</p>
                <button onClick={() => open("demo")}>
                  Choose scenario <ArrowRight />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
  const inventory = (
    <div className="dual">
      <section className="card">
        <header>
          <h2>Campus depot</h2>
          <span className="tag">{s.stock} usable</span>
        </header>
        {[
          ["Available", s.free],
          ["Reserved for pickup", s.reserved],
          ["In transit", s.carried],
          ["Confirmed at shelters", s.received],
          ["Quarantined", s.damaged],
          ["Rejected at intake", s.excluded],
        ].map(([n, v]) => (
          <div key={n} className="row">
            {n}
            <b className="push">{v}</b>
          </div>
        ))}
        {!s.closed &&
          (lead ? (
            <button className="primary" onClick={() => open("batch")}>
              <Plus />
              Record batch
            </button>
          ) : (
            showRole("lead")
          ))}
      </section>
      <div className="stack">
        <section className="card">
          <h2>Donation batches</h2>
          {!s.batches.length && <p>No donations recorded.</p>}
          {s.batches.map((z) => (
            <div className="row" key={z.id}>
              <Box />
              <b>{z.id}</b>
              <span className="push">
                {z.q} usable · {z.bad} rejected
              </span>
            </div>
          ))}
        </section>
        {dispatch}
      </div>
    </div>
  );
  const dialogs = {
    account: ["My account", <AccountPanel />],
    help: [
      "Walk through WarmLink",
      <>
        <p>
          This is a shared local simulation. The clock advances with each stop.
          Use the name in the top bar to switch roles.
        </p>
        <div className="row">
          <span className="letter">1</span>
          <div>
            <b>Review the change</b>
            <small>
              As coordinator, offer Green Park the spare 40. See the 15-minute
              detour before sending.
            </small>
          </div>
        </div>
        <div className="row">
          <span className="letter">2</span>
          <div>
            <b>Accept as Maya</b>
            <small>
              Review the proposal after stopping and accept. Mark arrival at A.
            </small>
          </div>
        </div>
        <div className="row">
          <span className="letter">3</span>
          <div>
            <b>Switch to each shelter</b>
            <small>
              Confirm 20 at A, then 40 each at B and C. Return to Maya between
              stops.
            </small>
          </div>
        </div>
        <div className="row">
          <span className="letter">4</span>
          <div>
            <b>Check the outcome</b>
            <small>
              Switch to coordinator and open Impact to compare receipts and
              replay scenarios.
            </small>
          </div>
        </div>
        <button className="primary full" onClick={() => start("change")}>
          Start a fresh walkthrough <ArrowRight />
        </button>
      </>,
    ],
    roles: [
      "Switch demo role",
      <>
        <p>
          Explore this shift as another member. All demo roles share the same
          stock.
        </p>
        {Object.entries(roles).map(([k, v]) => (
          <button className="choice" key={k} onClick={() => change(k)}>
            {v}
            {k === role ? <Check /> : <ChevronRight />}
          </button>
        ))}
      </>,
    ],
    demo: [
      "Demo scenarios",
      <>
        <p>
          Start a separate simulated shift. Your current shift stays at its
          existing link.
        </p>
        {Object.entries(kinds).map(([k, [v, d]]) => (
          <button key={k} className="choice" onClick={() => start(k)}>
            <div>
              {v}
              <small>{d}</small>
            </div>
            <ChevronRight />
          </button>
        ))}
        <button
          className="full"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(location.href);
              toast("Link copied for another tab on this computer");
              open("");
            } catch {
              prompt("Copy shift URL", location.href);
            }
          }}
        >
          <Link2 />
          Copy current shift link
        </button>
      </>,
    ],
    batch: [
      "Record a blanket batch",
      <Fields
        fields={[
          ["q", "Usable blankets", 1],
          ["bad", "Rejected units", 0],
        ]}
        button="Save batch"
        submit={(a) => send({ ...a, type: "add" })}
      />,
    ],
    map: [
      "South Delhi · schematic",
      <>
        <RouteMap run={r} p={p} detail={detail} large />
        <p>
          Illustrative streets and travel times. Select a pin to view details.
        </p>
      </>,
    ],
    plan: [
      "Plan a delivery",
      <>
        <p>
          Split available stock by lowest coverage first. Each stop allows five
          minutes for handoff.
        </p>
        <label className="field">
          Carrying limit · {s.free} available
          <input
            type="number"
            min="1"
            max={s.free}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
        </label>
        {preview.stops.map((x) => (
          <div className="row" key={x.i}>
            <div>
              <b>{names[x.i]}</b>
              <small>Arrive {clock(x.arrive)}</small>
            </div>
            <b className="push">{x.q} blankets</b>
          </div>
        ))}
        {!preview.stops.length ? (
          <p className="notice">
            No reachable open requests. Check stock, deadlines and site reports.
          </p>
        ) : (
          <p>
            Depot return {clock(preview.end)} · {openCount - sum(preview.units)}{" "}
            still unassigned
          </p>
        )}
        <button
          className="primary full"
          disabled={
            !sum(preview.units) || !Number.isInteger(+qty) || +qty > s.free
          }
          onClick={() => send({ type: "offer", q: +qty })}
        >
          Publish pickup · {sum(preview.units)} blankets
        </button>
      </>,
    ],
    back: [
      "Return remaining blankets?",
      <>
        <p>
          End the stops and keep {s.carried} blankets with you until the lead
          confirms return.
        </p>
        {action("back", "Return to depot", true)}
      </>,
    ],
    close: [
      "Close shift?",
      <>
        <p>
          {openCount} units remain unassigned. The ledger will become read-only.
        </p>
        {action("close", "Confirm close", true)}
      </>,
    ],
    standby: [
      "Join standby",
      <Fields
        fields={[["capacity", "How many blankets can you carry?", r?.qty]]}
        button="Confirm standby"
        submit={(a) => send({ ...a, type: "standby" })}
      >
        <p>
          If the hold ends, the next backup has 10 minutes to collect. Check
          this screen for your code.
        </p>
      </Fields>,
    ],
    claim: [
      "Claim pickup",
      <Fields
        fields={[["capacity", "How many blankets can you carry?", r?.qty]]}
        button="Confirm claim"
        submit={(a) => send({ ...a, type: "claim" })}
      >
        <p>
          Collect within ten minutes. The collection lead verifies your code.
        </p>
      </Fields>,
    ],
    pickup: [
      "Check physical handover",
      <Fields
        fields={[
          ["code", "Code shown by volunteer", "", "text"],
          ["q", "Blankets counted", r?.qty],
        ]}
        button="Confirm pickup"
        submit={(a) => send({ ...a, type: "pickup" })}
      >
        <Scan />
      </Fields>,
    ],
    return: [
      "Reconcile returned stock",
      <Fields
        fields={[
          ["q", "Usable return", s.carried],
          ["bad", "Quarantined", 0],
        ]}
        button="Confirm return"
        submit={(a) => send({ ...a, type: "return" })}
      />,
    ],
    receipt: [
      "Confirm actual receipt",
      <Fields
        fields={[
          [
            "q",
            "Blankets accepted",
            slot ? Math.min(need(s.sites[slot.i]), slot.q) : 0,
          ],
        ]}
        button="Save receipt"
        submit={(a) => send({ ...a, type: "receipt" })}
      >
        <p>
          Any unaccepted units remain with the carrier. Enter zero to refuse.
        </p>
      </Fields>,
    ],
    edit: [
      "Update shelter requirement",
      staff && (
        <Fields
          fields={[
            ["target", "Total target", s.sites[si].target],
            ["external", "Supply from other groups", s.sites[si].external],
            [
              "deadline",
              s.team ? "Deadline today (IST)" : "Deadline (17:00–21:00 IST)",
              clock(s.sites[si].deadline),
              "time",
            ],
            ["open", "Accepting deliveries", s.sites[si].open, "checkbox"],
          ]}
          button="Save requirement"
          submit={(a) => send({ ...a, type: "need", i: si })}
        >
          <Voice name="target" />
          <p>
            Enter totals for this shift. Exclude WarmLink receipts from other
            supply.
          </p>
        </Fields>
      ),
    ],
    proposal: [
      "Review route change",
      p ? (
        <>
          <Compare r={r} p={p} />
          <div className="actions">
            {r.pending ? (
              owner ? (
                <>
                  <button
                    className="primary"
                    onClick={() => send({ type: "decision", accept: true })}
                  >
                    Accept route
                  </button>
                  <button
                    onClick={() => send({ type: "decision", accept: false })}
                  >
                    Decline
                  </button>
                </>
              ) : (
                showRole(r.owner)
              )
            ) : (
              action("propose", "Send to volunteer", true)
            )}
          </div>
        </>
      ) : (
        <p>The plan changed. Reopen the current run.</p>
      ),
    ],
  };
  const dialog = modal.startsWith("site")
    ? [names[+modal[4]], sitePanel(+modal[4])]
    : dialogs[modal];
  const dockItems = menu.map((k) => ({ key: k, label: k, icon: icons[k] }));
  const modeItems = [
    { key: "shift", label: "Shift", icon: LayoutDashboard, href: location.pathname + location.search },
    ...(demo
      ? [{ key: "relay", label: "4-person relay", icon: Users, href: "/demo#relay" }]
      : []),
    {
      key: "network",
      label: "Dispatch network",
      icon: Warehouse,
      href: location.pathname + location.search + "#network",
    },
    ...(demo || account?.owner
      ? [{ key: "admin", label: "Admin", icon: Activity, href: location.pathname + location.search + "#admin" }]
      : []),
  ];
  const journeySteps = ["Stock ready", "Pickup", "In transit", "Reroute", "Delivered"];
  const journeyIndex =
    !r
      ? s.received > 0
        ? 4
        : 0
      : r.status === "offered" || r.status === "claimed"
        ? 1
        : r.status === "moving"
          ? p || r.pending
            ? 3
            : 2
          : r.status === "arrived"
            ? 4
            : 2;
  return (
    <>
      <GlassBar
        brandLabel="WarmLink"
        onBrand={() => nav(menu[0])}
        items={dockItems}
        activeKey={current}
        onSelect={nav}
        navId="shift-dock"
        showMobileDock
        right={
          <button
            className="wl-user-btn"
            onClick={() => open(demo ? "roles" : "account")}
          >
            <span className="wl-user-avatar">{roles[role][0]}</span>
            <span>{roles[role]}</span>
            <ChevronDown size={14} />
          </button>
        }
      />
      <main className="wrap">
        <div className="heading">
          <div>
            <div className="context">
              <MapPin />
              South Delhi <i /> {s.date || "17 Dec 2026"} <i />
              {clock(s.at)} IST
            </div>
            <h1>{title[current]}</h1>
          </div>
          <div className="inline">
            {demo ? (
              <>
                <button
                  className="sq"
                  title="How to use WarmLink"
                  aria-label="How to use WarmLink"
                  onClick={() => open("help")}
                >
                  <BookOpen />
                </button>
                <button onClick={() => open("demo")}>
                  <span className="dot" />
                  Demo shift
                  <ChevronDown />
                </button>
              </>
            ) : (
              <>
                <button onClick={() => open("account")}>
                  <Users />
                  {co ? "Manage team" : "Account"}
                </button>
                {s.closed && co && action("reopen", "Start new shift", true)}
              </>
            )}
            {co &&
              current === "Overview" &&
              !s.closed &&
              (!r && s.free ? (
                planButton
              ) : (
                <button className="primary" onClick={() => nav("Dispatch")}>
                  <Route />
                  Open dispatch
                </button>
              ))}
            {co && current === "Inventory" && !r && !s.closed && (
              <button onClick={() => open("close")}>Close shift</button>
            )}
            {current === "Impact" && (
              <button onClick={() => csv(s)}>
                <Download />
                Export CSV
              </button>
            )}
          </div>
        </div>
        <ModeStrip modes={modeItems} active="shift" />
        <JourneyRail steps={journeySteps} currentIndex={journeyIndex} />
        <Guide
          key={role}
          board={s}
          role={vol ? "vol" : staff ? "staff" : role}
          demo={demo}
          locked={busy || offline || !!retry}
          go={(target) => {
            if (menu.includes(target)) return nav(target);
            if (target === "plan") setQty(s.free);
            if (
              [
                "claim",
                "standby",
                "edit",
                "receipt",
                "pickup",
                "batch",
                "return",
                "plan",
                "proposal",
                "account",
              ].includes(target)
            )
              open(target);
          }}
        />
        {s.closed && <p className="notice">Shift closed · read-only</p>}
        {err && (
          <div role="alert" className="notice">
            {err}{" "}
            {retry && (
              <button onClick={() => send(retry, true)}>Check & retry</button>
            )}
          </div>
        )}
        {offline && (
          <p className="notice">
            Connection lost. Last saved counts are shown. Waiting to reconnect.
          </p>
        )}
        <MotionStage idKey={current}>
          <div inert={busy || offline || !!retry}>
            {current === "Overview" ? (
              overview
            ) : current === "Inventory" ? (
              inventory
            ) : current === "Impact" ? (
              <Impact s={s} />
            ) : current === "History" ? (
              <History all s={s} />
            ) : current === "My shelter" ? (
              <div className="dual">
                <section className="card">
                  <h2>My requirement</h2>
                  {sitePanel(si)}
                </section>
                {slot?.i === si ? (
                  dispatch
                ) : (
                  <section className="card">
                    <h2>Incoming</h2>
                    <p>
                      {unit(si)
                        ? unit(si) + " blankets assigned. Waiting for arrival."
                        : "No incoming delivery."}
                    </p>
                    {r && showRole(nextRole)}
                  </section>
                )}
              </div>
            ) : (
              <div className="dual">
                {dispatch}
                {map}
              </div>
            )}
          </div>
        </MotionStage>
        <PineDivider />
        <footer>
          <span className="wl-foot-pill">
            {demo ? "Sample data" : "Team workspace"} · v{s.v}
          </span>
          {demo && location.protocol === "https:" && <a href="/">Team login</a>}
          {demo && <a href="/demo#relay">Four-person relay</a>}
          {switcher}
        </footer>
      </main>
      {dialog && (
        <Modal title={dialog[0]} close={() => open("")}>
          <div inert={busy || offline || !!retry}>{dialog[1]}</div>
          {(offline || retry) && (
            <p className="notice">
              Close this dialog to reconnect or check the update.
            </p>
          )}
        </Modal>
      )}
      {flash && (
        <div role="status" className="toast">
          <CheckCircle2 />
          {flash}
        </div>
      )}
    </>
  );
}
function Workspace({ route }) {
  if (
    account?.role === "audit" ||
    (route === "#admin" && (demo || account?.owner))
  )
    return <Admin />;
  if (demo && route === "#relay") return <Relay />;
  return route === "#network" || account?.role === "donor" ? (
    <Network shift={id} />
  ) : (
    <App />
  );
}
import { Preferences, JudgeWalkthrough } from "./Companion.jsx";
import "./liquid.css";
import "./night.css";

// Keep the active shift and the authentication gate mounted during in-app
// navigation. The install sheet belongs to Preferences, not the route tree.
function Routes() {
  const [route, setRoute] = useState(location.hash);
  useEffect(() => {
    function navigate() {
      const next = location.hash;
      if (next === "#install") return;
      const render = () => {
        flushSync(() => setRoute(next));
        window.scrollTo({ top: 0, behavior: "instant" });
      };
      if (
        !window.WarmLinkPhone &&
        document.startViewTransition &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        // A second navigation can skip the animation without skipping the update.
        const transition = document.startViewTransition(render);
        transition.ready.catch(() => {});
      } else render();
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  if (demo && route === "#judges") return <JudgeWalkthrough />;
  if (!demo && route === "#give") return <PublicNeeds />;
  return (
    <Gate key={route === "#donor" ? "donor" : "team"}>
      <Workspace route={route} />
    </Gate>
  );
}

createRoot(document.getElementById("root")).render(
  <MotionRoot>
    <Preferences />
    <Routes />
  </MotionRoot>,
);
