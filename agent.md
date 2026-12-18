# WarmLink · engineering and release log

[Run the relay](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/demo#relay) · [Team workspace](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/) · [GitHub](https://github.com/sanjutalari/WarmLink) · [Film kit](film/VIDEO.md)

This log covers the project through the Sydney release of 18 December 2026. Earlier milestones are grouped by feature. Credentials, personal addresses, real team activity and authentication codes are excluded. Append a dated entry after each release with the behavior changed, tests run, target and unresolved checks.

## Work completed

1. **Problem and design.** Studied how a winter relief team could redirect surplus reservations after another group delivers supplies. Planned the role flows, allocation rules, cloud architecture and four-day build. Prepared comparison slides and a project brief separately. The comparison in this repository is reproducible with synthetic data. It measures blankets meeting a need after the update.
2. **Operations.** Built the React interface and JavaScript service for sign-in, collection inspection, shelter requests, reservations, pickups, deliveries and receipts. Conditional writes protect stock and custody against stale or conflicting operations. The team can see outstanding quantities and reconcile rejected balances. See [network procedures](NETWORK.md).
3. **Hosting.** Separated the personal Sydney deployment from the earlier installation. The personal stack has its own Cognito directory, DynamoDB data and Lambda URL. Kept real team operations apart from anonymous practice. No members or passwords were copied.
4. **Navigation and check-in.** Added map views, user-initiated GPS, embedded Google route refresh, a handoff to Google Maps for voice navigation, and single-use arrival codes with camera and manual entry. Receipt requires a separate physical count. Stop before interacting with route changes.
5. **Guide.** Added role-specific quick actions, intent matching, questions about operational records, optional local Qwen2.5 generation and a record of Guide events. Lambda checks changes as they arrive. EventBridge checks operational networks every five minutes. The model is loaded on demand. It has no permission to approve members or transfer supplies. No Bedrock access or hosted inference plan is needed.
6. **Governance.** Added one verified owner, role requests, time-limited invitations, read-only sub-admins, a filterable activity and Guide audit, SNS owner notices and opt-in Web Push. Sign-out disables alerts on that device. Audit records cover events recorded after instrumentation began. See [admin instructions](ADMIN.md).
7. **Four-person rehearsal.** Built an isolated shared room with synthetic Delhi shelters, a coordinator, two volunteers and one person playing both desks. Staff record 40 arriving from a partner. Dev covers Park’s remaining 60. Maya can accept Station’s need for 40. Two receipts confirm the team's 100. The fixed-route baseline of 60 is calculated. [Run the exercise](RELAY.md).

## 18 December 2026 · access and verification release

- Investigated the missing OTP. The intended owner address was configured correctly, but the registration used a misspelled mail domain. The login screen and server now flag common Gmail mistakes. Duplicate signups and unconfirmed accounts have a route to verify or resend. An incorrectly spelled registration requires creating the correct account. A code sent to a different mailbox cannot verify the intended one.
- The first verified owner sign-in activates the owner and submits an activation notice through SNS. Other verified members request review on sign-in unless invited. The pending screen checks for decisions. The owner can refresh the roster. Only the owner grants roles.
- Routine sign-outs, new sessions and new role selections on the login form keep existing permissions. An approved non-owner goes back to review at the next successful login after at least 90 days since the latest sign-in, approval or creation. The owner is exempt. Reaching the threshold preserves assignment and custody history. Rejected accounts stay denied.
- Added a live **Verify AWS activity** read in the relay. It compares the room version and receipts with saved DynamoDB data and shows a separate scheduled review timestamp. No roster data is included.
- Published the Sydney CloudFormation update. Release package key ends in `admin-bb1cb35c933cf019.zip`. Deployed Lambda SHA-256 in Base64 was `uxyzXJM88BmF/few3pzVouFXFrON+s8bvx2yiIjXyr0=`. The previous installation remained untouched.
- Prepared a public source distribution with a 22-shot, 156-second silent presentation plate, real phone captures, narration, captions and presenter instructions. The audio and presenter are separate production steps.

## Verification record

| Scope | Result and boundary |
| --- | --- |
| Unit and UI checks | 37 passed. Packaged asset checks passed. |
| Membership | With simulated Cognito and DynamoDB Local, verified owner and eight assignable choices including coordinator, collection lead, volunteer, three shelter desks, donor and sub-admin. Covered unverified denial, re-entry, day 89, day 90, renewed approval, revocation and owner exemption. |
| Permissions and monitoring | Local checks covered invitations, audit permissions, access isolation, network operations and scheduled proposals. No production permissions were granted to test identities. |
| Published site | Tested registration typo handling and recovery UI, protected endpoints, sample admin, mobile Guide and four browser relay participants. Recovery requests used intercepted responses for the test address. |
| Route and handoff | Browser tests exercised simulated GPS movement, map changes, QR decoding using a simulated camera and rendered code, manual entry, receipt totals and the live AWS read. No road trial is claimed. |
| Conversational AI | The deployed interface generated the correct 40-blanket answer for Maya with local Qwen. A browser cache write failed during one run. Reloading the model may require another download. |
| Closed tabs | Real Web Push reached the deployed service worker in an isolated Edge profile with all WarmLink tabs closed. The test used a disposable subscription and sender. It verified the route notification and network link. The browser process remained running. |
| Owner mail | Confirmed the SNS subscription and delivery of an outstanding access request reminder. Correct owner registration and OTP entry still required the owner at the time of the release check. This check did not establish a private live owner session. |

## Recheck after a change

Follow the [local instructions](README.md#verification). Use isolated storage for write tests. Never point local fixtures at live membership data. With a clean Edge test profile, set WL_URL to the deployment root with a trailing slash. Run each file with Node.

- `test/approval.mjs`, `test/admin.mjs`, `test/access.mjs`, `test/network-access.mjs`, `test/monitor.mjs` use local test services.
- `test/verification.cjs`, `test/admin-browser.cjs`, `test/guide-browser.cjs`, `test/relay-browser.cjs` cover browser behavior. Use sample rooms only.
- `test/ai.cjs` requires a model download. `test/closed-push.cjs` may fall back to a simulated event. Only the explicit real browser push service result confirms transport.
- Verify the owner privately using [Admin centre](ADMIN.md). Check OTP delivery and activation separately from membership reminders. Use a consenting team device for an end-to-end field alert. Keep it signed in, enable notifications, close the tab and check the incoming alert and its destination.

## Release procedure

Check the target account, region and existing stack. Build and package as in [README](README.md). Retain the previous private release key for rollback. Inspect the CloudFormation change set for replacement of persistent resources. Preserve the user pool, database, owner address and notification topic. Verify the stack status, deployed hash, fresh room, HTTPS responses and saved receipts after release. For rollback, redeploy the previous compatible package to the same stack. Never restore a test database over production.

Exclude local profiles, member lists, tokens, notification endpoints, real team screenshots, private release packages and signed links from Git. Check staged files, dependency notices and the privacy of demo footage before publication.
