// Fit a nearest-centroid cosine classifier from short English and Hinglish examples.
// Keep inference local and restrict predictions to read-only help topics.
const samples = {
  route: [
    "where should i go which way to turn directions map destination gps",
    "i am lost how to get there driving path how far",
    "rasta dikhao mujhe kahan jana hai kidhar jaun rasta batao",
  ],
  history: [
    "what just happened latest update activity log",
    "what changed recently last action who did this",
    "abhi kya hua kya badla naya update",
  ],
  verify: [
    "how can i scan the qr code for check in camera",
    "verify my handoff six digits passcode ticket",
    "camera nahi chal raha code kaise milega",
  ],
  count: [
    "how many blankets left stock total numbers remaining balance",
    "impact distribution inventory report available supplies how much delivered",
    "kitne kambal bache hain kitna saman diya",
  ],
  members: [
    "invite someone onboard add a colleague user permissions permission pending access",
    "new teammate join organisation signup approval",
    "team kaise join karu",
  ],
  plan: [
    "why are we changing the destination another group covered duplicate reroute",
    "why switch my allocation redirect surplus excess new shelter",
    "dusri jagah kyun jaana badal diya",
  ],
  pickup: [
    "reserve my load pickup collection claim standby deadline",
    "can i join waiting list backup hold expires",
    "saman kaise uthau parcel lena",
  ],
  receipt: [
    "accept arrival received quantity receipt acknowledge drop confirm",
    "how to record a partial delivery refusal damaged items",
    "saman mil gaya ginti karna",
  ],
  donate: [
    "i want to give clothes donations donor pledge supplies",
    "drop off a gift contribute offering",
    "daan dena chahta hun",
  ],
  help: [
    "what do i do now next step suggest advice",
    "how can i help where to start",
    "ab kya karna hai madad karo batao",
  ],
};
const tokens = (t) =>
  t
    .toLowerCase()
    .match(/[a-z0-9]+/g)
    ?.filter(
      (w) =>
        w.length > 1 &&
        !/^(this|the|to|my|me|how|is|it|of|in|are|we|can|do|for|hai|kya|what|you|an|and)$/.test(
          w,
        ),
    ) || [];
const docs = Object.entries(samples).map(([label, lines]) => [
  label,
  tokens(lines.join(" ")),
]);
const idf = new Map();
for (const [, ws] of docs)
  for (const word of new Set(ws)) idf.set(word, (idf.get(word) || 0) + 1);
function vector(ws) {
  const v = new Map();
  for (const w of ws)
    if (idf.has(w))
      v.set(w, (v.get(w) || 0) + Math.log(1 + docs.length / idf.get(w)));
  const norm = Math.hypot(...v.values()) || 1;
  return new Map([...v].map(([k, x]) => [k, x / norm]));
}
const model = docs.map(([label, ws]) => [label, vector(ws)]);
export function predict(q) {
  const v = vector(tokens(q));
  const scores = model
    .map(([label, c]) => [
      label,
      [...v].reduce((s, [k, x]) => s + x * (c.get(k) || 0), 0),
    ])
    .sort((a, b) => b[1] - a[1]);
  return scores[0][1] >= 0.16 && scores[0][1] - scores[1][1] > 0.035
    ? scores[0][0]
    : null;
}
