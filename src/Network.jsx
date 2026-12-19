import React, { useEffect, useRef, useState } from "react";
import {
  Layers,
  Warehouse,
  Truck,
  MapPin,
  RefreshCw,
  ArrowLeft,
  HeartHandshake,
} from "lucide-react";
import { account, demo, post, SignOut } from "./Login";
import Push from "./Push.jsx";
import { Voice, Ticket, Scan, Directions } from "./FieldTools";
import "./network.css";
import Guide, { jumpTo } from "./Guide.jsx";
import DispatchMap from "./DispatchMap";
import { GlassBar, ModeStrip } from "./ui.jsx";

const exampleRoles = {
  co: "Coordinator",
  lead: "Collection lead",
  maya: "Maya · Volunteer",
  dev: "Dev · Volunteer",
  s0: "Park staff",
  s1: "Station staff",
  donor: "Public donor",
};
const stamp = (t) =>
  new Date(t).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
const lookup = (xs, id) => xs.find((x) => x.id === id)?.name;
const api = (a) => post(a, "/network");
function Frame({ children, tools }) {
  return (
    <>
      <GlassBar
        brandLabel="WarmLink"
        brandHref={location.pathname + location.search}
        right={tools}
      />
      <main className="wrap wl-network">
        <ModeStrip
          active="network"
          modes={[
            { key: "shift", label: "Shift", icon: Layers, href: location.pathname + location.search },
            ...(demo
              ? [{ key: "relay", label: "4-person relay", icon: Truck, href: "/demo#relay" }]
              : []),
            { key: "network", label: "Dispatch network", icon: Warehouse, href: location.pathname + location.search + "#network" },
            ...(demo || account?.owner
              ? [{ key: "admin", label: "Admin", icon: HeartHandshake, href: location.pathname + location.search + "#admin" }]
              : []),
          ]}
        />
        {children}
      </main>
    </>
  );
}
function Form({ action, label, children }) {
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = Object.fromEntries(new FormData(form));
        for (const key of ["q", "bad", "capacity"])
          if (key in data) data[key] = Number(data[key]);
        if (await action(data)) form.reset();
      }}
    >
      {children}
      <button className="primary">{label}</button>
    </form>
  );
}
const Count = ({
  label = "Quantity",
  name = "q",
  min = 1,
  max = 10000,
  value,
}) => (
  <label>
    {label}
    <input
      name={name}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      defaultValue={value}
      required
    />
  </label>
);
const Pick = ({ title, name, rows }) => (
  <label>
    {title}
    <select name={name} required>
      {rows.map((x) => (
        <option key={x.id} value={x.id}>
          {x.name}
        </option>
      ))}
    </select>
  </label>
);
const Code = () => (
  <>
    <label>
      Handover code
      <input name="code" inputMode="numeric" required pattern="[0-9]{6}" />
    </label>
    <Scan />
  </>
);
function Matches({ boards, send }) {
  const [filter, set] = useState("");
  const matches = boards
    .flatMap((b) => b.needs.map((n) => ({ ...n, b })))
    .filter(({ b, item }) =>
      [b.name, item, ...b.depots.map((d) => d.address + " " + d.name)].some(
        (x) => x.toLowerCase().includes(filter.trim().toLowerCase()),
      ),
    )
    .sort((x, y) => y.q - x.q);
  return (
    <>
      <div className="wl-intro" id="guide-donations">
        <div>
          <span className="tag">Community collections</span>
          <h1>Match a donation</h1>
          <p>
            Find a team with an unmet need. Bring your supplies to a public
            drop-off desk within 24 hours of pledging.
          </p>
        </div>
        <label>
          Search supplies, charity or area
          <input
            type="search"
            placeholder="Try blankets"
            value={filter}
            onChange={(e) => set(e.target.value)}
          />
        </label>
      </div>
      <div className="wl-grid">
        {boards.flatMap(
          (b) =>
            b.pledges?.map((p) => (
              <article key={p.id} id={"guide-pledge-" + p.id}>
                <span className="tag">Your pledge</span>
                <h2>
                  {p.q} {p.item}
                </h2>
                <p>
                  {b.name} · {lookup(b.depots, p.depot)}
                  <br />
                  {b.depots.find((d) => d.id === p.depot)?.address}
                </p>
                <Ticket code={p.code} />
                <p>Valid until {stamp(p.expires)}</p>
                <button
                  onClick={() => send(b, { type: "withdraw", pledge: p.id })}
                >
                  Withdraw pledge
                </button>
              </article>
            )) || [],
        )}
        {matches.map(({ item, q, b }) => (
          <article key={b.id + item}>
            <HeartHandshake />
            <h2>
              {q} {item}
            </h2>
            <b>{b.name}</b>
            {b.depots.map((d) => (
              <p key={d.id}>
                {d.name} · {d.address}
              </p>
            ))}
            {!send ? (
              <a href="/#donor">Sign in or create a donor account</a>
            ) : (
              !b.pledges.length && (
                <Form
                  label="Pledge a drop-off"
                  action={(data) => send(b, { ...data, type: "pledge", item })}
                >
                  <Pick title="Drop-off desk" name="depot" rows={b.depots} />
                  <Count max={q} />
                </Form>
              )
            )}
          </article>
        ))}
      </div>
      {!matches.length && <p>No matching open requests. Check back later.</p>}
    </>
  );
}
export function PublicNeeds() {
  const [boards, set] = useState(),
    [error, msg] = useState("");
  useEffect(() => {
    api({ type: "catalog" })
      .then(set)
      .catch((e) => msg(e.message));
  }, []);
  return (
    <Frame tools={<a href="/">Team sign-in</a>}>
      {boards ? (
        <Matches boards={boards} />
      ) : (
        error || "Checking current needs…"
      )}
    </Frame>
  );
}
function Route({ s, stops }) {
  return (
    <ol className="wl-route">
      {stops.map((z) => (
        <li key={z.request}>
          <b>{lookup(s.sites, z.site)}</b>
          <span>
            {z.q} units · by {stamp(z.until)}
          </span>
        </li>
      ))}
    </ol>
  );
}
function Trip({ s, t, send, traffic }) {
  const { role } = s,
    operator = role === "co",
    lead = role === "lead",
    vol = role === "vol";
  const act = (type, data = {}) => send({ type, trip: t.id, ...data });
  const stage = t.status,
    held = stage === "claimed",
    available = stage === "open";
  const depot = s.depots.find((x) => x.id === t.depot),
    next = t.stops[0];
  const destination =
    held || stage === "returning"
      ? depot
      : s.sites.find((x) => x.id === next?.site);
  const names = {
    claimed: "Reserved",
    open: "Open pickup",
    moving: "In transit",
    arrived: "At shelter",
    returning: "Returning",
  };
  return (
    <article id={"guide-trip-" + t.id}>
      <div className="wl-line">
        <span className={"tag " + (held || t.proposal ? "orange" : "")}>
          {t.proposal ? "Change waiting" : names[stage]}
        </span>
        <small>#{t.id.slice(0, 6)}</small>
      </div>
      <h2>
        {t.q || next?.q} {t.item}
      </h2>
      {depot && (
        <div className="wl-origin">
          <Warehouse size={18} />
          {depot.name}
        </div>
      )}
      <Route s={s} stops={t.stops} />
      {held && (
        <p>
          Held until {stamp(t.expires)} · {t.backups} on standby
        </p>
      )}
      {t.mine && t.code && <Ticket code={t.code} />}
      {vol && (available || held) && !t.mine && !t.waiting && (
        <Form
          label={held ? "Join standby" : "Claim pickup"}
          action={(data) => act(held ? "standby" : "claim", data)}
        >
          <Count
            name="capacity"
            label="Carrying capacity"
            min={t.q}
            value={t.q}
          />
          <small>
            {held
              ? "If the hold expires, the next backup has 10 minutes to collect."
              : "Collect within 10 minutes. Show your QR code to the lead."}
          </small>
        </Form>
      )}
      {held && (operator || t.mine || t.waiting) && (
        <button onClick={() => act("release")}>
          {t.waiting ? "Leave standby" : "Release hold"}
        </button>
      )}
      {lead && held && (
        <Form label="Confirm pickup" action={(data) => act("pickup", data)}>
          <Code />
          <PhysicalCount expected={t.q} />
        </Form>
      )}
      {(available || held) && (operator || lead) && (
        <button onClick={() => act("cancel")}>Cancel offer</button>
      )}
      {operator && stage === "moving" && !t.proposal && (
        <Form label="Propose change" action={(data) => act("propose", data)}>
          <label>
            Allocate remaining units
            <select name="preferred">
              <option value="">Balance outstanding needs</option>
              {s.requests
                .filter((r) => r.item === t.item && r.target > r.received)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    Prioritise {lookup(s.sites, r.site)}
                  </option>
                ))}
            </select>
          </label>
          <small>The carrier decides whether to accept.</small>
        </Form>
      )}
      {t.proposal && (
        <div className="wl-proposal" tabIndex={-1}>
          <strong>Proposed stops</strong>
          {t.guideReason && <p role="alert">{t.guideReason}</p>}
          <Route s={s} stops={t.proposal} />
          {t.mine && (
            <>
              <p>Review while stopped.</p>
              <div className="wl-actions">
                <button
                  className="primary"
                  onClick={() => act("decision", { accept: true })}
                >
                  Accept change
                </button>
                <button onClick={() => act("decision", { accept: false })}>
                  Decline
                </button>
              </div>
            </>
          )}
        </div>
      )}
      {t.mine && destination && !t.proposal && stage !== "arrived" && (
        <Directions
          external
          sample={demo}
          key={destination.id}
          destination={destination}
          until={stage === "moving" ? next.until : null}
          query={
            traffic
              ? (origin) =>
                  api({
                    type: "traffic",
                    team: s.id,
                    trip: t.id,
                    destination: destination.id,
                    origin,
                  })
              : null
          }
        />
      )}
      {t.mine && stage === "moving" && !t.proposal && (
        <Form label="Mark arrival" action={(data) => act("arrive", data)}>
          <label>
            Shelter code, if issued
            <input
              name="code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
            />
          </label>
          <Scan />
        </Form>
      )}
      {t.mine && ["moving", "arrived"].includes(stage) && (
        <button onClick={() => act("back")}>Return to depot</button>
      )}
      {role === "staff" && stage === "arrived" && (
        <Form label="Confirm receipt" action={(data) => act("receipt", data)}>
          {t.verified && <b>Shelter QR verified</b>}
          <Count label="Accepted units (0 to refuse)" max={next.q} min={0} />
        </Form>
      )}
      {lead && stage === "returning" && (
        <Form label="Reconcile return" action={(data) => act("return", data)}>
          <Count label="Usable" min={0} />
          <Count name="bad" label="Damaged" min={0} value={0} />
        </Form>
      )}
    </article>
  );
}
function PhysicalCount({ expected }) {
  const [value, set] = useState("");
  const mismatch = value !== "" && Number(value) !== expected;
  return (
    <label>
      Physical count
      <input
        name="q"
        type="number"
        inputMode="numeric"
        required
        value={value}
        min={expected}
        max={expected}
        aria-invalid={mismatch}
        onChange={(e) => set(e.target.value)}
      />
      {mismatch && (
        <small className="wl-count-warning" role="alert">
          {Math.abs(expected - Number(value))}{" "}
          {Number(value) < expected ? "short" : "extra"} compared with the
          reservation of {expected}. Recount the load. If it differs, pause the
          handover and ask the coordinator to correct the offer.
        </small>
      )}
    </label>
  );
}
function AddLocation({ kind, send }) {
  const depot = kind === "depot";
  return (
    <details id={"guide-" + kind}>
      <summary>Add {depot ? "depot" : "shelter"}</summary>
      <Form
        label="Save location"
        action={(f) =>
          send({
            type: kind,
            name: f.name,
            point: [Number(f.lng), Number(f.lat)],
            address: f.address,
            public: !!f.public,
          })
        }
      >
        <label>
          Location name
          <input name="name" required maxLength={60} />
        </label>
        <label>
          Latitude
          <input
            type="number"
            name="lat"
            min="-90"
            max="90"
            step="any"
            required
          />
        </label>
        <label>
          Longitude
          <input
            type="number"
            name="lng"
            min="-180"
            max="180"
            step="any"
            required
          />
        </label>
        {depot && (
          <>
            <label>
              Drop-off address
              <input name="address" maxLength={140} required />
            </label>
            <label className="wl-check">
              <input type="checkbox" name="public" />
              List this address, team name and unmet supply counts for donors
            </label>
          </>
        )}
      </Form>
    </details>
  );
}
function Setup({ s, send }) {
  const [people, set] = useState([]),
    [note, msg] = useState("");
  useEffect(() => {
    if (demo)
      set(
        Object.entries(exampleRoles)
          .filter(([k]) => !["co", "donor"].includes(k))
          .map(([sub, email]) => ({ email, sub, role: sub })),
      );
    else
      post({ type: "members" }, "/team")
        .then((xs) =>
          set(
            xs.filter(
              (x) =>
                x.status === "approved" &&
                !["co", "donor", "audit"].includes(x.role),
            ),
          ),
        )
        .catch((e) => msg(e.message));
  }, []);
  return (
    <>
      <h2>Team setup</h2>
      <AddLocation send={send} kind="depot" />
      <AddLocation send={send} kind="site" />
      <details id="guide-members">
        <summary>Assign team members · {s.members.length}</summary>
        <p>
          The owner approves accounts in Admin centre. Coordinators assign
          approved field members here.
        </p>
        {note || (!people.length && "No approved field members.")}
        {people.map((m) => {
          const current = s.members.find(
              (x) => x.sub === m.sub && x.role === m.role,
            ),
            staff = m.role.startsWith("s");
          return (
            <div className="wl-block" key={m.sub}>
              <b>{m.email}</b>
              {m.role.startsWith("v:") && (
                <small>Alert topic suffix · {m.sub}</small>
              )}
              <p>
                {staff
                  ? "Shelter staff"
                  : m.role === "lead"
                    ? "Collection lead"
                    : "Volunteer"}{" "}
                ·{" "}
                {current
                  ? lookup(s.sites, current.site) || "Assigned"
                  : "Unassigned"}
              </p>
              {current ? (
                <button
                  onClick={() =>
                    send({ type: "member", sub: m.sub, remove: true })
                  }
                >
                  Remove from team
                </button>
              ) : staff && !s.sites.length ? (
                "Add a shelter first."
              ) : (
                <Form
                  label="Assign"
                  action={(data) =>
                    send({ ...data, type: "member", sub: m.sub })
                  }
                >
                  {staff && <Pick title="Shelter" rows={s.sites} name="site" />}
                </Form>
              )}
            </div>
          );
        })}
      </details>
      <details>
        <summary>Donation desks</summary>
        {s.depots.map((d) => (
          <div key={d.id} className="wl-block">
            {d.name} · {d.address}
            <button
              onClick={() =>
                send({ type: "visibility", depot: d.id, public: !d.public })
              }
            >
              {d.public ? "Hide from donors" : "List publicly for donors"}
            </button>
          </div>
        ))}
      </details>
    </>
  );
}
function Supplies({ s, send }) {
  const co = s.role === "co",
    lead = s.role === "lead",
    staff = s.role === "staff";
  const items = [...new Set([...s.stock, ...s.requests].map((z) => z.item))];
  const supply = (
    <label>
      Supply name
      <input
        name="item"
        required
        maxLength={32}
        list="wl-items"
        placeholder="e.g. blankets"
      />
    </label>
  );
  return (
    <>
      <datalist id="wl-items">
        {items.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </datalist>
      {staff && s.sites[0] && (
        <details id="guide-desk">
          <summary>Shelter check-in QR</summary>
          <p>
            Issue a code when a volunteer arrives. The next check-in must scan
            it or enter the digits. Count the delivery separately.
          </p>
          {s.sites[0].deskCode && (
            <Ticket
              code={s.sites[0].deskCode}
              label="Show to arriving volunteer"
            />
          )}
          <button onClick={() => send({ type: "deskCode" })}>
            {s.sites[0].deskCode ? "Replace shelter QR" : "Issue shelter QR"}
          </button>
        </details>
      )}
      {(co || staff) && !!s.sites.length && (
        <details open={staff} id="guide-request">
          <summary>Update shelter need</summary>
          <Form
            label="Save request"
            action={(f) =>
              send({
                ...f,
                type: "request",
                until: new Date(f.until).getTime(),
              })
            }
          >
            <Pick title="Shelter" rows={s.sites} name="site" />
            <Voice item />
            {supply}
            <Count label="Still needed, including incoming units" min={0} />
            <label>
              Receive by (local time)
              <input type="datetime-local" name="until" required />
            </label>
          </Form>
        </details>
      )}
      {lead && !!s.depots.length && (
        <details id="guide-intake">
          <summary>Record supplies</summary>
          <Form
            label="Add to stock"
            action={(f) => send({ ...f, type: "intake" })}
          >
            <Pick title="Depot" rows={s.depots} name="depot" />
            {supply}
            <Count label="Usable units" />
          </Form>
        </details>
      )}
      {s.pledges.map((p, i) => (
        <details key={p.id} id={i === 0 ? "guide-dropoff" : undefined}>
          <summary>
            Drop-off · {p.q} {p.item}
          </summary>
          <p>{lookup(s.depots, p.depot)}</p>
          <Form
            label="Receive donation"
            action={(data) => send({ ...data, pledge: p.id, type: "collect" })}
          >
            <Code />
            <Count label="Count received" />
          </Form>
        </details>
      ))}
      {!!s.requests.length && (
        <>
          <h2>Shelter needs</h2>
          {s.requests.map((r) => (
            <div key={r.id} className="wl-block">
              <strong>
                {lookup(s.sites, r.site)} · {r.item}
              </strong>
              <p>
                {r.remaining} unassigned · {r.received} received
                <br />
                Due {stamp(r.until)} {r.until < Date.now() ? " · Expired" : ""}
              </p>
            </div>
          ))}
        </>
      )}
      {!!s.stock.length && (
        <>
          <h2>Depot stock</h2>
          {s.stock.map((x, i) => (
            <div
              id={"guide-stock-" + i}
              className="wl-block"
              key={x.depot + x.item}
            >
              <b>
                {lookup(s.depots, x.depot)} · {x.item}
              </b>
              <p>
                {x.free} available · {x.delivered} delivered · {x.damaged}{" "}
                damaged
              </p>
              {co && x.free > 0 && (
                <Form
                  label="Publish pickup"
                  action={(data) =>
                    send({
                      ...data,
                      type: "offer",
                      item: x.item,
                      depot: x.depot,
                    })
                  }
                >
                  <Count
                    label="Maximum load"
                    max={Math.min(x.free, 10000)}
                    value={Math.min(x.free, 10000)}
                  />
                  <small>
                    Fills outstanding needs, starting with the least covered.
                    Stops follow deadline order.
                  </small>
                </Form>
              )}
            </div>
          ))}
        </>
      )}
      {!!s.log.length && (
        <details>
          <summary>Latest activity</summary>
          {s.log.map((x, i) => (
            <p key={i}>
              {stamp(x.at)} · {x.event}
            </p>
          ))}
        </details>
      )}
    </>
  );
}

export default function Network({ shift }) {
  const [as, change] = useState("co"),
    [state, set] = useState(),
    [selected, pick] = useState(""),
    [note, msg] = useState(""),
    [busy, lock] = useState(false),
    [error, fail] = useState("");
  const seq = useRef(0),
    sending = useRef(false);
  const request = (data) =>
    api({ ...data, ...(demo ? { demo: shift, as } : {}) });
  async function load() {
    const n = ++seq.current;
    try {
      if (demo && !shift) {
        const created = await post({ type: "new", kind: "change" }, "/api");
        location.replace("/demo?shift=" + created.id + "#network");
        return;
      }
      const next = await request({ type: "boards" });
      if (n !== seq.current) return;
      if (!demo && next.role !== account.role) {
        location.reload();
        return;
      }
      fail("");
      set(next);
    } catch (e) {
      if (n === seq.current) {
        fail(e.message);
        set(null);
      }
    }
  }
  useEffect(() => {
    load();
    const refresh = () => {
      if (!document.hidden && !sending.current) load();
    };
    const timer = setInterval(refresh, demo ? 5000 : 9000);
    window.addEventListener("focus", refresh);
    return () => {
      ++seq.current;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [as]);
  const boards = state?.boards || [],
    s = boards.find((b) => b.id === selected) || boards[0];
  async function send(b, data) {
    if (sending.current) return false;
    sending.current = true;
    lock(true);
    msg("");
    ++seq.current;
    try {
      const result = await request({ ...data, v: b?.v, team: b?.id });
      if (result.id) pick(result.id);
      msg(result.message);
      return true;
    } catch (e) {
      msg(e.message);
      return false;
    } finally {
      await load();
      sending.current = false;
      lock(false);
    }
  }
  const action = (data) => send(s, data);
  const co = state?.role === "co",
    donor = state?.role === "donor";
  const alerts = boards.filter((b) =>
    b.trips?.some((t) => t.mine && t.proposal),
  );
  const focused = donor
    ? boards.find((b) => b.pledges.length) ||
      boards.find((b) => b.needs.length) ||
      s
    : s;
  const advice =
    focused?.advice ||
    (co
      ? {
          title: "Set up your team",
          detail: "Create a team before adding locations and members.",
          target: "create",
          label: "Create a team",
        }
      : donor
        ? {
            title: "No open donations",
            detail: "Check back for new public requests.",
          }
        : {
            title: "Waiting for an assignment",
            detail: "Ask the coordinator to add you to a team.",
          });
  return (
    <Frame
      tools={
        <>
          {(demo || !donor) && (
            <a className="wl-shift-shortcut" href={location.pathname + location.search}>
              <ArrowLeft size={16} /> Shift
            </a>
          )}
          {demo ? (
            <select
              aria-label="Demo role"
              value={as}
              disabled={busy}
              onChange={(e) => {
                set(null);
                msg("");
                change(e.target.value);
              }}
            >
              {Object.entries(exampleRoles).map(([key, name]) => (
                <option value={key} key={key}>
                  {name}
                </option>
              ))}
            </select>
          ) : (
            <SignOut />
          )}
          <button aria-label="Refresh network" disabled={busy} onClick={load}>
            <RefreshCw size={17} />
          </button>
        </>
      }
    >
      {demo && (
        <div className="wl-demo">
          Practice network · Sample locations and separate stock · Use invented
          data only · <a href="/demo#relay">Four-player relay</a>
        </div>
      )}
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}
      {!demo && <Push user={account} />}
      {!state && !error && <p>Loading teams…</p>}
      {note && (
        <div className="wl-feedback" role="status">
          {note}
          <button onClick={() => msg("")}>Dismiss</button>
        </div>
      )}
      <div inert={busy}>
        {state && (
          <Guide
            key={as + focused?.id}
            board={focused}
            network
            demo={demo}
            role={focused?.role || (co ? "co" : donor ? "donor" : "member")}
            advice={advice}
            go={jumpTo}
          />
        )}
        {alerts.map((b) => (
          <button
            className="wl-feedback"
            role="alert"
            key={b.id}
            onClick={() => {
              pick(b.id);
              requestAnimationFrame(() =>
                document.querySelector(".wl-proposal")?.focus(),
              );
            }}
          >
            Route change waiting · {b.name} · Review while stopped
          </button>
        ))}
        {donor ? (
          <Matches boards={boards} send={send} />
        ) : (
          state && (
            <>
              <div className="wl-intro">
                <div>
                  <span className="tag">Dispatch network</span>
                  <h1>{s?.name || "Your teams"}</h1>
                  <p>
                    {s
                      ? s.role === "vol"
                        ? "Claim an open load or join standby for a reserved pickup."
                        : "Each team tracks its own deliveries and stock."
                      : co
                        ? "Create a team, then add depots, shelters and approved members."
                        : "A coordinator needs to assign you to a team."}
                  </p>
                </div>
                <div className="wl-controls">
                  {!!boards.length && (
                    <label>
                      Team
                      <select
                        value={s.id}
                        onChange={(e) => {
                          pick(e.target.value);
                          msg("");
                        }}
                      >
                        {boards.map((b) => (
                          <option value={b.id} key={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {co && (
                    <details id="guide-create" open={!boards.length}>
                      <summary>Create team</summary>
                      <Form
                        label="Create team"
                        action={(data) =>
                          send(null, { ...data, type: "createTeam" })
                        }
                      >
                        <label>
                          Team or charity name
                          <input name="name" required maxLength={60} />
                        </label>
                      </Form>
                    </details>
                  )}
                </div>
              </div>
              {s && (
                <div
                  key={s.id}
                  className={"wl-body " + (s.role === "vol" ? "wl-wide" : "")}
                >
                  {s.role !== "vol" && (
                    <section className="wl-side">
                      {(s.depots.length > 0 || s.sites.length > 0) && (
                        <div id="guide-places">
                          <h2>
                            <MapPin size={20} /> Team locations
                          </h2>
                          <DispatchMap
                            places={[
                              ...s.depots.map((d) => ({ ...d, kind: "depot" })),
                              ...s.sites.map((d) => ({
                                ...d,
                                kind: "shelter",
                              })),
                            ]}
                          />
                        </div>
                      )}
                      {co && <Setup s={s} send={action} />}
                      <Supplies s={s} send={action} />
                    </section>
                  )}
                  <section id="guide-deliveries">
                    <div className="wl-line">
                      <h2>
                        <Truck size={22} /> Deliveries · {s.trips.length}
                      </h2>
                      <small>
                        {state.sms
                          ? "SNS enabled · Check subscriptions"
                          : "SMS off · In-app alerts"}
                      </small>
                    </div>
                    {!s.trips.length && (
                      <article>
                        <MapPin />
                        <h2>No active deliveries</h2>
                        <p>
                          {co
                            ? "Record shelter needs and ask a collection lead to add stock. Publish a pickup under Depot stock."
                            : s.role === "staff"
                              ? "Arrivals will appear here for you to verify."
                              : "New pickups will appear here."}
                        </p>
                      </article>
                    )}
                    <div className="wl-grid">
                      {s.trips.map((t) => (
                        <Trip
                          key={t.id + "-" + t.status}
                          s={s}
                          t={t}
                          send={action}
                          traffic={state.traffic}
                        />
                      ))}
                    </div>
                  </section>
                </div>
              )}
            </>
          )
        )}
      </div>
    </Frame>
  );
}
