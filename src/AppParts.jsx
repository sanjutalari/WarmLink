import React, { useRef, useEffect, useState } from "react";
import {
  X,
  Check,
  Clock3,
  ArrowRight,
  Route,
  Download,
  ChevronRight,
} from "lucide-react";
import {
  names,
  net,
  need,
  clock,
  sum,
  replay,
  site,
  plan,
} from "../api/policy.mjs";
export const Icon = ({ I, color = "green" }) => (
  <span className={"ico " + color}>
    <I size={22} strokeWidth={1.8} />
  </span>
);
export function Modal({ title, children, close }) {
  const ref = useRef();
  useEffect(() => {
    ref.current.showModal();
    return () => ref.current?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="pad">
        <header>
          <h2>{title}</h2>
          <button aria-label="Close" className="sq" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function Fields({ submit, fields, button, children }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        submit(
          Object.fromEntries(
            fields.map(([k, l, v, t]) => [
              k,
              t === "checkbox"
                ? f.has(k)
                : t === "text"
                  ? f.get(k)
                  : t === "time"
                    ? f
                        .get(k)
                        .split(":")
                        .reduce((a, b) => 60 * a + Number(b), 0)
                    : Number(f.get(k)),
            ]),
          ),
        );
      }}
    >
      {fields.map(([k, l, v, t]) => (
        <label key={k} className="field">
          {l}
          <input
            name={k}
            defaultChecked={t === "checkbox" ? v : undefined}
            type={t || "number"}
            defaultValue={t === "checkbox" ? undefined : v}
            min={t ? undefined : 0}
            max={t ? undefined : 500}
            required={t !== "checkbox"}
          />
        </label>
      ))}
      {children}
      <button className="primary full">
        {button}
        <ArrowRight />
      </button>
    </form>
  );
}
export function Compare({ r, p }) {
  return (
    <>
      <div className="muted">
        Only the carrier can accept a revised route. Review the change when
        stopped.
      </div>
      {names.map((n, i) => (
        <div className="row" key={n}>
          <span className="letter">{"ABC"[i]}</span>
          <b className="grow">{n}</b>
          {r.units[i]} <ArrowRight />
          <b>{p.units[i]}</b>
        </div>
      ))}
      <div className="notice">
        Return {clock(p.end)} · {p.end - r.end >= 0 ? "+" : ""}
        {p.end - r.end} min · {p.spare} to return
      </div>
      {p.stops.map((z) => (
        <p className="muted" key={z.i}>
          {names[z.i]} · handoff by {clock(z.finish)}
        </p>
      ))}
    </>
  );
}
export function History({ s, all = false }) {
  return (
    <section className="card">
      <header>
        <h2>{all ? "Shift history" : "Recent activity"}</h2>
        <Clock3 />
      </header>
      {s.log.slice(0, all ? 60 : 4).map((e, i) => (
        <div className="event" key={i}>
          <span>{clock(e.at)}</span>
          <div>
            <b>{e.text}</b>
            <small>{e.who}</small>
          </div>
        </div>
      ))}
    </section>
  );
}
export function csv(s) {
  const rows = [
    ["Site", "Target", "External", "Confirmed", "Unmet"],
    ...s.sites.map((z, i) => [
      names[i],
      z.target,
      z.external,
      z.received,
      need(z),
    ]),
    [s.team ? "Team shift" : "Demo shift", s.kind, "Version", s.v],
    ["Available", s.free, "In transit", s.carried],
    ["Reserved", s.reserved, "Quarantined", s.damaged],
  ];
  const el = document.createElement("a");
  el.href =
    "data:text/csv;charset=utf-8," +
    encodeURIComponent(rows.map((x) => x.join(",")).join("\r\n"));
  el.download = (s.team ? "WarmLink-team-v" : "WarmLink-demo-v") + s.v + ".csv";
  el.click();
}
export function Impact({ s }) {
  const [kind, set] = useState("change");
  const [a, b] = replay(kind);
  const valid = s.sites.filter((z) => net(z) > 0);
  const total = sum(s.sites.map(net)),
    got = sum(s.sites.map((z) => Math.min(z.received, net(z))));
  const split = plan(
    [80, 60, 40, 20].map((q) => site(q)),
    100,
    1080,
    0,
    [],
    true,
  ).units;
  return (
    <div className="dual">
      <section className="card">
        <header>
          <h2>Compare delivery plans</h2>
          <span className="tag orange">Simulation</span>
        </header>
        <p>
          One volunteer, 100 blankets, departure at 18:05. Both plans use the
          same events.
        </p>
        <select
          aria-label="Change scenario"
          value={kind}
          onChange={(e) => set(e.target.value)}
        >
          {Object.entries({
            change: "A receives 40 · C needs 40",
            steady: "No change to demand",
            decline: "Volunteer declines detour",
            late: "C closes before delivery",
            stale: "C has an outdated count",
          }).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        {[a, b].map((v, i) => (
          <div key={i} className="chart">
            <header>
              <b>{i ? "WarmLink" : "Fixed route"}</b>
              <strong>
                {v.count} / {v.total}
              </strong>
            </header>
            <div className="track">
              <div
                style={{
                  width: v.count + "%",
                  background: i ? "#098069" : "#d16a37",
                }}
              />
            </div>
            <small>
              {v.minutes} min round trip · {100 - v.count} returned · last
              receipt {clock(v.last)}
            </small>
          </div>
        ))}
        <div className="notice">
          {b.count - a.count} more blankets delivered · {b.minutes - a.minutes}{" "}
          extra minutes
        </div>
        <p>
          Example calculations only. The fixed route cannot add a stop. Receipts
          must arrive by each site’s deadline.
        </p>
      </section>
      <div className="stack">
        <section className="card">
          <header>
            <h2>Current {s.team ? "team" : "demo"} shift</h2>
            <button onClick={() => csv(s)}>
              <Download /> CSV
            </button>
          </header>
          <div className="row">
            Confirmed coverage{" "}
            <b className="push">
              {total ? Math.round((got / total) * 100) + "%" : "No demand"}
            </b>
          </div>
          <div className="row">
            Lowest shelter coverage{" "}
            <b className="push">
              {total
                ? Math.round(
                    100 *
                      Math.min(
                        ...valid.map((z) => Math.min(1, z.received / net(z))),
                      ),
                  ) + "%"
                : "—"}
            </b>
          </div>
          <div className="row">
            Still requested <b className="push">{total - got}</b>
          </div>
        </section>
        <section className="card">
          <h2>Fairness under shortage</h2>
          <p>
            Separate example with equal access. Each next blanket goes to the
            least-covered site.
          </p>
          <div className="gridline">
            <b>Site</b>
            <b>Need</b>
            <b>First come</b>
            <b>Fair split</b>
          </div>
          {split.map((v, i) => (
            <div key={i} className="gridline">
              <span>{"ABCD"[i]}</span>
              {80 - 20 * i}
              <span>{[80, 20, 0, 0][i]}</span>
              <b>{v}</b>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
