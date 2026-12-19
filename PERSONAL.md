# WarmLink · Sydney release

[Team sign-in](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/) · [Judge demo](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/demo) · [Dispatch network demo](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/demo#network) · [Public needs](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/#give)

The site on the personal project has its own team records and login directory. The original Mumbai website still has its own URL. No team records, credentials or approvals were transferred. Use one workspace per real load to avoid counting supplies twice.

See [the admin guide](ADMIN.md) for current access, alerts and on-device chat.

## First shift

1. The owner verifies the configured email and approves team requests in Admin centre. Coordinators assign approved field staff.
2. In **Dispatch network**, create a team, add a depot and shelter with verified coordinates, and assign field members. Publish a drop-off desk only with permission. Use the original shift for the illustrative three-shelter scenario.
3. Record inspected stock as collection lead. Enter outstanding demand and a deadline as shelter staff. Use the same item name. The coordinator reviews the recommended load and publishes a pickup.
4. The assigned volunteer opens a delivery, selects **Start GPS** or **Show map**, and shows the reservation QR to the collection lead. The app warns about count differences. Confirm only after checking the physical load.
5. While stopped, choose **Show Google Maps here**. For a road route, choose **Start GPS** and **Follow GPS in Google Maps**. This sends the selected origin and destination to Google. The route refreshes as you move with the screen open. For full navigation, select **Drive** or **Walk** under Road directions in Google Maps.
6. Staff may issue a one-use **Shelter check-in QR**. The volunteer scans it or enters its six digits to mark arrival. Staff confirm actual receipts. Any rejected balance stays in the volunteer’s custody until accepted elsewhere or reconciled at the depot.

## How the guide works

Lambda evaluates each shift or network delivery write and includes a review in the same DynamoDB transaction. On reads the guide recomputes the next action from the caller’s filtered view. Time-sensitive holds and deadlines are checked on access. Dashboards refresh about every five seconds in a visible demo and every nine seconds for a visible team page. Subscribed devices can receive Web Push with the tab closed. Amazon EventBridge also invokes the network route review every five minutes. Eligible full-load proposals are stored in DynamoDB. In the shared rehearsal visible screens refresh about every 3.3 seconds.

**Ask guide** supports questions about changes, stock, pickup, navigation, QR codes, receipts and team access. A small on-device classifier and explicit rules match questions to topics in English and romanized Hindi. The guide links to relevant screens. People approve each change. It does not operate a vehicle, verify travel conditions or dispatch emergency services. Dispatch decisions use explicit rules. Optional on-device Qwen2.5 chat adds conversational replies. No chat transcripts or GPS tracks are stored by the guide.

## Services and costs

| Service | What to demonstrate |
| --- | --- |
| AWS Lambda and HTTPS Function URL | Show the working site, planning logic, guide and server-side permission checks. |
| Amazon DynamoDB | Two volunteers try to reserve one load. A conditional transaction gives it to one volunteer. Show accepted counts and returns. |
| Amazon Cognito Lite | Show a verified member and the owner approval process. Keep private details out of recordings. |
| AWS CloudFormation, IAM and CloudWatch Logs | Show the Sydney stack and function status with identifiers redacted. The runtime uses a scoped role and three-day log retention. |
| Amazon S3 | The private release bucket stores the package with automatic expiry after seven days. Keep a local copy for rollback. |
| Leaflet and OpenStreetMap | In-app maps display permitted locations and the volunteer's GPS pin. GPS requires permission. Street tiles are requested only when a map opens. |
| Google Maps URLs | Embedded map and route preview with optional external walking and driving navigation. No Google Maps Platform API key is bundled. |

The Sydney release leaves Amazon Location traffic and SMS alerts off. A separate SNS email topic notifies the owner of membership requests. The GPS bearing is separate from the Google road preview. Amazon Bedrock is not enabled. AWS credits can be consumed by traffic and storage. Review usage in AWS Settings. The DynamoDB table and Cognito pool are retained on stack removal.

## Four-player recording

Open [the relay script](RELAY.md) for the new live four-person rehearsal.

## Alternative recording using the classic shift

- **0–20 seconds** Show the winter relief problem. In the simulated shift a second donor supplies 40 blankets to AIIMS after the van has left. Green Park still needs 40.
- **20–70 seconds** Open **Ask guide**, select **What changed?**, compare the two plans, send the change and switch to Maya. Demonstrate that the carrier decides.
- **70–110 seconds** Confirm three receipts of 20, 40 and 40. Show **Impact**. The fixed plan covers 60 blankets and the accepted reroute covers 100 in this example. These are simulated units, not measured field outcomes.
- **110–145 seconds** Open **Dispatch network**. Show the four pins, reserve a load, demonstrate the count warning and show the Google Maps options. Use only synthetic locations for the recording.
- **145–170 seconds** Show the AWS deployment and explain how Cognito, Lambda and DynamoDB protect roles, guide decisions and prevent duplicate collections. End with the public demo URL.

The [official Winter Hacks rules](https://www.wemakedevs.org/aws/winter/rules) require a public repository, a YouTube video under three minutes and a write-up. Credit AI tools and third-party assets. Show the working AWS integration in the video. No ranking is guaranteed.

## Maintenance

**19 December 2026.** The winter theme went live through a code-only Lambda update. The CloudFormation release parameter still references the prior ZIP. Read the [handoff and release details](agent.md#verification-and-release-history) before updating this stack or choosing a rollback artifact.

The CloudFormation stack is `warmlink-personal` in `ap-southeast-2`. Use `infra/personal.yml` for this copy. The old `infra/publish.ps1` targets Mumbai. Never use it for the personal copy.

Build with Node.js 24. Run `npm ci`, `npm test`, `npm run build` and `node infra/package.mjs`. Test on a fresh phone-size page with `test/guide-browser.cjs` and `test/browser.cjs` using WL_URL ending in a slash. These write only synthetic demo records. For a release, check the personal account and active plan, upload the new ZIP to the private Sydney release bucket under a new versioned key and update ReleaseKey in the stack. Preserve other parameter values. Compare Lambda CodeSha256 with the base64 SHA-256 of the local ZIP. Recheck sign-in, anonymous access denial, the demo and the map. Restore an earlier package under a new key for a code rollback. A code rollback leaves data unchanged.

Sources include the [Google Maps URL guide](https://developers.google.com/maps/documentation/urls/get-started) and [AWS project region guide](https://docs.aws.amazon.com/accounts/latest/reference/project-regions.html).
