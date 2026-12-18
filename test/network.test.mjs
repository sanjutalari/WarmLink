import assert from "node:assert/strict";
import test from "node:test";
import {
  apply,
  newTeam,
  boardView,
  catalog,
  refresh,
} from "../api/network.mjs";
import { seed, transition, view } from "../api/shift.mjs";
import { traffic, notify } from "../api/services.mjs";
import { distanceKm, spokenCount } from "../src/field.mjs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QRCodeSVG } from "qrcode.react";
import sharp from "sharp";
import jsQR from "jsqr";
const co = { role: "co", sub: "a" },
  lead = { role: "lead", sub: "b" },
  one = { role: "v:c", sub: "c" },
  two = { role: "v:d", sub: "d" },
  staff = { role: "s0", sub: "e" },
  donor = { role: "donor", sub: "f" };
const until = 86400000;
function setup() {
  let s = newTeam("Relief");
  const run = (m, type, f = {}, now = 0) =>
    (s = apply(s, m, { type, ...f }, now));
  for (let i = 0; i < 4; i++)
    run(co, "site", { name: "Shelter " + i, point: [77 + i, 28] });
  for (let i = 0; i < 2; i++)
    run(co, "depot", {
      name: "Desk " + i,
      point: [77 + i, 29],
      public: i === 0,
      address: "Desk address " + i,
    });
  const site = s.sites[0].id,
    depot = s.depots[0].id,
    item = "blankets";
  for (const member of [lead, one, two, staff])
    run(co, "member", { member, site });
  run(staff, "request", { site, item, q: 80, until });
  run(lead, "intake", { depot, item, q: 50 });
  run(co, "offer", { depot, item, q: 25 });
  return { run, get: () => s, trip: s.trips[0].id, item, depot, site };
}
test("original shift expires without a release and rejects old handover", () => {
  const s = transition(
    seed("ready"),
    "maya",
    { type: "claim", capacity: 100 },
    0,
  );
  assert.equal(view(s, "dev", 599999).run.status, "claimed");
  assert.equal(view(s, "dev", 600000).run.status, "offered");
  assert.throws(() =>
    transition(s, "lead", { type: "pickup", q: 100, code: s.run.code }, 600000),
  );
  assert.equal(
    transition(s, "dev", { type: "claim", capacity: 100 }, 600000).run.owner,
    "dev",
  );
});
test("standby promotion is deterministic on timeout, code is private and unused slots expire", () => {
  const { run, get, trip } = setup();
  run(one, "claim", { trip, capacity: 25 });
  run(two, "standby", { trip, capacity: 25 });
  assert.equal(boardView(get(), lead, 5).trips[0].code, undefined);
  const t = boardView(get(), two, 600000).trips[0];
  assert.equal(t.mine, true);
  assert.ok(t.code);
  assert.equal(t.expires, 1200000);
  assert.equal(boardView(get(), one, 600001).trips[0].code, undefined);
  assert.equal(
    refresh(structuredClone(get()), 1200000).trips[0].status,
    "open",
  );
  run(lead, "pickup", { trip, q: 25, code: t.code }, 600001);
  assert.equal(refresh(get(), 9999999).trips[0].status, "moving");
});
test("parallel trips reserve independently and cannot overcommit a need", () => {
  const { run, get, depot, item, trip } = setup();
  run(lead, "intake", { depot, item, q: 100 });
  run(co, "offer", { depot, item, q: 100 });
  assert.equal(get().trips[1].q, 55);
  assert.equal(get().stock[0].free, 70);
  assert.throws(() => run(co, "offer", { depot, item, q: 1 }));
  run(one, "claim", { trip, capacity: 25 });
  const b = get().trips[1].id;
  assert.throws(() => run(one, "claim", { trip: b, capacity: 55 }));
  run(two, "claim", { trip: b, capacity: 55 });
  run(co, "cancel", { trip: b });
  assert.equal(get().stock[0].free, 125);
  assert.equal(get().trips[0].owner, one.sub);
});
test("new supply, second depot, restricted site, receipt, refused stock and returns", () => {
  const { run, get } = setup();
  const depot = get().depots[1].id,
    item = "water";
  run(lead, "intake", { depot, item, q: 30 });
  run(staff, "request", { site: get().sites[0].id, item, q: 20, until });
  assert.throws(() =>
    run(staff, "request", { site: get().sites[3].id, item, q: 20, until }),
  );
  run(co, "offer", { depot, item, q: 30 });
  const trip = get().trips[1].id;
  run(one, "claim", { trip, capacity: 20 });
  const code = get().trips[1].code;
  assert.throws(() => run(lead, "pickup", { trip, q: 20, code: "wrong" }));
  run(lead, "pickup", { trip, q: 20, code });
  run(one, "arrive", { trip });
  assert.equal(boardView(get(), staff, 0).trips.length, 1);
  run(staff, "receipt", { trip, q: 15 });
  assert.throws(() => run(lead, "return", { trip, q: 6, bad: 0 }));
  run(lead, "return", { trip, q: 4, bad: 1 });
  assert.deepEqual(get().stock[1], {
    depot,
    item,
    free: 14,
    intake: 30,
    delivered: 15,
    damaged: 1,
  });
});
test("reroute split, rejection, stale needs, owner checks and acceptance", () => {
  const { run, get, item, trip, site } = setup();
  run(one, "claim", { trip, capacity: 25 });
  run(lead, "pickup", { trip, q: 25, code: get().trips[0].code });
  run(staff, "request", { site, item, q: 10, until });
  run(co, "request", { site: get().sites[3].id, item, q: 15, until });
  run(co, "propose", { trip });
  assert.throws(() => run(two, "decision", { trip, accept: true }));
  run(one, "decision", { trip, accept: false });
  run(co, "propose", { trip });
  run(staff, "request", { site, item, q: 10, until });
  assert.throws(() => run(one, "decision", { trip, accept: true }));
  run(co, "propose", { trip });
  run(one, "decision", { trip, accept: true });
  assert.deepEqual(
    get().trips[0].stops.map((x) => x.q),
    [10, 15],
  );
});
test("public catalog excludes private addresses and codes, a pledge adds no stock until verified", () => {
  const { run, get, depot, item } = setup();
  const data = catalog(get(), 0);
  assert.equal(data.depots.length, 1);
  assert.equal(data.needs[0].q, 30);
  assert.equal(JSON.stringify(data).includes("Shelter"), false);
  assert.throws(() => run(donor, "intake", { depot, item, q: 10 }));
  assert.throws(() => run(donor, "pledge", { depot, item, q: 31 }));
  run(donor, "pledge", { depot, item, q: 20 });
  assert.equal(catalog(get(), 0).needs[0].q, 10);
  assert.equal(get().stock[0].free, 25);
  assert.equal(boardView(get(), lead, 1).pledges[0].code, undefined);
  assert.equal(
    boardView(get(), { ...donor, sub: "other" }, 1).pledges.length,
    0,
  );
  const p = boardView(get(), donor, 1).pledges[0];
  assert.throws(() =>
    run(lead, "collect", { pledge: p.id, q: 20, code: "wrong" }),
  );
  run(lead, "collect", { pledge: p.id, q: 20, code: p.code });
  assert.equal(get().stock[0].free, 45);
  assert.throws(() =>
    run(lead, "collect", { pledge: p.id, q: 20, code: p.code }),
  );
});
test("access is team-specific and assigned staff see only their shelter", () => {
  const { get, run, depot } = setup();
  assert.equal(boardView(newTeam("Other"), one), null);
  assert.equal(boardView(get(), staff, 1).sites.length, 1);
  assert.throws(() =>
    run({ ...lead, sub: "outsider" }, "intake", { depot, item: "food", q: 1 }),
  );
  assert.throws(() => run(co, "site", { name: "Bad", point: [0, 99] }));
});
test("voice, distance and QR round trip without device permissions", async () => {
  assert.deepEqual(spokenCount("We need twenty-five blankets."), {
    count: 25,
    item: "blankets",
  });
  assert.deepEqual(spokenCount("50 water bottles"), {
    count: 50,
    item: "water bottles",
  });
  assert.equal(spokenCount("2 or 3 blankets"), null);
  assert.equal(spokenCount("none"), null);
  assert.equal(Math.round(distanceKm([77, 28], [77, 29])), 111);
  const svg = renderToStaticMarkup(
    createElement(QRCodeSVG, { value: "WL:123456", marginSize: 4, size: 200 }),
  );
  const { data, info } = await sharp(Buffer.from(svg))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(
    jsQR(new Uint8ClampedArray(data), info.width, info.height).data,
    "WL:123456",
  );
});
test("service adapters use real-time driving settings and only the volunteer topic (mocked)", async () => {
  let input;
  const client = {
    async send(cmd) {
      input = cmd.input;
      return {
        Routes: [
          {
            Legs: [
              {
                Geometry: {
                  LineString: [
                    [77, 28],
                    [78, 29],
                  ],
                },
                VehicleLegDetails: {
                  TravelSteps: [
                    {
                      Instruction: "Head east on Janpath",
                      Type: "Depart",
                      Distance: 600,
                      Duration: 30,
                      GeometryOffset: 0,
                    },
                    {
                      Instruction: "Turn left onto Ring Road",
                      Type: "Turn",
                      TurnStepDetails: { SteeringDirection: "Left" },
                      Distance: 1020,
                      Duration: 31,
                      GeometryOffset: 1,
                    },
                    {
                      Instruction: "Arrive at AIIMS",
                      Type: "Arrive",
                      Distance: 0,
                      Duration: 0,
                      GeometryOffset: 1,
                    },
                  ],
                },
              },
            ],
            Summary: { Duration: 61, Distance: 1620 },
          },
        ],
      };
    },
  };
  assert.deepEqual(await traffic([77, 28], [78, 29], client), {
    minutes: 2,
    metres: 1620,
    line: [
      [77, 28],
      [78, 29],
    ],
    steps: [
      {
        instruction: "Head east on Janpath",
        type: "Depart",
        steering: null,
        distance: 600,
        duration: 30,
        at: [77, 28],
      },
      {
        instruction: "Turn left onto Ring Road",
        type: "Turn",
        steering: "Left",
        distance: 1020,
        duration: 31,
        at: [78, 29],
      },
      {
        instruction: "Arrive at AIIMS",
        type: "Arrive",
        steering: null,
        distance: 0,
        duration: 0,
        at: [78, 29],
      },
    ],
  });
  assert.equal(input.DepartNow, true);
  assert.equal(input.Traffic.Usage, "UseTrafficData");
  assert.deepEqual(input.LegAdditionalFeatures, [
    "Summary",
    "TravelStepInstructions",
  ]);
  assert.equal(input.TravelStepType, "Default");
  assert.equal(input.InstructionsMeasurementSystem, "Metric");
  const sub = "a".repeat(36);
  assert.equal(await notify(sub, client, ""), "SMS off");
  await notify(sub, client, "test-");
  assert.equal(input.TopicArn, "test-" + sub);
  assert.ok(!input.Message.includes(sub));
  assert.match(
    await notify(
      sub,
      {
        send() {
          throw Error();
        },
      },
      "test-",
    ),
    /unconfirmed/,
  );
});

test("classic backups inherit the next slot without exposing their code", () => {
  let s = transition(
    seed("ready"),
    "maya",
    { type: "claim", capacity: 100 },
    0,
  );
  const original = s.run.code;
  s = transition(s, "dev", { type: "standby", capacity: 100 }, 12);
  assert.equal(view(s, "dev", 15).run.queue, undefined);
  assert.equal(view(s, "dev", 15).run.code, undefined);
  const next = view(s, "dev", 600000).run;
  assert.equal(next.owner, "dev");
  assert.notEqual(next.code, original);
  assert.throws(() =>
    transition(s, "lead", { type: "pickup", q: 100, code: original }, 600001),
  );
  assert.equal(
    transition(s, "lead", { type: "pickup", q: 100, code: next.code }, 600001)
      .run.owner,
    "dev",
  );
});
