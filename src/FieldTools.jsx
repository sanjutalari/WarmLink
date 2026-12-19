import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Mic,
  Navigation,
  LocateFixed,
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  Undo2,
  IterationCw,
  Flag,
} from "lucide-react";
import DispatchMap from "./DispatchMap";
import { QRCodeSVG } from "qrcode.react";
import { spokenCount, distanceKm, mapDirections } from "./field.mjs";
import { guideFor, maneuverKind, formatDistance } from "./nav.mjs";

const MANEUVER = {
  left: CornerUpLeft,
  right: CornerUpRight,
  straight: ArrowUp,
  uturn: Undo2,
  roundabout: IterationCw,
  arrive: Flag,
  depart: Navigation,
};
function Maneuver({ kind }) {
  const Icon = MANEUVER[kind] || ArrowUp;
  return <Icon size={26} aria-hidden="true" />;
}

export function GoogleRoute({
  destination,
  origin,
  fix,
  sample = false,
  preview = sample,
}) {
  const [open, show] = useState(preview),
    [from, start] = useState(origin),
    [mode, choose] = useState("d");
  const [follow, track] = useState(false),
    last = useRef(0);
  useEffect(() => {
    if (!fix && !origin) {
      track(false);
      start(origin);
      return;
    }
    if (!follow || !fix || !open) return;
    function refresh() {
      if (document.hidden) return;
      if (!from || distanceKm(from, fix) >= 0.04) {
        last.current = Date.now();
        start([...fix]);
      }
    }
    const delay = Math.max(0, 12000 - (Date.now() - last.current));
    const timer = setTimeout(refresh, delay);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [fix, follow, open, from]);
  const coords = (p) => p[1] + "," + p[0];
  const url =
    "https://www.google.com/maps?" +
    (from
      ? "saddr=" +
        coords(from) +
        "&daddr=" +
        coords(destination.point) +
        "&dirflg=" +
        mode
      : "q=" + coords(destination.point) + "&z=16") +
    "&output=embed";
  return (
    <div className="wl-google" style={{ width: "100%", minWidth: 0 }}>
      {mapDirections(destination.point) && (
        <div style={{ marginBottom: 12 }}>
          <a
            className="primary"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              minHeight: 46,
              padding: "10px 16px",
              borderRadius: 14,
              background: "#205749",
              color: "white",
            }}
            href={mapDirections(
              destination.point,
              "driving",
              origin || fix,
              sample,
            )}
            target="_blank"
            rel="noopener noreferrer"
            referrerPolicy="no-referrer"
          >
            <Navigation size={18} />{" "}
            {sample ? "Preview in Google Maps" : "Start in Google Maps"}
          </a>
          <small style={{ display: "block", marginTop: 6 }}>
            {sample
              ? "Sample destination only. Do not travel."
              : fix
                ? "Shares your GPS position and this stop with Google. Start while parked."
                : "Google Maps uses your current location. Start while parked."}
          </small>
        </div>
      )}
      {!open ? (
        <>
          <button type="button" onClick={() => show(true)}>
            Show Google Maps here
          </button>
          <small>
            Shares this destination with Google. Your GPS position stays private
            until you choose to use it here.
          </small>
        </>
      ) : (
        <>
          <iframe
            title={"Google Maps · " + destination.name}
            width="100%"
            height="310"
            style={{ border: 0, borderRadius: 14, display: "block" }}
            src={url}
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
          <div className="wl-actions" style={{ marginTop: 8 }}>
            {from && (
              <select
                aria-label="Google route mode"
                value={mode}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="d">Driving</option>
                <option value="w">Walking</option>
              </select>
            )}
            {fix && !origin && !follow && (
              <button type="button" onClick={() => start([...fix])}>
                Use current GPS in Google Maps
              </button>
            )}
            {fix && !origin && (
              <button
                type="button"
                className="primary"
                onClick={() => {
                  if (!follow) {
                    start([...fix]);
                    last.current = Date.now();
                  }
                  track(!follow);
                }}
              >
                {follow ? "Stop live route" : "Follow GPS in Google Maps"}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                start(origin);
                track(false);
                show(false);
              }}
            >
              Hide Google Maps
            </button>
          </div>
          <small>
            {sample
              ? "Practice route · Sample locations only. Do not travel."
              : follow
                ? "Live route · Google receives updated GPS points as you move. Keep this screen open. Use Drive or Walk for voice navigation."
                : from
                  ? "Route from your last shared position. Update it while stopped."
                  : "Start GPS and choose Use current GPS for a road route. Google will receive both points."}
          </small>
        </>
      )}
    </div>
  );
}
export function Ticket({ code, label = "Show at collection" }) {
  return (
    <div className="wl-ticket">
      <QRCodeSVG
        title="Handover code"
        size={140}
        value={"WL:" + code}
        marginSize={4}
      />
      <div>
        {label}
        <strong>{code}</strong>
      </div>
    </div>
  );
}

export function Scan({ name = "code" }) {
  const video = useRef(),
    button = useRef();
  const [active, set] = useState(false),
    [note, msg] = useState("");
  useEffect(() => {
    if (!active) return;
    let done = false,
      stream,
      timer;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    async function start() {
      try {
        const { default: decode } = await import("jsqr");
        if (done) return;
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" } },
        });
        if (done) {
          stop();
          return;
        }
        const v = video.current;
        v.srcObject = stream;
        await v.play();
        const c = document.createElement("canvas"),
          ctx = c.getContext("2d", { willReadFrequently: true });
        function frame() {
          if (done) return;
          if (v.videoWidth && v.videoHeight) {
            const scale = Math.min(
              1,
              800 / Math.max(v.videoWidth, v.videoHeight),
            );
            c.width = Math.round(v.videoWidth * scale);
            c.height = Math.round(v.videoHeight * scale);
            ctx.drawImage(v, 0, 0, c.width, c.height);
            const result = decode(
              ctx.getImageData(0, 0, c.width, c.height).data,
              c.width,
              c.height,
            );
            if (result) {
              if (/^WL:\d{4,6}$/.test(result.data)) {
                button.current.form.elements.namedItem(name).value =
                  result.data.slice(3);
                msg("Code scanned. Check the count before confirming.");
                set(false);
                return;
              }
              msg("Use the WarmLink handover QR code.");
            }
          }
          timer = setTimeout(frame, 180);
        }
        frame();
      } catch {
        if (!done) {
          set(false);
          msg("Camera unavailable. Type the code instead.");
        }
      }
    }
    start();
    return () => {
      done = true;
      clearTimeout(timer);
      stop();
    };
  }, [active, name]);
  return (
    <div className="wl-tool">
      <button
        type="button"
        ref={button}
        onClick={() => {
          msg("");
          set(!active);
        }}
      >
        <Camera size={17} />
        {active ? "Stop camera" : "Scan QR code"}
      </button>
      {active && <video ref={video} muted playsInline />}
      <small role="status">{note}</small>
    </div>
  );
}
export function Voice({ name = "q", item = false }) {
  const ref = useRef(),
    button = useRef();
  const [note, msg] = useState(""),
    [busy, set] = useState(false);
  useEffect(
    () => () => {
      if (ref.current) {
        ref.current.onend = ref.current.onresult = ref.current.onerror = null;
        ref.current.abort();
      }
    },
    [],
  );
  function speak() {
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech) {
      msg("Speech recognition unavailable. Enter the count below.");
      return;
    }
    if (busy) {
      ref.current.abort();
      return;
    }
    const reader = (ref.current = new Speech());
    reader.lang = "en-IN";
    reader.interimResults = false;
    reader.continuous = false;
    reader.onresult = (e) => {
      const raw = e.results[0][0].transcript,
        parsed = spokenCount(raw);
      const form = button.current.form;
      if (
        !parsed ||
        parsed.count > Number(form.elements.namedItem(name).max || 10000)
      ) {
        msg("Could not read a valid quantity. Try again.");
        return;
      }
      form.elements.namedItem(name).value = parsed.count;
      if (item && parsed.item)
        form.elements.namedItem("item").value = parsed.item;
      msg("Heard “" + raw + "”. Review the fields before saving.");
    };
    reader.onerror = () =>
      msg("Speech unavailable. Type your request instead.");
    reader.onend = () => set(false);
    try {
      reader.start();
      set(true);
      msg("Listening…");
    } catch {
      msg("Microphone unavailable.");
    }
  }
  return (
    <div className="wl-tool">
      <button type="button" ref={button} onClick={speak}>
        <Mic size={17} />
        {busy ? "Stop listening" : "Speak request"}
      </button>
      <small>
        Say “20{item ? " blankets" : ""}”. Your browser may process audio
        online.
      </small>
      <small role="status">{note}</small>
    </div>
  );
}
export function Directions({
  destination,
  query,
  until,
  external = false,
  sample = false,
}) {
  const [active, setActive] = useState(false),
    [fix, locate] = useState(null),
    [note, msg] = useState(""),
    [estimate, show] = useState(null),
    [navigating, setNav] = useState(false),
    [requesting, setRequesting] = useState(false);
  const lookup = useRef(0);
  const tried = useRef(false);
  const gpsWarn = useRef(false);
  const navRef = useRef(false);
  // Keep a synchronous copy so a slow route reply cannot reopen a guide the
  // volunteer already ended.
  function setNavigating(on) {
    navRef.current = on;
    setNav(on);
  }

  useEffect(() => {
    if (!active) return;
    if (!navigator.geolocation) {
      msg(
        "Location is not available in this browser. You can still view the destination on the map.",
      );
      setActive(false);
      setNavigating(false);
      return;
    }
    let current = true,
      got = false;
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        if (!current) return;
        got = true;
        locate([coords.longitude, coords.latitude]);
        if (gpsWarn.current) {
          gpsWarn.current = false;
          msg("");
        }
      },
      (err) => {
        if (!current) return;
        if (err?.code === 1) {
          // Permission denied: stop asking and keep only the destination view.
          current = false;
          ++lookup.current;
          show(null);
          setRequesting(false);
          setNavigating(false);
          setActive(false);
          locate(null);
          msg(
            "Location permission is off. Allow location access in your browser to use navigation.",
          );
          return;
        }
        // A timeout or a brief provider switch can happen in a tunnel or
        // between phone masts. Keep the watch and the last known position.
        gpsWarn.current = true;
        msg(
          got
            ? "GPS signal is weak. Showing your last known position while waiting for a better fix."
            : "Still looking for your position. Check that location is on, or try again near a window.",
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    );
    return () => {
      current = false;
      ++lookup.current;
      navigator.geolocation.clearWatch(watch);
    };
  }, [active]);

  async function checkTraffic() {
    if (!query || !fix) return;
    const request = ++lookup.current;
    setRequesting(true);
    msg(navRef.current ? "Finding a road route…" : "Checking traffic…");
    try {
      const r = await query(fix);
      if (request !== lookup.current) return;
      show({ ...r, at: Date.now() });
      msg("");
    } catch {
      if (request !== lookup.current) return;
      msg(
        navRef.current
          ? "Road route unavailable. The map is showing the straight-line guide. Try Refresh route when stopped."
          : "Traffic unavailable. Check traffic again when stopped.",
      );
    } finally {
      if (request === lookup.current) setRequesting(false);
    }
  }

  // Ask for a driving route once navigation starts, as soon as a fix exists.
  useEffect(() => {
    if (!navigating || !query || !fix || estimate || tried.current) return;
    tried.current = true;
    checkTraffic();
  }, [navigating, query, fix, estimate]);

  // Move focus from the start button to the guidance panel so a second press
  // cannot accidentally end the trip that just began. Ending navigation keeps
  // focus on the button, which becomes "Navigate in map" again.
  const panel = useRef(null);
  const wasNavigating = useRef(false);
  useEffect(() => {
    if (navigating && !wasNavigating.current)
      panel.current?.focus({ preventScroll: true });
    wasNavigating.current = navigating;
  }, [navigating]);

  const guide =
    navigating && fix
      ? guideFor({
          fix,
          destination,
          line: estimate?.line,
          steps: estimate?.steps,
          minutes: estimate?.minutes,
        })
      : null;

  function startNavigation() {
    msg("");
    tried.current = false;
    setNavigating(true);
    if (!active) setActive(true);
  }
  function stopGps() {
    ++lookup.current;
    setRequesting(false);
    setNavigating(false);
    setActive(false);
    locate(null);
    msg("");
    show(null);
    tried.current = false;
    gpsWarn.current = false;
  }

  const steps = guide?.steps || [];
  const upcoming = steps[guide?.stepIndex] || null;
  const kind = !guide
    ? "depart"
    : guide.arrived
      ? "arrive"
      : guide.mode === "route"
        ? maneuverKind(upcoming)
        : "depart";
  const late =
    until &&
    guide?.remainingMinutes != null &&
    !guide.arrived &&
    Date.now() + guide.remainingMinutes * 60000 > until;

  return (
    <div className="wl-tool">
      <b>Next · {destination.name}</b>
      {external && (
        <GoogleRoute
          destination={destination}
          fix={fix}
          sample={sample}
          preview={false}
        />
      )}
      {external && mapDirections(destination.point) && (
        <details className="wl-roads">
          <summary>Road directions in Google Maps</summary>
          <small>
            {sample
              ? "Sample destination only. Do not travel to this example. "
              : ""}
            Opening a link shares this destination with Google. Your device
            supplies the starting point. Choose a route while stopped.
          </small>
          <div className="wl-actions">
            {["driving", "walking"].map((mode) => (
              <a
                key={mode}
                href={mapDirections(
                  destination.point,
                  mode,
                  sample ? undefined : fix,
                  sample,
                )}
                target="_blank"
                rel="noreferrer noopener"
              >
                <Navigation size={16} />
                {mode === "driving" ? "Drive" : "Walk"} ↗
              </a>
            ))}
          </div>
        </details>
      )}
      {fix ? (
        <b>{distanceKm(fix, destination.point).toFixed(2)} km straight line</b>
      ) : active ? (
        <small role="status">Finding your position…</small>
      ) : (
        <small>
          Start GPS to see your position. The map provider may see your
          approximate area.
        </small>
      )}
      <div className="wl-actions">
        <button
          type="button"
          onClick={() => {
            if (active) stopGps();
            else {
              msg("");
              setActive(true);
            }
          }}
        >
          <LocateFixed size={17} />
          {active ? "Stop GPS" : "Start GPS"}
        </button>
        {navigating ? (
          <button
            type="button"
            onClick={() => {
              setNavigating(false);
              msg("");
            }}
          >
            End navigation
          </button>
        ) : (
          <button
            type="button"
            className="wl-nav-start"
            onClick={startNavigation}
          >
            <Navigation size={16} />
            Navigate in map
          </button>
        )}
      </div>
      {!navigating && (
        <small>
          Use while stopped. Navigate in map keeps you on this page.
          {query &&
            " Starting in-map navigation sends your position to Amazon Location for a driving route."}
        </small>
      )}
      {navigating && (
        <section
          className="wl-nav"
          aria-label="In-map navigation"
          ref={panel}
          tabIndex={-1}
        >
          {!guide ? (
            <p role="status">Finding your position…</p>
          ) : (
            <>
              <div className="wl-nav-now">
                <span className="wl-nav-icon" aria-hidden="true">
                  <Maneuver kind={kind} />
                </span>
                <div>
                  <small>
                    {guide.arrived
                      ? "Arrived"
                      : guide.mode === "direct"
                        ? "Direct guide · straight line, not road directions"
                        : guide.distanceToAction != null
                          ? "In " + formatDistance(guide.distanceToAction)
                          : "Next"}
                  </small>
                  <strong aria-live="polite">{guide.instruction}</strong>
                </div>
              </div>
              <div className="wl-nav-stats">
                <span>
                  <b>
                    {guide.arrived ? "0 m" : formatDistance(guide.remaining)}
                  </b>{" "}
                  {guide.mode === "route"
                    ? "remaining by road"
                    : "to go in a straight line"}
                </span>
                {guide.remainingMinutes != null && !guide.arrived && (
                  <span>
                    <b>{guide.remainingMinutes} min</b> driving
                  </span>
                )}
                {guide.mode === "route" && activeInstruction(guide) && (
                  <span>Now: {guide.activeInstruction}</span>
                )}
              </div>
              {late && (
                <p className="wl-nav-warn">
                  At this pace you may miss the deadline.
                </p>
              )}
              {guide.offRoute && (
                <p className="wl-nav-warn" role="alert">
                  You are {formatDistance(guide.offRouteMetres)} from the route.
                  Rejoin the green line, or refresh the route when stopped.
                </p>
              )}
              {guide.mode === "direct" && (
                <small>
                  {query
                    ? "The road route is not available yet, so the map points you toward the pin. It does not follow streets."
                    : "Road directions are switched off on this copy, so the map points you toward the pin. It does not follow streets."}
                </small>
              )}
              {steps.length > 0 && (
                <details className="wl-nav-steps">
                  <summary>All steps ({steps.length})</summary>
                  <ol>
                    {steps.map((s, i) => (
                      <li
                        key={i}
                        aria-current={
                          i === guide.stepIndex ? "step" : undefined
                        }
                        className={i < guide.stepIndex ? "wl-done" : ""}
                      >
                        <span>{s.instruction}</span>
                        {s.distance > 0 && (
                          <small>{formatDistance(s.distance)}</small>
                        )}
                      </li>
                    ))}
                  </ol>
                </details>
              )}
            </>
          )}
        </section>
      )}
      <small role="status">{note}</small>
      <DispatchMap
        places={[
          { ...destination, kind: destination.address ? "depot" : "shelter" },
        ]}
        fix={fix}
        line={estimate?.line}
        nav={
          navigating
            ? {
                active: true,
                mode: guide?.mode || "direct",
                along: guide?.mode === "route" ? guide.along : null,
                heading: guide?.heading ?? null,
              }
            : null
        }
      />
      {fix && query && (
        <>
          <button type="button" onClick={checkTraffic} disabled={requesting}>
            {requesting
              ? navigating
                ? "Finding route…"
                : "Checking traffic…"
              : navigating
                ? "Refresh route"
                : "Check traffic"}
          </button>
          <small>
            This sends your current position to Amazon Location for a driving
            route and time estimate.
          </small>
        </>
      )}
      {estimate && fix && (
        <p>
          Amazon Location · {estimate.minutes} min driving ·{" "}
          {(estimate.metres / 1000).toFixed(1)} km at{" "}
          {new Date(estimate.at).toLocaleTimeString()}
          {until && estimate.at + estimate.minutes * 60000 > until
            ? " · May miss deadline"
            : ""}
        </p>
      )}
    </div>
  );
}

function activeInstruction(guide) {
  return guide.mode === "route" && !guide.arrived && guide.activeInstruction;
}
