import test from "node:test";
import assert from "node:assert/strict";
import {
  bearingBetween,
  compassWord,
  formatDistance,
  guideFor,
  maneuverKind,
  metresBetween,
  slicePath,
  withStarts,
} from "../src/nav.mjs";

// A small route near the equator: east along a road, then north at a corner.
const A = [0, 0];
const B = [0.001, 0];
const C = [0.002, 0];
const D = [0.002, 0.001];
const line = [A, B, C, D];
const leg = metresBetween(A, B);
const steps = [
  {
    instruction: "Head east on A Road",
    type: "Depart",
    distance: leg,
    duration: 20,
    steering: null,
  },
  {
    instruction: "Turn right onto B Road",
    type: "Turn",
    distance: leg,
    duration: 30,
    steering: "Right",
  },
  {
    instruction: "Turn left onto C Road",
    type: "Turn",
    distance: leg,
    duration: 25,
    steering: "Left",
  },
  {
    instruction: "Arrive at Shelter",
    type: "Arrive",
    distance: 0,
    duration: 0,
    steering: null,
  },
];
const destination = { name: "Shelter", point: D };

test("distances, bearings and compass words read like a driver expects", () => {
  assert.equal(Math.round(metresBetween(A, B)), 111);
  assert.equal(Math.round(bearingBetween(A, B)), 90);
  assert.equal(Math.round(bearingBetween(C, D)), 0);
  assert.equal(compassWord(0), "north");
  assert.equal(compassWord(47), "north-east");
  assert.equal(compassWord(90), "east");
  assert.equal(compassWord(359), "north");
  assert.equal(formatDistance(42), "40 m");
  assert.equal(formatDistance(994), "990 m");
  assert.equal(formatDistance(996), "1.0 km");
  assert.equal(formatDistance(1240), "1.2 km");
  assert.equal(formatDistance(12500), "13 km");
});

test("steps are placed along the route by their own distances", () => {
  const list = withStarts(steps);
  assert.equal(list.length, 4);
  assert.equal(list[0].start, 0);
  assert.ok(Math.abs(list[1].start - leg) < 0.001);
  assert.ok(Math.abs(list[3].start - 3 * leg) < 0.001);
  assert.equal(maneuverKind(list[0]), "depart");
  assert.equal(maneuverKind(list[1]), "right");
  assert.equal(maneuverKind(list[2]), "left");
  assert.equal(maneuverKind(list[3]), "arrive");
  assert.equal(maneuverKind({ type: "RoundaboutEnter" }), "roundabout");
  assert.equal(maneuverKind({ type: "UTurn" }), "uturn");
});

test("a path can be cut at the driver's progress in either direction", () => {
  const half = slicePath(line, 0, leg / 2);
  assert.equal(half.length, 2);
  assert.ok(Math.abs(half[1][0] - 0.0005) < 1e-9);
  assert.equal(half[1][1], 0);
  const ahead = slicePath(line, leg / 2, Infinity);
  assert.equal(ahead[0][0], half[1][0]);
  assert.deepEqual(ahead[ahead.length - 1], D);
  assert.equal(slicePath(line, 5 * leg, 6 * leg).length, 2);
  assert.deepEqual(slicePath([A], 0, 10), []);
});

test("road guidance names the next maneuver, the current road and time left", () => {
  const start = guideFor({
    fix: [0.0005, 0],
    destination,
    line,
    steps,
  });
  assert.equal(start.mode, "route");
  assert.equal(start.arrived, false);
  assert.equal(start.offRoute, false);
  assert.equal(start.instruction, "Turn right onto B Road");
  assert.equal(start.activeInstruction, "Head east on A Road");
  assert.ok(Math.abs(start.distanceToAction - leg / 2) < 0.5);
  assert.ok(Math.abs(start.remaining - 2.5 * leg) < 0.5);
  assert.equal(start.remainingMinutes, 2);
  assert.equal(Math.round(start.heading), 90);
  assert.equal(start.stepIndex, 1);

  const afterTurn = guideFor({
    fix: [0.0016, 0],
    destination,
    line,
    steps,
  });
  assert.equal(afterTurn.instruction, "Turn left onto C Road");
  assert.equal(afterTurn.activeInstruction, "Turn right onto B Road");
  assert.ok(Math.abs(afterTurn.distanceToAction - 0.4 * leg) < 0.5);
  assert.equal(afterTurn.remainingMinutes, 1);
  assert.equal(afterTurn.stepIndex, 2);

  const approaching = guideFor({
    fix: [0.0021, 0.0001],
    destination,
    line,
    steps,
  });
  assert.equal(approaching.instruction, "Arrive at Shelter");
  assert.equal(approaching.arrived, false);
  assert.equal(approaching.activeInstruction, "Turn left onto C Road");
});

test("off-route and arrival states are reported, not hidden", () => {
  const lost = guideFor({ fix: [0.0005, 0.001], destination, line, steps });
  assert.equal(lost.offRoute, true);
  assert.ok(lost.offRouteMetres > 70);
  assert.equal(lost.instruction, "Turn right onto B Road");

  const done = guideFor({ fix: D, destination, line, steps });
  assert.equal(done.arrived, true);
  assert.equal(done.instruction, "You have arrived at Shelter.");
  assert.equal(done.remaining, 0);
  assert.equal(done.remainingMinutes, null);
  assert.equal(done.stepIndex, -1);
});

test("a route that stops short of the pin does not claim arrival early", () => {
  // The provider line ends at C, about 111 m from the Shelter pin at D.
  const short = [A, B, C];
  const onEnd = guideFor({ fix: C, destination, line: short, steps: [] });
  assert.equal(onEnd.arrived, false);
  assert.equal(onEnd.offRoute, false);
  assert.ok(Math.abs(onEnd.remaining) < 0.001);

  // Standing by the pin is arrival even though it is off the drawn line.
  const atDoor = guideFor({ fix: D, destination, line: short, steps: [] });
  assert.equal(atDoor.arrived, true);
  assert.equal(atDoor.offRoute, false);
  assert.equal(atDoor.offRouteMetres, 0);
  assert.equal(atDoor.instruction, "You have arrived at Shelter.");
});

test("a route without steps still guides, using the total drive time", () => {
  const bare = guideFor({
    fix: [0.0005, 0],
    destination,
    line,
    steps: [],
    minutes: 8,
  });
  assert.equal(bare.mode, "route");
  assert.equal(bare.instruction, "Follow the green route to Shelter.");
  assert.equal(bare.remainingMinutes, 7);
  assert.equal(bare.steps.length, 0);
});

test("without a road route the straight-line guide is explicit", () => {
  const north = { name: "Shelter", point: [0, 0.001] };
  const direct = guideFor({ fix: [0, 0], destination: north });
  assert.equal(direct.mode, "direct");
  assert.equal(direct.instruction, "Head north toward Shelter.");
  assert.equal(direct.heading, 0);
  assert.ok(Math.abs(direct.remaining - leg) < 0.5);
  assert.equal(direct.remainingMinutes, null);
  assert.equal(direct.steps.length, 0);

  const diagonal = guideFor({ fix: [0, 0], destination });
  assert.equal(diagonal.instruction, "Head north-east toward Shelter.");

  const close = guideFor({ fix: [0.002, 0.0009], destination });
  assert.equal(close.arrived, true);
  assert.equal(close.instruction, "You have arrived at Shelter.");
  assert.equal(guideFor({ fix: null, destination }), null);
});
