# WarmLink | Handoff for developers and AI assistants

**Reviewed 19 December 2026.** Live web revision 60deb38. Android 1.1.0. Windows uses a browser installation. Check the active stack and current branch before planning another update.

[Judge walkthrough](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/demo#judges) · [Install WarmLink](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/#install) · [Android update](https://github.com/sanjutalari/WarmLink/releases/latest) · [Plain-English guide](QUICK-GUIDE.md) · [Current video script](film/STORY.md) · [Release procedure](RELEASE.md)

[Team sign-in](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/) · [Four-person relay](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/demo#relay) · [GitHub](https://github.com/sanjutalari/WarmLink) · [Current video kit](film/STORY.md)

[Workspaces](#pick-the-correct-workspace) · [Roles](#roles-and-access) · [Allocation](#core-operations-and-rules-to-preserve) · [Code and data](#architecture-and-where-to-make-changes) · [Troubleshooting](#guide-navigation-and-messages) · [Trade-offs and priorities](#advantages-limitations-and-next-work) · [Local setup](#run-locally) · [Tests and history](#verification-and-release-history) · [Deployment](#release-procedure)

## Start here

WarmLink coordinates winter supplies from a depot to shelters. A driver can be halfway to a shelter when another group delivers the same supplies. WarmLink checks what is still needed, suggests a different destination and leaves the decision with the driver. A shelter worker records the quantity actually received. The central question is **how much inspected stock met a remaining need?**

**Current state**

- The personal AWS deployment is active in Sydney, `ap-southeast-2`, stack `warmlink-personal`. The separate Mumbai installation has its own data and users. Keep it untouched.
- The owner email is verified in Cognito. DynamoDB has the matching owner identity, an approved coordinator role with owner privileges and a recorded sign-in. The owner email subscription is active. A test approval email reached the intended inbox. These checks used service records without entering the owner's session.
- Scheduled route checks have recorded a run. Interactive chat runs on demand on the user's device. Bedrock, live Amazon Location traffic and SMS are off. Embedded Google route previews and external navigation are available. No Google trial is required by the current code.
- This is a hackathon pilot. The demonstration uses invented people and places. The project has no measured field outcomes or guarantee of free hosting, notification delivery or hackathon placement.

**Recommended first steps for the next contributor**

1. Read this file, then choose [administration](ADMIN.md), [dispatch](NETWORK.md), [rehearsal](RELAY.md) or [Sydney deployment](PERSONAL.md). The [build prompt](BUILD-PROMPT.md) records design intent. Check implementation and tests before treating an idea as shipped.
2. Identify the affected surface below. Trace one action from the component through the server handler and storage to the returned role-filtered view. Keep new changes scoped to the user's request.
3. Reproduce with synthetic data. Add a regression test for the failure and a permission or concurrency case when relevant. Run the matching checks below. Record what passed, what was simulated and what still needs a real device.
4. Update this file when behavior or release status changes. Keep private account values out of prompts, screenshots and commits. A public repository gives readers source access only. Use the owner's authorized environment for cloud work.

**Starter message for a new AI session**

> Read the repository's lowercase `agent.md` and check the current revision. My next task is [describe the task]. Identify which workspace it affects and inspect the matching code and tests. Preserve owner-only approvals, stock accounting, volunteer consent and the separation of demo and live data. Make the change, test it with synthetic data and update the handoff. Report changed files, evidence and unverified behavior. Ask before publishing or touching real data unless I have already authorized it.

## Pick the correct workspace

| Entry point | Purpose | Boundary |
| --- | --- | --- |
| `/` and `/#admin` | Sign-in, original shift and owner administration | Cognito identity and server-checked membership. Sub-admins enter a read-only dashboard. |
| `/#network` | Operational teams, stock and trips | Teams share coordinators. Field roles need assignment. The original shift and network have separate inventories. Record each physical load in one place. |
| `/#give` | Public needs and drop-off locations | Visitors see published desks and unmet quantities. Approved donors can pledge after sign-in. |
| `/demo`, `/demo#network` | Classic three-shelter shift and network practice | Selectable sample roles. The classic map uses fixed example travel times. |
| /demo#judges | Guided walkthrough, access to all three practice workspaces | Public, synthetic data only. |
| /demo#relay | Four people sharing a rehearsed shift | Create one room, then use **Invite players**. Anyone with the room link can switch roles. The room expires after 72 hours. |
| `/demo#admin` | Teacher preview of membership and audit | Independent synthetic example. It does not display the relay room's live audit. |

### One-minute explanation of the relay

Park needs 100 blankets and Station needs 40. The depot has 100. The coordinator assigns both loads to Park. Maya collects 40 and Dev collects 60. A fourth person represents both receiving desks. Once both drivers are moving, Park records 40 supplied by another group. Dev alone can cover Park's remaining 60.

Maya stops safely, asks the Guide why, accepts Station and checks the updated map. Each volunteer scans the appropriate desk QR or enters its digits. Staff count and confirm each delivery. The coordinator selects **Verify AWS activity**. The readback shows the room version, team receipts and the most recent operational review timestamp. The scheduled review is separate from the rehearsal.

| After the partner delivery | Both original routes, calculated | Accepted change, recorded in the exercise |
| --- | ---: | ---: |
| Useful team blankets at Park | 60 | 60 |
| Useful team blankets at Station | 0 | 40 |
| Useful share of the team's 100 | 60% | 100% |
| Outstanding blankets across both sites | 40 | 0 |

The improvement is **40 more team blankets meeting a need**, or 40 percentage points. The partner supplied 40 separately. The combined 140 is a count of blankets in the scenario. Never convert it to people served or actual savings without evidence.

## Roles and access

The Sydney stack runs with `WL_GOVERNED=on`. The owner is a special coordinator identity. The eight assignable choices are coordinator, collection lead, volunteer, three shelter roles, public donor and sub-admin.

| Person | Allowed work | Important boundary |
| --- | --- | --- |
| Owner | Approve, decline, change access, preapprove addresses, appoint reviewers, inspect audit and coordinate | Bound to the configured verified address and Cognito user ID. Cannot approve themselves through the role picker. |
| Coordinator (`co`) | Set up teams, depots and sites, assign approved staff, publish loads and propose changes | Has visibility across teams on this installation. Cannot grant membership in governed mode. |
| Collection lead (`lead`) | Inspect intake, redeem a donor pledge, check pickup code and count, reconcile returns | A promise of stock never increases inspected stock. |
| Volunteer (`v:<sub>`) | Claim, wait on standby, collect, navigate, accept or decline a proposed route, check in or bring stock back | One physical load at a time across hosted workspaces. A check-in alone cannot create a receipt. |
| Shelter staff (`s0`, `s1`, `s2`) | Set current needs, issue desk codes and confirm physical counts | The network assignment determines the actual site. Staff can confirm only for their assigned shelter. |
| Donor (`donor`) | See published gaps, pledge and withdraw | One open pledge per team, expiring after 24 hours. There is no automatic home pickup. |
| Sub-admin (`audit`) | Review members, trips, receipts and Guide history, ask questions | Cannot approve members or change dispatch. The directory includes private email addresses. |

**Account lifecycle.** Create account → verify Cognito email → sign in → request a role → owner reviews → approved or denied. A valid seven-day preapproval assigns the invited role on verified sign-in. Invitations are shared manually. The owner activates directly on first verified sign-in. An ordinary logout, session expiry or new role selection cannot reset an existing approval.

At the next successful sign-in an approved non-owner returns to review when at least 90 days have elapsed since the latest recorded login, approval or creation. This uses elapsed time, not a daily job. Preserve assignment and custody history. The owner is exempt. Denied members remain denied. See [activity checks](api/activity.mjs) and [approval tests](test/approval.mjs).

## Core operations and rules to preserve

1. **Intake and demand.** Match trimmed, lowercased item names. Store coordinates as `[longitude, latitude]`. A shelter reports the total still needed, including stock already promised. The server stores `target = reportedOutstanding + received`. A pledge reduces the public gap, but only inspected intake adds stock.
2. **Allocation.** For each unexpired matching request compute `max(0, target - received - committed stops)`. Exclude the trip being replanned. Allow for capacity reserved by Guide proposals. Fill a selected preferred request first, then give each next unit to the least-covered eligible request, breaking ties by earliest deadline. Order resulting stops by deadline. This policy balances coverage. It does not optimize road distance or guarantee arrival times.
3. **Pickup.** An offer moves quantities out of free stock. Claims have a ten-minute window and standby volunteers can take over expired slots. Expiry is checked on reads and writes. A collection lead verifies the code and physical amount. Claiming and collecting are separate operations in the network. The relay combines them for the four-person cast.
4. **Changing a route.** After network writes and during scheduled checks, `reviewRoutes` looks for a moving, single-stop, full load whose original need is covered by other commitments or has expired. The replacement must be a different site with enough active demand for the same item. Prefer the largest movable load, then earliest deadline, then smaller gap. Allow one pending proposal per team in automatic review. The carrier decides. Revalidate capacity and deadline on acceptance. A coordinator can also propose a plan manually.
5. **Handoff.** In the operational network, an active desk code must match and is consumed on arrival. A desk without an active code permits ordinary arrival. The relay requires code verification and full counts. Operational staff can accept partial quantities within the current need and deadline. Remaining goods stay with the driver for subsequent stops or return. A lead reconciles the entire return into usable and damaged units.
6. **Conservation.** Per depot and item, `intake = free + quantities on open and active trips + delivered + damaged`. Free stock must stay nonnegative. Preserve conditional writes, custody checks and audit records. On a stale operation, refresh and review the latest values. Avoid replaying a physical handoff blindly.

The network logic is in [network.mjs](api/network.mjs). The classic shift uses a different planner in [policy.mjs](api/policy.mjs) with three predefined sites, freshness checks and a small route permutation search. Changes to one planner do not automatically update the other.

## Architecture and where to make changes

React and Vite build the browser app. A Node.js 24 Lambda Function URL serves the assets and same-origin JSON requests. The backend uses AWS SDK for JavaScript v3 and a single DynamoDB table. The local server is a separate demo harness. The deployed entry point is [api/lambda.mjs](api/lambda.mjs). The public endpoint serves anonymous demos and authenticates protected operations in application code.

| Change | UI and HTTP route | Server and tests to read first |
| --- | --- | --- |
| Theme, motion and responsive navigation | `src/ui.jsx`, `src/theme.css`, `public/theme.js`, `index.html` | `test/theme-browser.cjs`, `test/guide-browser.cjs`, CSP in `api/lambda.mjs` |
| Login, OTP, logout and inactive access | `src/Login.jsx`, `email.mjs`, `/auth` | `api/auth.mjs`, `api/team.mjs`, `api/activity.mjs`, `test/approval.mjs` |
| Admin, approvals, invites and audit | `src/Admin.jsx`, `src/Login.jsx`, `/control`, `/team` | `api/control.mjs`, `api/team.mjs`, `api/ledger.mjs`, `test/admin.mjs` |
| Classic shift | `src/main.jsx`, `src/AppParts.jsx`, `/api` for demos, `/team` for members | `api/shift.mjs`, `api/policy.mjs`, `api/store.mjs`, `test/core.test.mjs` |
| Dispatch, public catalogue and custody | `src/Network.jsx`, `/network` | `api/dispatch.mjs`, `api/network.mjs`, `api/store.mjs`, `test/network.test.mjs`, `test/network-access.mjs` |
| Shared rehearsal and proof | `src/Relay.jsx`, `/relay` | `api/relay.mjs`, `test/relay.test.mjs`, `test/relay-browser.cjs` |
| Field tools, QR, voice input, maps | `src/FieldTools.jsx`, `src/RouteMap.jsx`, `src/DispatchMap.jsx`, `src/nav.mjs` | `src/field.mjs`, `api/services.mjs`, `test/nav.test.mjs`, `test/volunteer-map.test.mjs` |
| Guide and automatic route checks | `src/Guide.jsx`, `src/guide.mjs`, `src/intent.mjs`, `src/brain.worker.js` | `api/advisor.mjs`, `api/network.mjs`, `api/dispatch.mjs`, `test/monitor.mjs`, `test/ai.cjs` |
| Alerts and background delivery | `src/Push.jsx`, `public/sw.js`, `/control` | `api/alerts.mjs`, `api/dispatch.mjs`, `test/worker.test.mjs`, `test/closed-push.cjs` |

**Request pattern.** Send an object with a string `type` using same-origin POST with `application/json`. Hosted POST bodies must be under 8,192 characters. The server checks the `__Host-wl` cookie, Cognito identity and stored permissions where required. Never trust a client-side role switch for a member operation. Example network reads use `{"type":"boards"}`. Team mutations generally carry `team` and the board version `v`. A 409 usually requires a fresh read. The relay separately handles a few concurrent transitions. See the handlers for exact fields.

**DynamoDB map.** Keys are strings. The app uses milliseconds for operational times and seconds for the `expiresAt` TTL field. Treat each key below as a pattern, with angle brackets indicating a variable.

| Partition key `pk` | Sort key `sk` | Contents |
| --- | --- | --- |
| `MEMBERS`, `INVITE` | Cognito subject, normalized email respectively | Membership decisions and time-limited preapprovals |
| `CONFIG` | `OWNER`, `VAPID`, `LAST_CHECK` | Owner binding, private push keys, scheduled review summary |
| `NETWORK`, `DEMO#<id>` | Team ID | Versioned `s` document for real or synthetic network data |
| `TEAM` and `<shift-id>` | `CURRENT` and `STATE` | Current classic shift pointer and shift state |
| `CUSTODY` | Volunteer subject | Assignment lock or `free` |
| `RELAY#<room-id>` | `ROOM` | Versioned rehearsal and expiry |
| `AUDIT` | `<milliseconds>#<uuid>` | Operational and Guide events, read in pages of 60 |
| `PUSH#<subject>` | Hash of endpoint | Device subscription, sensitive keys and expiry |

## Guide, navigation and messages

- **Operational monitoring.** Network changes invoke route checks immediately. EventBridge also calls the Lambda monitor every five minutes for real network teams. It writes `CONFIG/LAST_CHECK`. The server can propose changes when the browser is closed. The server never runs a continuous generative chat session.
- **Questions.** Rules and a small intent classifier provide contextual actions. Optional Qwen2.5 0.5B Instruct loads through Transformers.js, ONNX and WebAssembly in a browser worker. Model files come from Hugging Face and runtime assets from jsDelivr. Keep the pinned revision and review the Lambda content security policy when changing dependencies. The Guide uses visible records and recent exchanges. It records topic categories and operations without saving raw conversation text to the team audit. Never give generated text direct write authority.
- **Directions.** The volunteer opts into GPS. Leaflet displays the street map. Embedded Google directions can refresh with movement while the screen is open. Opening Google shares the route endpoints with that provider. Use **Drive** or **Walk** for Google navigation with voice. A bearing alone gives no road guidance. Stop before operating the phone.

| Symptom | Check first | What confirms recovery |
| --- | --- | --- |
| Missing OTP | Cognito registration, address spelling and verification status. Use **Verify email or resend code** for an existing unconfirmed address. A typo needs registration under the correct address. | The person privately completes verification, signs in and sees the expected role or pending page. |
| Missing approval email | Confirm a pending membership exists. Check the owner SNS subscription separately. After removal, request a fresh subscription for the authorized owner and have them confirm it. If the owner has several inboxes, check the exact recipient and Updates or Spam. | Verify active SNS status and delivery of an authorized test message in the intended inbox. An SNS publish response alone proves submission only. |
| No closed-tab alert | Check permission, service worker, network and device policies. Remain signed in. Choose **Enable and test** or **Renew and test**. Device registrations last 90 days and are capped at five active subscriptions per member. | A real push arrives after closing WarmLink tabs and opens the correct page. An in-app banner alone does not verify background delivery. |
| Guide gives no proposal | Check the current site gap, deadline, item, full load, previous decline, pending proposal and `LAST_CHECK`. | Reproduce the eligible case in the relay and confirm the proposal, carrier decision and two separate counts. |
| AI model fails to load | Check available memory, connectivity, browser cache and permitted model hosts. Continue with quick questions. | The optional model answers a known scenario correctly. Check the answer against the visible quantity. |

## Advantages, limitations and next work

These are product trade-offs. The comparison uses WarmLink's own workflow and synthetic baseline, without claims about competitors.

| Advantage | Limitation today | Suggested follow-up and acceptance check |
| --- | --- | --- |
| The Guide explains an overlap and a human decides. | Automatic changes cover a narrow full-load case. Data relies on staff reporting partner deliveries. | Test partial and multi-stop scenarios with field staff. Show uncovered demand explicitly and preserve every unit before extending automation. |
| One transaction protects quantities and ownership. | Each team lives in one document. Normal updates enforce a serialized size below 250,000 bytes. The recent activity list holds 40 entries. Full-team reads and frequent polling constrain scale. | Load-test concurrent claims, reports and large teams. Measure failures and latency, then plan archival or smaller records with a tested migration. |
| Alerts can reach a closed tab without a paid model service. | Browser support varies. Messages are best effort. A device may be offline or alerts may be disabled. | Run an opt-in phone test from a real team event through reopening. Record platform, latency and failures. Consider a retry queue with duplicate protection. |
| A private owner controls approvals and reviewers can audit decisions. | All coordinators share this installation. Audit data includes private identities. | Review access and retention before onboarding independent organizations. Prove cross-organization isolation before sharing a database. |
| Local chat avoids cloud inference charges and manual input is available. | The model can be wrong or slow. Downloads may repeat. QR focus, speech and GPS depend on devices. | Test a low-memory phone and poor network. Keep standard forms, manual codes and deterministic answers available. |
| The public relay is reproducible without credentials. | Link holders can change roles. The phone film is a silent plate. Simulation does not establish real-life impact. | Finish the presenter recording using the [shot list](film/STORY.md). For a pilot, track inspected, offered, received, damaged and returned items separately with consent. |

**Suggested order for the next session** — first verify mobile push and physical handoffs with consenting testers, then review scale and privacy ahead of a broader rollout. Treat these as proposed improvements. The owner's next request sets the scope.

## Run locally

Use Node.js 24, npm and Java for DynamoDB Local. Start from the repository root. In a clean shell leave `WL_TABLE`, `WL_OWNER_TOPIC`, `WL_SMS_PREFIX` and other hosted settings unset. Setting `WL_TABLE` selects the AWS client even when `WL_TEST=1`. Never put production credentials in test files.

- On Windows, review and run `./setup.ps1`. It downloads and checks DynamoDB Local, installs locked packages, builds and starts the server.
- Otherwise extract DynamoDB Local with its library folder into `.local/db/`. Ensure Java is on PATH or set `WARMLINK_JAVA`. Then run the following.

```sh
npm ci
npm test
npm run build
npm start
```

Open [the local relay](http://127.0.0.1:4188/demo#relay). The app serves the last build, so rebuild after changing the UI. The default app port is 4188 (`WL_LOCAL_PORT`). DynamoDB Local uses 18273. Set `WL_REUSE_DB=1` only when that local instance is already running. Local demo data uses `WarmLinkLocal` and integration fixtures use `WarmLinkTests`. The local server redirects the root to the demo. Hosted authentication and owner email are separate checks.

In a second clean terminal, with the server running, run the relevant checks sequentially.

```sh
node test/approval.mjs
node test/admin.mjs
node test/access.mjs
node test/network-access.mjs
node test/monitor.mjs
npm run verify
node infra/package.mjs
node test/assets.mjs
```

Packaging writes `.local/function.zip`. Keep a separate private copy of any package needed for rollback. Browser tests use Playwright with Microsoft Edge. Explicitly set `WL_URL` to the desired base URL ending in `/`, since the scripts have different default ports. Use only synthetic rooms. The sign-in UI check requires a hosted target and intercepts test registration actions.

## Verification and release history

### 19 December 2026 · apps and deployment recovery

- The active CloudFormation release is stable/app-c9068df9335a3bfe.zip. The previous release is stable/app-3506cce3dbbfbf1f.zip. The previous winter build now has a durable rollback key. Stack resource identifiers for the site, endpoint, users, app client, notification topic and database stayed unchanged. The owner is still approved, the subscription active and the schedule enabled. See RELEASE.md for exact checks, remaining risks and signing instructions.
- Added /demo#judges, Settings & about, persistent theme and snow controls, device alerts, a web app manifest, an offline reconnect page and Android association. The worker caches the offline page and logo only. Read src/Companion.jsx, public/sw.js, src/Push.jsx and test/app-browser.cjs.
- Android 1.1.0 replaces the browser launcher with MainActivity hosting a WebView, native permissions, app menu and Android alerts. The app uses the live site and needs a connection. Its cookies are separate from Chrome. Keep the existing signing key and application ID.
- The approved /control androidOn operation returns an alert-only device token. Android WorkManager calls /android using that token. See api/android.mjs, Alerts.java, test/android-inbox.mjs and android/notification_test.py. Standard alerts expire in 24 hours. A targeted owner test can wait seven days. Acknowledgement means Android reported posting it, never proof of reading.
- The first poll is scheduled after 30 seconds. Subsequent polls use 15-minute intervals with Android scheduling delays. Force stop prevents checks until reopened. There is no Firebase dependency. The separate web app still uses Web Push.
- The 1.0.0 release was withdrawn following an antivirus alert for WarmLink.exe. Classification is unknown. Leave it blocked. Windows now uses Edge installation via /#install. No executable is built or published. Do not reissue the old installer.
- Live checks passed for the exact UI bundle, responsive settings, install metadata, offline recovery, simulated GPS changes, QR decoding, real closed-tab browser push and four-player delivery of 100 blankets. The web workflow passed 37 tests and asset checks. Edge installability passed at 1360 and 360 pixels. Mobile WebKit reached the login page, installation help, walkthrough and relay. Physical devices and actual road use still need field testing.
- Current production material is in film/STORY.md. The downloadable editor kit includes the 157-second phone layer, four raw recordings, sample screenshots, narration and caption timing. It is separate from the historic presenter plate.

**Earlier work.** The project began with a comparison of winter relief workflows, a product brief, role-specific screen plans and a four-day implementation plan. The team then built the original shift, added a multi-team dispatch network and launched a separate personal Sydney deployment. Maps, device alerts, audit, on-device chat and a shared relay followed. The presentation slides and long-form planning documents were prepared separately. See [README credits](README.md#credits) and the [rehearsal guide](RELAY.md) for the public materials.

### 19 December 2026 · winter design

**Historical incident, resolved.** A temporary direct Lambda deployment put the winter theme ahead of the stack. The code release role and verified change sets described above restored agreement. Use the release guide for future changes.

- Adopted the new light and dark themes, Lora headings, DM Sans text, translucent navigation, progress indicators and Motion animations. The theme preference is stored locally under `wltheme`. Keep the startup script in `public/theme.js` because Lambda blocks inline scripts. Preserve the reduced-motion setting, keyboard navigation and the manual alternatives for field tools.
- Fixed mobile header overflow in the shift and network, kept the role picker and refresh controls accessible, allowed narrow progress labels to wrap and preserved fixed toast positioning. Checked four workspaces at seven widths from 320 to 1280 pixels. The 37 unit tests and packaged asset checks passed. The packaged backend is byte-for-byte identical to the prior release.
- Run `node test/theme-browser.cjs` after building. With `WL_URL` unset, the test uses the local Lambda handler and an isolated sign-in page. With the hosted base URL it checks that the served application matches the local build. It verifies both themes across reloads and checks for browser policy violations.
- The original silent presenter plate and VIDEO.md remain available as history. The new STORY.md, Asha.txt and Captions.srt use the working winter interface.
- Live regression checks passed for the exact browser bundle, saved themes, sign-up recovery with email actions intercepted, read-only admin demo, Guide, role switching, Google route refresh with simulated GPS, four relay participants, QR pixels, two receipts and a 100 of 100 team count on the AWS readback.

### 18 December 2026 · follow-up checks

- Recovered a removed owner SNS subscription. The owner confirmed the new subscription. AWS showed it active and a clearly labeled test approval email reached the intended Gmail inbox. No membership was changed by the test.
- A later read-only check confirmed the Cognito email, the matching owner binding, approved owner role, a recorded sign-in, the active Lambda release and a stored scheduled review. This supersedes the initial unregistered state. Avoid recreating the owner or sending extra signup codes.
- Reran all 37 automated tests successfully. Reviewed the role, allocation, delivery and alert code. Corrected older documentation on owner-only approvals and donor access.

### 18 December 2026 · application release

- Investigated the missing OTP. The intended owner address was configured correctly, but the registration used a misspelled mail domain. The login screen and server now flag common Gmail mistakes. Duplicate signups and unconfirmed accounts have a route to verify or resend. An incorrectly spelled registration requires creating the correct account. A code sent to a different mailbox cannot verify the intended one.
- The first verified owner sign-in activates the owner and submits an activation notice through SNS. Other verified members request review on sign-in unless invited. The pending screen checks for decisions. The owner can refresh the roster. Only the owner grants roles.
- Routine sign-outs, new sessions and new role selections on the login form keep existing permissions. An approved non-owner goes back to review at the next successful login after at least 90 days since the latest sign-in, approval or creation. The owner is exempt. Reaching the threshold preserves assignment and custody history. Rejected accounts stay denied.
- Added a live **Verify AWS activity** read in the relay. It compares the room version and receipts with saved DynamoDB data and shows a separate scheduled review timestamp. No roster data is included.
- Published the Sydney CloudFormation update. Release package key ends in `admin-bb1cb35c933cf019.zip`. Deployed Lambda SHA-256 in Base64 was `uxyzXJM88BmF/few3pzVouFXFrON+s8bvx2yiIjXyr0=`. The previous installation remained untouched.
- Prepared a public source distribution with a 22-shot, 156-second silent presentation plate, real phone captures, narration, captions and presenter instructions. The audio and presenter are separate production steps.

### Evidence from the application release

| Scope | Result and boundary |
| --- | --- |
| Unit and UI checks | 37 passed. Packaged asset checks passed. |
| Membership | With simulated Cognito and DynamoDB Local, verified owner and eight assignable choices including coordinator, collection lead, volunteer, three shelter desks, donor and sub-admin. Covered unverified denial, re-entry, day 89, day 90, renewed approval, revocation and owner exemption. |
| Permissions and monitoring | Local checks covered invitations, audit permissions, access isolation, network operations and scheduled proposals. No production permissions were granted to test identities. |
| Published site | Tested registration typo handling and recovery UI, protected endpoints, sample admin, mobile Guide and four browser relay participants. Recovery requests used intercepted responses for the test address. |
| Route and handoff | Browser tests exercised simulated GPS movement, map changes, QR decoding using a simulated camera and rendered code, manual entry, receipt totals and the live AWS read. No road trial is claimed. |
| Conversational AI | The deployed interface generated the correct 40-blanket answer for Maya with local Qwen. A browser cache write failed during one run. Reloading the model may require another download. |
| Closed tabs | Real Web Push reached the deployed service worker in an isolated Edge profile with all WarmLink tabs closed. The test used a disposable subscription and sender. It verified the route notification and network link. The browser process remained running. |
| Owner mail | Initial check found a misspelled domain and an unregistered owner. Registration and SNS delivery were confirmed in the follow-up above. |

The browser suite includes `test/verification.cjs`, `test/admin-browser.cjs`, `test/guide-browser.cjs` and `test/relay-browser.cjs`. The optional `test/ai.cjs` downloads model files. In `test/closed-push.cjs`, distinguish the real browser push service result from the simulated fallback.

## Release procedure

Read [RELEASE.md](RELEASE.md) first. The stable S3 prefix and dedicated CloudFormation service role are required by the guarded release helper. Keep the existing protection policy in place.

Check the target account, region and existing stack before changing AWS. If rollback is needed, deploy the last compatible private package under a new key and repeat verification. Keep production data intact.

Exclude local profiles, member lists, tokens, notification endpoints, real team screenshots, private release packages and signed links from Git. Check staged files, dependency notices and the privacy of demo footage before publication.

### Deployment checklist

1. For a documentation-only update, check Markdown links, the diff and the remote revision. No Lambda deployment is needed.
2. For an authorized app release, use [infra/personal.yml](infra/personal.yml) for Sydney. The legacy [publish script](infra/publish.ps1) targets a different installation. Keep the private values of `InitialCoordinator`, `ReleaseBucket` and existing feature flags. Use a new `ReleaseKey` for the private package and retain the old artifact separately because release storage can expire.
3. Use [the Sydney maintenance steps](PERSONAL.md#maintenance). Review IAM, costs and CloudFormation changes. Check that Cognito and DynamoDB are preserved. Compare the deployed Lambda hash to the uploaded ZIP, then verify sign-in boundaries, the four-person exercise, receipts and scheduler health. Document any gaps without overstating test coverage.

### Template for the next entry

- Date, revision and environment
- User problem and behavior changed
- Affected files, permissions, data changes and rollback
- Checks run, results, evidence and simulated parts
- Outstanding work and the next verifiable step
