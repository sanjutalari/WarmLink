export const names = [
  "AIIMS Shelter",
  "Safdarjung Shelter",
  "Green Park Shelter",
];
export const roads = [
  [0, 10, 12, 14],
  [10, 0, 10, 16],
  [12, 10, 0, 8],
  [14, 16, 8, 0],
];
export const clock = (t) =>
  String(Math.floor(t / 60) % 24).padStart(2, "0") +
  ":" +
  String(t % 60).padStart(2, "0");
export const sum = (a) => a.reduce((x, y) => x + y, 0);
export const net = (s) => Math.max(0, s.target - s.external);
export const need = (s) => Math.max(0, net(s) - s.received);
export const stale = (s, time) => time - s.verified > 60;
const permutations = (xs) =>
  xs.length
    ? xs.flatMap((x) =>
        permutations(xs.filter((y) => y !== x)).map((p) => [x, ...p]),
      )
    : [[]];
export function itinerary(sites, units, start, from = 0) {
  let best;
  for (const seq of permutations(units.flatMap((x, i) => (x ? [i] : [])))) {
    let at = from,
      t = start,
      ok = true,
      stops = [];
    for (const i of seq) {
      t += roads[at][i + 1];
      at = i + 1;
      stops.push({ i, arrive: t, finish: t + 5, q: units[i] });
      t += 5;
      if (t > sites[i].deadline || !sites[i].open) ok = false;
    }
    const end = t + roads[at][0];
    if (ok && (!best || end < best.end)) best = { end, stops };
  }
  return best;
}
export function plan(
  sites,
  qty,
  start,
  from = 0,
  protect = [],
  ignoreRoads = false,
) {
  const units = sites.map(() => 0);
  const viable = sites.map(
    (s, i) => s.open && !stale(s, start) && s.deadline >= start && need(s) > 0,
  );
  const route = () =>
    ignoreRoads ? { end: 0, stops: [] } : itinerary(sites, units, start, from);
  for (let i = 0; i < sites.length; i++)
    if (viable[i] && protect[i]) {
      units[i] = Math.min(protect[i], need(sites[i]), qty - sum(units));
      if (!route()) units[i] = 0;
    }
  while (sum(units) < qty) {
    let choices = [];
    sites.forEach((s, i) => {
      if (!viable[i] || units[i] >= need(s)) return;
      units[i]++;
      const r = route();
      units[i]--;
      if (r)
        choices.push({
          i,
          c: (s.received + units[i]) / net(s),
          d: s.deadline,
          t: r.end,
        });
    });
    if (!choices.length) break;
    choices.sort((a, b) => a.c - b.c || a.d - b.d || a.t - b.t || a.i - b.i);
    units[choices[0].i]++;
  }
  return { ...route(), units, spare: qty - sum(units) };
}
export function site(target, external = 0, deadline = 1140) {
  return {
    target,
    external,
    deadline,
    open: true,
    verified: 1080,
    received: 0,
  };
}
export function replay(kind) {
  const sites = [
    site(60, kind === "steady" ? 0 : 40),
    site(40),
    site(kind === "steady" ? 0 : 40, 0, kind === "late" ? 1120 : 1140),
  ];
  if (kind === "stale") sites[2].verified = 1010;
  let fixed = [Math.min(60, need(sites[0])), 40, 0];
  let a = plan(sites, 100, 1095, 1, [60, 40, 0]).units;
  return [fixed, kind === "decline" ? fixed : a].map((q) => {
    const r = itinerary(sites, q, 1095, 1);
    return {
      q,
      minutes: r.end - 1085,
      end: r.end,
      last: r.stops.at(-1).finish,
      count: sum(q),
      total: sum(sites.map(net)),
    };
  });
}
