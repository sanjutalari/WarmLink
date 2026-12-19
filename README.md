# WarmLink

**Windows notice** · The 1.0.0 installer has been withdrawn after a security alert. Leave it blocked. [Install directly from Edge](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/#install). [Download the Android 1.1.0 APK](https://github.com/sanjutalari/WarmLink/releases/download/v1.1.0/WarmLink-Android-1.1.0.apk). Sign in inside WarmLink, then select Alerts → Enable team alerts and allow notifications.

[Judge walkthrough](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/demo#judges) · [Install WarmLink](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/#install) · [Android update](https://github.com/sanjutalari/WarmLink/releases/latest) · [Release procedure](RELEASE.md)

**Move winter supplies when shelter needs change.** A coordinator can dispatch two loads, then discover another group has already covered part of a shelter’s request. WarmLink finds a useful destination, asks the carrier to confirm and waits for the shelter’s count before reporting a delivery.

[Play the four-person scenario](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/demo#relay) · [Inspect the sample audit](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/demo#admin) · [Explore dispatch](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/demo#network) · [Team sign-in](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/)


## In two minutes

1. Open the relay once. Use the four role tabs or **Invite players** to join the same room on other devices.
2. As Coordinator, assign both loads to Park. Collect 40 as Maya and 60 as Dev.
3. In Shelters, record 40 received from a partner. Look for Maya’s alert. Ask the Guide why the allocation changed.
4. Accept while stopped. Compare the routes to Station and Park. Scan each desk QR or enter its displayed code, then confirm the physical count as shelter staff.
5. Return to Coordinator. Select **Verify AWS activity** to compare the displayed totals with a fresh database read and see the latest scheduled check.

The exercise uses synthetic Delhi locations and expires after 72 hours. Anyone with a room link can switch roles. Keep real people and deliveries in the authenticated workspace.

| In the example | Keep both original routes | Accept the change |
| --- | ---: | ---: |
| Useful team blankets at Park | 60 | 60 |
| Useful team blankets at Station | 0 | 40 |
| Team blankets meeting a remaining need | 60 / 100 | 100 / 100 |
| Outstanding blankets after the partner’s 40 | 40 | 0 |

The baseline is a calculated comparison. Two recorded receipts establish the rerouted outcome. These are simulation results. The partner’s 40 stay separate from the team’s 100.

## How it works

- **Cognito** verifies email. The owner controls membership and can preapprove a verified address or add a read-only sub-admin. Normal sign-outs keep approval. After 90 days without sign-in an approved non-owner returns to review on the next login.
- **Lambda** serves the React application, checks roles, calculates allocations and validates each handoff. **DynamoDB** stores versioned records with conditional writes, custody locks and an audit trail.
- **EventBridge** invokes network reviews every five minutes. The same route logic responds immediately to dispatch changes. Eligible full loads get a proposal. The volunteer can decline.
- **SNS** delivers new membership notices to the confirmed owner inbox. Web Push serves opted-in devices. **CloudWatch** receives operational logs. The Sydney deployment uses CloudFormation, IAM and private S3 release packages.
- **Qwen2.5 0.5B Instruct** is an optional download on desktop. Phones use the built-in English and Hinglish topic classifier and role-specific answers. A small intent model and guided actions remain available without the large download. AI text has no write authority. The Guide logs topics and operational decisions, excluding raw chat messages.
- The Google Maps web route refreshes as the volunteer moves with the screen open. The Google Maps app handles full spoken navigation. Leaflet and OpenStreetMap provide the separate map view.

## Field use and permissions

Sign in after verifying your email. The owner reviews requests and grants roles. Collection leads check inventory, coordinators dispatch, volunteers accept or decline changes, and shelter staff count each receipt. Reviewers can inspect activity without approving members.

On an assigned trip choose **Start in Google Maps** while parked. Google uses your device location unless a GPS fix is already available in WarmLink. Accepting a change updates the destination here. Start again for the new stop in Google Maps. Sample trips offer a preview only.

The Android app uses its own WebView and checks AWS through WorkManager. Choose Alerts → Enable team alerts and allow notifications. Initial checks are scheduled after 30 seconds, then every 15 minutes. Battery policies can delay them. Force stop pauses checks. Browser alerts require separate permission.

[Cloud setup](infra/AWS.md) · [Sydney deployment](PERSONAL.md) · [Release checks](RELEASE.md)


## Local setup

Use Node.js 24, npm and a Java runtime supported by DynamoDB Local. On Windows, review and run `./setup.ps1` to install the pinned dependencies, download DynamoDB Local and build the app. On other platforms put the extracted DynamoDB Local distribution in `.local/db/`, including its library directory. Ensure Java is on the PATH or set `WARMLINK_JAVA` to its executable.

```sh
npm ci
npm run build
npm start
```

Open http://127.0.0.1:4188/demo#relay. The local server handles synthetic rehearsals only. Live email and production access require AWS. Keep DynamoDB Local restricted to your computer.

## Verification

```sh
npm test
node infra/package.mjs
node test/assets.mjs
```

With DynamoDB Local running, use `node test/approval.mjs`, `node test/admin.mjs`, `node test/network-access.mjs`, `node test/access.mjs`, `node test/monitor.mjs` and `npm run verify`. Use a separate local test database and unset production environment variables. Browser tests require Microsoft Edge. Set `WL_URL` to the target base URL ending with a slash. The AI test downloads model weights. The notification test uses an isolated profile. See [agent.md](agent.md) for scope and limits.

For routine updates, follow [the protected release procedure](RELEASE.md). For initial deployment, build the client and run `node infra/package.mjs`. Upload the generated ZIP privately to a unique key in the same AWS region. Use [the Sydney template](infra/personal.yml) with the release bucket, release key and a privately supplied owner email. Confirm the SNS subscription. The older template and publish script are historical. Never commit a real database, credentials, signed URLs or authentication codes.

## Credits

Built with assistance from OpenAI ChatGPT and Codex for research, architecture, implementation, testing and documentation. OpenCode Big Pickle assisted with the first-login regression test. The original illustrative winter artwork was generated with OpenAI image generation. This repository uses React, Vite, AWS SDK for JavaScript v3, Transformers.js, Qwen, Playwright, Lucide, jsQR, qrcode.react, web-push, Leaflet, Motion, DM Sans, Lora and Manrope. See the package manifests, bundled notices and [model card](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct) for dependencies and terms. Map attribution remains visible in the application.
