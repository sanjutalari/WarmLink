// In-map navigation helpers. Coordinates are [longitude, latitude] throughout.
const R = 6371008.8;
const RAD = Math.PI / 180;
const COMPASS = [
  "north",
  "north-east",
  "east",
  "south-east",
  "south",
  "south-west",
  "west",
  "north-west",
];

export function validPoint(p) {
  return (
    Array.isArray(p) &&
    p.length === 2 &&
    p.every(Number.isFinite) &&
    Math.abs(p[0]) <= 180 &&
    Math.abs(p[1]) <= 85.05112878
  );
}

export function metresBetween(a, b) {
  const h =
    Math.sin(((b[1] - a[1]) * RAD) / 2) ** 2 +
    Math.cos(a[1] * RAD) *
      Math.cos(b[1] * RAD) *
      Math.sin(((b[0] - a[0]) * RAD) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function bearingBetween(a, b) {
  const p1 = a[1] * RAD,
    p2 = b[1] * RAD,
    dl = (b[0] - a[0]) * RAD;
  const y = Math.sin(dl) * Math.cos(p2);
  const x =
    Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

export function compassWord(degrees) {
  const turn = (((degrees % 360) + 360) % 360) / 45;
  return COMPASS[Math.round(turn) % 8];
}

export function formatDistance(metres) {
  if (!Number.isFinite(metres)) return "";
  const rounded = Math.round(Math.max(0, metres) / 10) * 10;
  if (rounded < 1000) return rounded + " m";
  const km = rounded / 1000;
  return km.toFixed(km < 10 ? 1 : 0) + " km";
}

export function cumulative(points) {
  const out = [0];
  for (let i = 1; i < points.length; i++)
    out.push(out[i - 1] + metresBetween(points[i - 1], points[i]));
  return out;
}

// Point at a given distance from the start of the path.
function pointAt(points, cum, distance) {
  if (distance <= 0) return points[0].slice();
  const last = points.length - 1;
  if (distance >= cum[last]) return points[last].slice();
  let i = 1;
  while (i < last && cum[i] < distance) i++;
  const span = cum[i] - cum[i - 1];
  const t = span > 0 ? (distance - cum[i - 1]) / span : 0;
  return [
    points[i - 1][0] + t * (points[i][0] - points[i - 1][0]),
    points[i - 1][1] + t * (points[i][1] - points[i - 1][1]),
  ];
}

// Part of a path between two distances from its start, with cut ends interpolated.
export function slicePath(points, from = 0, to = Infinity) {
  if (!Array.isArray(points) || points.length < 2) return [];
  const cum = cumulative(points);
  const total = cum[cum.length - 1];
  const a = Math.max(0, Math.min(from, total));
  const b = Math.max(a, Math.min(to, total));
  const out = [pointAt(points, cum, a)];
  for (let i = 0; i < points.length; i++)
    if (cum[i] > a && cum[i] < b) out.push(points[i].slice());
  out.push(pointAt(points, cum, b));
  return out;
}

// Nearest point on the path to p, measured in metres along and away from the path.
export function projectOnPath(p, points, cum = cumulative(points)) {
  let best = null;
  const cos = Math.cos(p[1] * RAD);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    const ax = (a[0] - p[0]) * cos * RAD * R,
      ay = (a[1] - p[1]) * RAD * R;
    const bx = (b[0] - p[0]) * cos * RAD * R,
      by = (b[1] - p[1]) * RAD * R;
    const dx = bx - ax,
      dy = by - ay;
    const len = dx * dx + dy * dy;
    let t = len > 0 ? -(ax * dx + ay * dy) / len : 0;
    t = Math.max(0, Math.min(1, t));
    const away = Math.hypot(ax + t * dx, ay + t * dy);
    if (!best || away < best.away) {
      const span = cum[i] - cum[i - 1];
      best = {
        along: cum[i - 1] + t * span,
        away,
        index: i - 1,
        point: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])],
      };
    }
  }
  return best;
}

export function withStarts(steps) {
  let at = 0;
  return (Array.isArray(steps) ? steps : [])
    .filter((s) => s && typeof s.instruction === "string" && s.instruction)
    .map((s) => {
      const distance = Math.max(0, Number(s.distance) || 0);
      const step = {
        instruction: s.instruction,
        type: s.type || "Continue",
        steering: s.steering || null,
        distance,
        duration: Math.max(0, Number(s.duration) || 0),
        start: at,
      };
      at += distance;
      return step;
    });
}

export function maneuverKind(step) {
  const type = step?.type || "";
  if (type === "Arrive") return "arrive";
  if (type === "Depart") return "depart";
  if (type.startsWith("Roundabout")) return "roundabout";
  if (type === "UTurn") return "uturn";
  if (step?.steering === "Left") return "left";
  if (step?.steering === "Right") return "right";
  return "straight";
}

const arrivedText = (name) => `You have arrived at ${name}.`;

// Guidance for the current position. Uses road steps when a driving route is
// available, otherwise an honest straight-line guide to the destination pin.
export function guideFor({
  fix,
  destination,
  line = [],
  steps = [],
  minutes = null,
  arrivedMetres = 25,
  offRouteMetres = 70,
}) {
  if (!validPoint(fix) || !validPoint(destination?.point)) return null;
  const dest = destination.point;
  const name = destination.name || "destination";
  const straight = metresBetween(fix, dest);
  const road =
    Array.isArray(line) && line.length > 1 && line.every(validPoint) && line;

  if (!road) {
    const arrived = straight <= arrivedMetres;
    const heading = bearingBetween(fix, dest);
    return {
      mode: "direct",
      arrived,
      remaining: straight,
      remainingMinutes: null,
      instruction: arrived
        ? arrivedText(name)
        : `Head ${compassWord(heading)} toward ${name}.`,
      activeInstruction: null,
      distanceToAction: null,
      heading,
      stepIndex: -1,
      steps: [],
      offRoute: false,
      offRouteMetres: 0,
      total: 0,
    };
  }

  const cum = cumulative(road);
  const total = cum[cum.length - 1];
  const hit = projectOnPath(fix, road, cum);
  const remaining = Math.max(0, total - hit.along);
  // Near the end of the line and near the pin. Both matter: a provider line
  // can stop a little short of the entrance, and a volunteer can cut across
  // the last few metres to the door.
  const arrived = remaining <= arrivedMetres && straight <= arrivedMetres;
  const list = withStarts(steps);
  const offRoute = !arrived && hit.away > offRouteMetres;

  const segment = Math.min(hit.index, road.length - 2);
  let heading = bearingBetween(road[segment], road[segment + 1]);
  if (arrived) heading = bearingBetween(fix, dest);

  let stepIndex = -1;
  for (let i = 0; i < list.length; i++)
    if (list[i].start > hit.along + 1.5) {
      stepIndex = i;
      break;
    }

  let instruction,
    activeInstruction = null,
    distanceToAction = null;
  if (arrived) {
    instruction = arrivedText(name);
  } else if (stepIndex >= 0) {
    const upcoming = list[stepIndex];
    instruction = upcoming.instruction;
    distanceToAction = Math.max(0, upcoming.start - hit.along);
    if (stepIndex > 0) activeInstruction = list[stepIndex - 1].instruction;
  } else if (list.length) {
    instruction = list[list.length - 1].instruction;
  } else {
    instruction = `Follow the green route to ${name}.`;
  }
  if (activeInstruction === instruction) activeInstruction = null;

  let remainingMinutes = null;
  if (!arrived) {
    const spent = list.reduce((sum, s) => sum + (s.duration || 0), 0);
    if (spreadPositive(list)) {
      let seconds = 0;
      if (stepIndex < 0) seconds = spent * (total > 0 ? remaining / total : 0);
      else {
        for (let i = stepIndex; i < list.length; i++)
          seconds += list[i].duration || 0;
        if (stepIndex > 0) {
          const now = list[stepIndex - 1];
          if (now.distance > 0) {
            const left = Math.max(0, now.start + now.distance - hit.along);
            seconds += now.duration * Math.min(1, left / now.distance);
          }
        }
      }
      remainingMinutes = Math.max(0, Math.ceil(seconds / 60));
    } else if (Number.isFinite(minutes) && minutes >= 0 && total > 0) {
      remainingMinutes = Math.max(
        1,
        Math.ceil(minutes * Math.min(1, remaining / total)),
      );
    }
  }

  return {
    mode: "route",
    arrived,
    remaining,
    remainingMinutes,
    instruction,
    activeInstruction,
    distanceToAction,
    heading,
    stepIndex,
    steps: list,
    offRoute,
    offRouteMetres: arrived ? 0 : hit.away,
    along: hit.along,
    total,
  };
}

function spreadPositive(list) {
  return list.some((s) => (s.duration || 0) > 0);
}
