# WarmLink | Full website build prompt for Winter Hacks

You are the product designer and full-stack engineer responsible for shipping WarmLink. Build and run the website, exercise it in two browsers, fix failures and leave a reproducible README. Use the existing warmlink folder if present. Preserve unrelated files. Read WarmLink-PRD.md, WarmLink-UX.md and WarmLink-Technical.md from the parent workspace when available. Use this brief to resolve conflicts. Start by checking what already works. Do not replace working flows with mock screens.

## The product decision

Help a volunteer carrying 100 winter blankets decide what to do when a shelter receives an outside donation during the trip. A group of coordinators, collection leads, volunteers and shelter staff share one consistent shift. The measurable outcome is the number of requested blankets confirmed at destination by cutoff. Track the extra time required. Use synthetic examples until a partner confirms real receipts.

## Research and the reason for each feature

- Share At Door Step matches donations and tracks pickups. Its FAQ describes 48-hour advance booking for medium and heavy pickups in most cities. Use already-counted local stock to meet a same-evening request without promising to accelerate the collection service. https://shareatdoorstep.com/faqs/
- GoodDrop describes a Delhi pilot with urgent quantity requests and NGO confirmation. Make an in-transit demand change explicit. Highlight the original and revised quantities, the deadline, the extra travel and who approves. https://www.gooddrop.in/
- Sevastack lets an NGO claim goods and arrange pickup with the donor. Coordinate the last step by assigning exactly one carrier, protecting pickup stock and recovering an expired hold. https://www.sevastack.in/donate-goods
- These comparisons concern published workflows. Never claim exclusivity or compare invented results against those services. Ask a partner how often requirements actually change.
- The organisers’ First Commit recap describes Suraksha, built for a caregiver and a different beneficiary, and Beacon Night Shift, which previews a proposed action before approval. Apply those ideas to a coordinator proposing a change, a stopped driver approving it and shelter staff confirming receipt. This is a design inference, not a judging formula. https://www.wemakedevs.org/blogs/first-commit-hackathon-recap-and-whats-next

## Visual direction

Create a classic, professional dispatch workspace for a relief crew. Start directly on the useful dashboard with a staffed example shift. Use a dark evergreen navigation bar, warm ivory background, crisp white panels, fine warm-grey borders, restrained terracotta for urgency and teal for completed actions. Use a custom folded-blanket brand symbol, locally bundled Manrope and DM Sans, tabular numbers and consistent outline icons. Put the shift identity and highest-value next action above the fold. Avoid a generic marketing hero, floating chatbot and unlabelled icon buttons.

Keep the active route and demand rows connected. Show an illustrated neighbourhood map with street detail, readable pins and a dashed journey. Explicitly mark illustrative routes as schematic. Give each map action a keyboard-friendly list equivalent. Show a matched before/after split with numbers and a deadline. Keep working counts above decorative content. Do not use a green check for unconfirmed items. On mobile put the active task within thumb reach, move navigation below content and avoid horizontal overflow. Use accessible dialogs, visible focus, 44 px targets, text status labels, 200% text and reduced motion. Check widths 320, 390, 768 and 1440 pixels.

## Pages and acceptance criteria

1. Coordinator overview and dispatch. Filter shelters by need, inspect target, external supply, incoming, confirmed and unmet quantity. Flag stale or closed sites. Preview whole-unit allocations, travel minutes, exclusions and shortfalls before publication. Make adding a stop a conscious action. Permit closing only when stock reconciles.
2. Collection point. Record batch, location, usable and excluded counts. Publish reserves only once. A lead checks owner, pickup code, window and physical count. Block discrepancies. Accept usable returns separately from damaged units. Preserve an audit history.
3. Shelter staff. Record a replacement snapshot for the assigned site, total needed, external supply, acceptance and deadline. Show incoming separately. Only that shelter can confirm a matching arrival. Handle partial or refused delivery. Keep any remaining units aboard.
4. Volunteers. See available pickups and capacity requirements, claim from two sessions, release before departure or expire after ten minutes. Show code and active route. Only the assigned carrier can accept or decline a proposal and mark arrival. A timeout after physical pickup must never release the load.
5. Impact. Show actual shift receipts, minimum coverage, disputed balances, extra time and unmet requests. Provide CSV. Keep a separately labelled replay with fixed and adaptive policies using identical supply, travel times, driver, cutoff and outside events. Report ties and losses. Include a shortage example. Show an event history. Do not count donations as lives saved.
6. Local guided demo. Allow switching synthetic roles and starting independent example shifts. Share a shift URL between tabs. Clearly label demo mode. Deployed accounts must use server-side membership checks, never trust a role selector. Handle empty, disconnected, pending, duplicate and stale-version states. Preserve drafts and check uncertain writes before retry.

## Algorithm and proof

Net demand D = max(0, target − outside supply). Gap = max(0, D − confirmed − active incoming). Never count pending proposals twice. Protect feasible commitments then distribute spare units to the lowest planned coverage sites. Break ties by deadline, extra route minutes and stable ID. Skip zero demand and infeasible sites. Minimise feasible travel over at most three stops. With 80/60/40/20 demand and 100 units under equal access, verify a 40/30/20/10 split. A warehouse ledger must account for all units across free, reserved, carried, received and quarantined states.

Use the following fixture for the evidence sequence. Leave 18:05 with A 60 and B 40. A reports 40 outside at 18:12. C requests 40 at 18:13. While parked at A at 18:15 the volunteer accepts A 20, B 40, C 40. Allow five minutes at each stop. Driving legs depot–A 10, A–B 10, B–depot 12, B–C 8 and C–depot 14. Fixed takes 42 minutes, adaptive 57. C signs at 18:48 before the 19:00 receipt deadline. The van returns at 19:02. These are expected fixture results. Include refusal, no change, stale demand, partial receipt and infeasible detour cases.

## AWS responsibilities

- Build the client with React and Vite, host static dist on AWS Amplify Hosting. Use a Node.js 24 backend to share the tested planning module between Lambda and the local service. This supersedes the earlier Python preference for this build.
- Amazon Cognito managed login, OAuth code flow with PKCE, invited accounts and site membership. API Gateway HTTP API validates access tokens and scopes before invoking AWS Lambda. Lambda enforces role, site, run owner, server time and version checks. Allow only the intended web origin.
- Use the open-source AWS SDK for JavaScript v3 and DynamoDB Local for reproducible offline testing. Use Amazon DynamoDB on demand in AWS. Use conditional TransactWriteItems for a versioned shift, an immutable event and a saved idempotency result. Keep one bounded shift item for the demo. Do not store beneficiaries’ personal data. Return a clear conflict, then refresh. Poll every five seconds. Keep storage updates server-side.
- AWS SAM packages deployment resources. CloudWatch records request IDs, redacted errors, durations and conflicts. Set cost alerts. Optional EventBridge Scheduler handles expired uncollected claims. Never rely on database TTL for precise timeouts. Defer SNS, QR and Transcribe or Bedrock voice drafts until the core flow passes. Require human confirmation on any voice-derived quantity.
- Never put credentials in browser code. Separate actual AWS usage, local emulation and proposed cloud services in the README and video. No unapproved public deployment, paid resources or external messages.

## Finish line

Test 20 independent simultaneous claims, idempotent receipts, wrong-site access, stale proposals, expiry, denial, no inventory and stock conservation. Record browser and keyboard tests. Use one signed-off workflow before expanding scope. Provide setup commands, exact verification results, dependency licences, AI-tool disclosure and a short demo script.

For a 175-second recording use 0–18 seconds for the changed request, 18–45 for stock and planning, 45–67 for competing claims, 67–108 for approval, 108–137 for receipts and comparison, 137–165 for actual AWS evidence and the last ten seconds for measured outcomes and limits. Submit a public repo, a short write-up and a public or unlisted YouTube demo under three minutes. Confirm current requirements at https://www.wemakedevs.org/aws/winter and https://www.wemakedevs.org/aws/winter/rules . Prize ranking and individual interview selection are separate.
