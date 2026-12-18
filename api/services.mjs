import {
  GeoRoutesClient,
  CalculateRoutesCommand,
} from "@aws-sdk/client-geo-routes";
import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";
import { coordinates } from "./network.mjs";
import { check } from "./shift.mjs";

export async function traffic(
  origin,
  destination,
  client = new GeoRoutesClient({ maxAttempts: 1 }),
) {
  const command = new CalculateRoutesCommand({
    Origin: coordinates(origin),
    Destination: coordinates(destination),
    DepartNow: true,
    LegGeometryFormat: "Simple",
    LegAdditionalFeatures: ["Summary", "TravelStepInstructions"],
    TravelStepType: "Default",
    InstructionsMeasurementSystem: "Metric",
    TravelMode: "Car",
    OptimizeRoutingFor: "FastestRoute",
    Traffic: { Usage: "UseTrafficData" },
  });
  const answer = await client.send(command, {
    abortSignal: AbortSignal.timeout(6500),
  });
  const summary = answer.Routes?.[0]?.Summary;
  check(
    Number.isFinite(summary?.Duration) && Number.isFinite(summary?.Distance),
    "No driving route found.",
    422,
  );
  const legs = answer.Routes[0].Legs || [];
  const points = legs.flatMap((l) => l.Geometry?.LineString || []);
  const stride = Math.max(1, Math.ceil(points.length / 800));
  const line = points.filter(
    (p, i) => i % stride === 0 || i === points.length - 1,
  );
  // Turn guidance for the map. GeometryOffset points at the leg geometry
  // vertex where each step starts; distances are metres, durations seconds.
  const steps = legs.flatMap((leg) => {
    const geometry = leg.Geometry?.LineString || [];
    return (leg.VehicleLegDetails?.TravelSteps || []).flatMap((step) => {
      if (!step.Instruction) return [];
      const offset = Math.max(
        0,
        Math.min(geometry.length - 1, step.GeometryOffset ?? 0),
      );
      return [
        {
          instruction: step.Instruction,
          type: step.Type || "Continue",
          steering: step.TurnStepDetails?.SteeringDirection || null,
          distance: Number.isFinite(step.Distance) ? step.Distance : 0,
          duration: Number.isFinite(step.Duration) ? step.Duration : 0,
          at: geometry[offset] || null,
        },
      ];
    });
  });
  return {
    minutes: Math.ceil(summary.Duration / 60),
    metres: summary.Distance,
    line,
    steps,
  };
}

// Only the configured, per-volunteer topic can receive alerts. No arbitrary
// phone number or message from a request ever reaches SNS.
export async function notify(
  sub,
  client = new SNSClient({ maxAttempts: 1 }),
  prefix = process.env.WL_SMS_PREFIX,
) {
  if (!prefix || !/^[a-f0-9-]{36}$/.test(sub)) return "SMS off";
  try {
    await client.send(
      new PublishCommand({
        TopicArn: prefix + sub,
        Message:
          "WarmLink: Your delivery route has a proposed change. Stop safely before opening WarmLink to review it.",
      }),
      { abortSignal: AbortSignal.timeout(4500) },
    );
    return "Alert submitted to SNS. Delivery is unconfirmed.";
  } catch {
    return "SMS submission unconfirmed. Check with the carrier.";
  }
}
