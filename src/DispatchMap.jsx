import React, { useEffect, useId, useRef, useState } from "react";
import { MapPinned, LocateFixed, Scan } from "lucide-react";
import "leaflet/dist/leaflet.css";
import "./dispatch-map.css";
import { slicePath, validPoint as valid } from "./nav.mjs";

const tiles = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const latLng = ([lng, lat]) => [lat, lng];

function StreetMap({ places, fix, line, nav }) {
  const host = useRef(null);
  const [engine, setEngine] = useState(null);
  const [status, setStatus] = useState("Loading streets…");
  const [attempt, retry] = useState(0);
  const [follow, setFollow] = useState(false);
  const navOn = !!nav?.active;
  const direct = navOn && nav?.mode === "direct";
  const along = navOn && Number.isFinite(nav?.along) ? nav.along : null;
  const heading = navOn && Number.isFinite(nav?.heading) ? nav.heading : null;
  const points = places.map((p) => latLng(p.point));
  const road = line?.length > 1 && line.every(valid) ? line.map(latLng) : [];
  const here = valid(fix) ? latLng(fix) : null;
  // Polls return new arrays even when the locations haven't changed.
  const pins = JSON.stringify(
    places.map(({ name, kind }, i) => [name, kind, points[i]]),
  );
  const geometry = JSON.stringify(road);
  const position = JSON.stringify(here);
  const view = useRef(null);
  view.current = [...points, ...road, ...(here ? [here] : [])];

  function fit(map) {
    map.closePopup();
    map.fitBounds(view.current, {
      paddingTopLeft: [56, 48],
      paddingBottomRight: [34, 38],
      maxZoom: 16,
      animate: false,
    });
  }

  useEffect(() => {
    let disposed = false,
      map,
      observer;
    setStatus("Loading streets…");
    import("leaflet")
      .then(({ default: L }) => {
        if (disposed) return;
        map = L.map(host.current, {
          scrollWheelZoom: false,
          zoomAnimation: false,
          fadeAnimation: false,
          attributionControl: false,
          maxZoom: 19,
          minZoom: 1,
        });
        fit(map);
        const streets = L.tileLayer(tiles, {
          maxZoom: 19,
          updateWhenIdle: true,
          referrerPolicy: "strict-origin-when-cross-origin",
        });
        let failed = false;
        streets.on("loading", () => {
          failed = false;
        });
        streets.on("tileerror", () => {
          failed = true;
        });
        streets.on("load", () => {
          if (!disposed)
            setStatus(
              failed
                ? "Some streets could not load. Pins still show the locations."
                : "",
            );
        });
        streets.addTo(map);
        map.on("dragstart", () => setFollow(false));
        observer = new ResizeObserver(() =>
          map.invalidateSize({ animate: false }),
        );
        observer.observe(host.current);
        setEngine({ L, map, markers: [] });
      })
      .catch(() => {
        if (!disposed)
          setStatus("The map could not load. Check your connection.");
      });
    return () => {
      disposed = true;
      observer?.disconnect();
      map?.remove();
    };
  }, [attempt]);

  useEffect(() => {
    if (!engine) return;
    const { L, map } = engine;
    const group = L.layerGroup().addTo(map);
    engine.markers = JSON.parse(pins).map(([name, kind, point], i) => {
      const label = document.createElement("span");
      label.textContent = name;
      const icon = L.divIcon({
        className: "wl-pin wl-" + (kind === "depot" ? "depot" : "stop"),
        html: "<span>" + (i + 1) + "</span>",
        iconAnchor: [17, 39],
        iconSize: [34, 40],
        popupAnchor: [0, -36],
      });
      const marker = L.marker(point, { icon, title: name }).addTo(group);
      marker.getElement().setAttribute("aria-label", name);
      return marker.bindPopup(label, { maxWidth: 160 });
    });
    return () => group.remove();
  }, [engine, pins]);

  // Outside navigation, keep the whole journey in view. During navigation the
  // camera follows the driver instead so the view does not jump on every fix.
  useEffect(() => {
    if (!engine || navOn) return;
    setFollow(false);
    fit(engine.map);
  }, [engine, pins, geometry, !!here, navOn]);

  function followView(map, at) {
    if (direct && points[0])
      map.fitBounds([at, points[0]], {
        padding: [40, 40],
        maxZoom: 17,
        animate: false,
      });
    else map.setView(at, 17, { animate: false });
  }

  useEffect(() => {
    if (!engine) return;
    if (navOn) {
      setFollow(true);
      if (here) followView(engine.map, here);
    } else {
      setFollow(false);
      fit(engine.map);
    }
  }, [engine, navOn, direct]);

  useEffect(() => {
    if (!engine) return;
    const { L, map } = engine;
    const group = L.layerGroup().addTo(map);
    const current = JSON.parse(position);
    const raw =
      Array.isArray(line) && line.length > 1 && line.every(valid) ? line : [];
    const path = JSON.parse(geometry);
    const routing = navOn && along !== null;
    if (raw.length && routing) {
      const done = slicePath(raw, 0, along).map(latLng);
      const ahead = slicePath(raw, along, Infinity).map(latLng);
      if (done.length > 1)
        L.polyline(done, {
          color: "#7f9a92",
          weight: 4,
          opacity: 0.9,
          dashArray: "2 7",
          interactive: false,
        }).addTo(group);
      if (ahead.length > 1) {
        L.polyline(ahead, {
          color: "white",
          weight: 9,
          interactive: false,
        }).addTo(group);
        L.polyline(ahead, {
          color: "#09634f",
          weight: 6,
          interactive: false,
        }).addTo(group);
      }
    } else if (path.length) {
      L.polyline(path, { color: "white", weight: 8, interactive: false }).addTo(
        group,
      );
      L.polyline(path, {
        color: "#09634f",
        weight: 5,
        interactive: false,
      }).addTo(group);
    } else if (current) {
      L.polyline([current, JSON.parse(pins)[0][2]], {
        color: "#113a32",
        weight: 3,
        dashArray: "4 8",
        interactive: false,
      }).addTo(group);
    }
    if (current) {
      if (navOn) {
        const arrow = heading !== null;
        const icon = L.divIcon({
          className: "wl-me",
          html:
            '<svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true"' +
            (arrow
              ? ' style="transform:rotate(' + Math.round(heading) + 'deg)"'
              : "") +
            '><circle cx="17" cy="17" r="15" fill="#1265c6" stroke="white" stroke-width="3"/>' +
            (arrow
              ? '<path d="M17 6 L24 22 L17 18.5 L10 22 Z" fill="white"/>'
              : '<circle cx="17" cy="17" r="6" fill="white"/>') +
            "</svg>",
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        });
        L.marker(current, {
          icon,
          interactive: false,
          keyboard: false,
          title: "Your position",
        }).addTo(group);
      } else {
        L.circleMarker(current, {
          radius: 9,
          weight: 3,
          color: "white",
          fillColor: "#1265c6",
          fillOpacity: 1,
        })
          .bindPopup("Your position")
          .addTo(group);
      }
      if (follow) {
        // A straight-line guide has no street turns to show, so keep both the
        // driver and the destination pin in view. Road routes zoom in and follow.
        if (navOn && direct && points[0])
          map.fitBounds([current, points[0]], {
            padding: [40, 40],
            maxZoom: 17,
            animate: false,
          });
        else
          map.setView(current, navOn ? 17 : map.getZoom(), { animate: false });
      }
    }
    return () => group.remove();
  }, [engine, position, pins, geometry, follow, navOn, direct, along, heading]);

  return (
    <>
      <div className="wl-sheet">
        <div
          className="wl-streets"
          role="region"
          aria-label="Street map"
          ref={host}
        />
        <a
          className="wl-credit"
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
        >
          © OpenStreetMap contributors
        </a>
      </div>
      {status && (
        <div className="wl-map-status" role="status">
          {status}
          {status.includes("could") && (
            <button
              type="button"
              onClick={() => {
                setEngine(null);
                retry((x) => x + 1);
              }}
            >
              Retry map
            </button>
          )}
        </div>
      )}
      <div className="wl-map-tools">
        <button
          type="button"
          disabled={!engine}
          onClick={() => {
            setFollow(false);
            fit(engine.map);
          }}
        >
          <Scan />
          Fit all
        </button>
        {here && (
          <button
            type="button"
            disabled={!engine}
            aria-pressed={follow}
            onClick={() => {
              if (!follow) {
                if (direct) followView(engine.map, here);
                else
                  engine.map.setView(here, navOn ? 17 : 16, { animate: false });
              }
              setFollow(!follow);
            }}
          >
            <LocateFixed />
            {follow ? "Following you" : navOn ? "Recenter on me" : "Follow me"}
          </button>
        )}
        {places.map(({ id, name, kind }, i) => (
          <button
            type="button"
            disabled={!engine}
            key={id || i}
            onClick={() => {
              setFollow(false);
              engine.map.setView(points[i], 16, { animate: false });
              engine.markers[i]?.openPopup();
            }}
          >
            <span className={kind === "depot" ? "wl-depot" : "wl-stop"}>
              {i + 1}
            </span>
            {name}
          </button>
        ))}
      </div>
      <small>
        <a
          href="/leaflet-license.html"
          target="_blank"
          rel="noopener noreferrer"
          style={{ display: "inline" }}
        >
          Leaflet licence
        </a>{" "}
        ·{" "}
        <a
          href="https://www.openstreetmap.org/fixthemap"
          target="_blank"
          rel="noopener noreferrer"
          style={{ display: "inline" }}
        >
          Report a map issue
        </a>
      </small>
      {here && (
        <small className="wl-map-key">
          {navOn && road.length ? (
            <>
              Blue arrow · You. Green line · Route ahead. Grey dotted line ·
              Already travelled.
            </>
          ) : navOn ? (
            <>
              Blue arrow · You. Dotted line · Straight-line guide to the
              destination pin.
            </>
          ) : (
            <>
              Blue dot · You.{" "}
              {road.length
                ? "Green line · Last driving route."
                : "Dotted line · Straight-line distance only."}
            </>
          )}
        </small>
      )}
    </>
  );
}

export default function DispatchMap({
  places = [],
  fix = null,
  line = [],
  nav = null,
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const shown = places.filter((p) => valid(p?.point));
  if (!places.length) return null;
  const coverageWarning =
    (shown.length !== places.length || (fix && !valid(fix))) && (
      <small>Some locations are outside street map coverage.</small>
    );
  // Trip maps only appear during navigation. Team locations keep the toggle.
  if (nav && !nav.active) return coverageWarning;
  return (
    <div className="wl-dispatch-map">
      {!!shown.length && nav && (
        <StreetMap places={shown} fix={fix} line={line} nav={nav} />
      )}
      {!!shown.length && !nav && (
        <>
          <button
            type="button"
            className="wl-show-map"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen(!open)}
          >
            <MapPinned />
            {open ? "Hide map" : "Show map"}
          </button>
          <small>
            Opening the map shares the area you view with OpenStreetMap.
          </small>
          <div id={id} hidden={!open}>
            {open && (
              <StreetMap places={shown} fix={fix} line={line} nav={nav} />
            )}
          </div>
        </>
      )}
      {coverageWarning}
    </div>
  );
}
