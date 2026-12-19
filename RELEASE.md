# WarmLink release guide

## Current verified deployment

- Personal AWS project, Sydney (`ap-southeast-2`), stack `warmlink-personal`. The other deployment in Mumbai is separate.
- Live source `fd02110`. Both CloudFormation and Lambda were checked against `stable/app-980549d1e5d91c1a.zip`. Lambda CodeSha256 was `mAVJ0eXZHBptZaWHBjiDSK+onl5MKphv9/lq/Xpa5pA=`.
- Previous working build `stable/app-c9068df9335a3bfe.zip`. Both packages are outside the seven-day lifecycle rule on `releases/`. Retain the active package and at least the previous compatible build. Review storage charges and lifecycle rules before removing older copies.
- The previous failure reported an invalid security token in the stack's Lambda update. A dedicated CloudFormation role, `warmlink-personal-CodeRelease`, now has permission to read the named release objects, inspect related deployment resources and update code on the one site function. It has no database row access or permission to manage accounts. CloudFormation retains the role for future stack operations. Only trusted release operators should have stack update rights.
- The stack policy denies replacement and deletion during updates for Data, Users, Client, OwnerAlerts, Endpoint and Site. The table and user pool also have retention policies. These protections do not back up application data or stop destructive application writes, in-place configuration errors or all effects of deleting a stack. Review backups and restore procedures separately before any schema or data migration.

## Releasing web changes

1. Review [the web workflow](.github/workflows/web.yml) and the build commit. GitHub runs tests and produces a candidate package. It receives no AWS keys. The artifact is a build, not a production approval.
2. Use Node 24. Run `npm ci`, `npm test`, `npm run build`, `node infra/package.mjs` and `node test/assets.mjs` in that order. Run `node test/theme-browser.cjs` in a clean local Edge environment. Keep local and production credentials separate.
3. Use an authenticated operator session with the intended personal account and recent Python 3 and boto3. The [release helper](infra/release.py) compares the active object with live code, checks the existing protection policy, reads the role and validates identifiers. Supply the expected account ID privately. The helper starts in read-only mode.

```sh
python infra/release.py .local/function.zip --account YOUR_EXPECTED_ACCOUNT_ID
```

4. For an authorized release, append `--apply` to that command. It uploads a new content-addressed object under `stable/`, verifies the bytes, preserves the existing template and other parameters, reviews a code-only change set and waits for the result. Conditional references from the scheduler and URL may appear. Replacements and unrelated edits stop the helper. The operator needs the usual read and release permissions, including permission to pass the designated role. The role intentionally excludes general infrastructure changes.
5. Check the returned Lambda hash, stack status and stable resource IDs. Set `WL_URL` to the root URL with its trailing slash. Use `node test/app-browser.cjs`, `node test/theme-browser.cjs`, `node test/admin-browser.cjs`, `node test/guide-browser.cjs` and `node test/relay-browser.cjs`. Check an opted-in notification separately. Keep sample and real team records separate.
6. If a release fails, read stack events before retrying. If it rolled back, verify the prior hash and data resources. To roll back a completed code release, retrieve the previous trusted ZIP and run the same guarded procedure against it. Do not restore stale database contents or directly overwrite Lambda code as a routine release method.

The current installation was reconciled through two guarded change sets via the AWS integration. The standalone Python helper was syntax checked. Verify its preflight in your own authenticated operator environment before relying on it. No future deployment is guaranteed to succeed.

## Windows and Android installation

**Android 1.1.0** · [Release](https://github.com/sanjutalari/WarmLink/releases/tag/v1.1.0) · [Android 15 test](https://github.com/sanjutalari/WarmLink/actions/runs/50510236385)

The emulator reached the in-app sign-in screen. Its process exited at 16:23:19 UTC. At 16:23:45 UTC the runner found the closed-app sample in NotificationManager. This was a sample using the deployed AWS endpoint, a CI signature and pre-granted notification permission. It does not prove that a particular member has received a notice. The distribution APK uses the original release key. Its SHA-256 is `2b88d4ed555b00c6098ed2e6a386c4aed11d0fe53024007c61585c81d2718f10`.

To check account delivery, sign in to the APK and select Alerts → Enable team alerts. Allow notifications, close normally and wait for the initial check. Android can delay WorkManager jobs. A sample diagnostic does not read the member inbox. The Android inbox test uses synthetic identities with local DynamoDB. Set WL_TEST to 1 and run `node test/android-inbox.mjs` while the local database is running.

The [original Android 15 run](https://github.com/sanjutalari/WarmLink/actions/runs/50502029909) failed in ManageDataLauncherActivity registration. The [1.0.1 run](https://github.com/sanjutalari/WarmLink/actions/runs/50507712412) reached the sign-in screen on the emulator. A disposable CI key signed the test copy. The local distribution signature was verified against the earlier app and live site association. Test on a physical phone before field use.

The signed 1.0.1 APK has SHA-256 `5f962412f037d97ad8f5ec4b475ebe1306dd2cbf1bf32187ded306e7eb4b7000`.

- Windows uses the [browser installation page](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/#install). Do not build, distribute or restore the old executable. Windows protection blocked a copy on 19 December 2026. The detection was not independently classified. The old release was withdrawn. The website needs no Windows installer.
- For a desktop release, run `node test/install-browser.cjs` against the local server on port 4198, then again with WL_URL set to the production root including the final slash. This uses disposable Edge profiles and checks the browser's installation criteria.
- The [Android workflow](.github/workflows/apps.yml) builds the unsigned artifact, uses a disposable test signature on a separate copy and checks that the app reaches the WarmLink sign-in screen. Inspect the workflow result before signing for release. A build artifact alone is insufficient. The launch test depends on the live sign-in page and a fresh Android emulator.
- Version 1.1.0 removed the Trusted Web Activity dependency. Do not add the old launcher activities back. Check the built manifest for org.warmlink.relief.MainActivity. The Android test schedules a sample, ends the app process and checks Android NotificationManager for the sample notice.
- Android uses a WebView restricted to the production origin for top-level navigation and a native WorkManager worker. The signed package is `org.warmlink.relief`. The site serves [the certificate association](public/.well-known/assetlinks.json) as JSON. Keep signing keys private. The original signing store and Windows user-protected password are in the ignored local build folder on the release PC. Protect that PC and keep a secure, recoverable backup separate from source code. A new signing identity can prevent in-place upgrades. The Android build workflow produces an unsigned APK for local signing.
- For the next Android build, increment `versionCode` and `versionName`, download the artifact for the reviewed SHA, use Android build-tools `apksigner sign` with the same private store, then `apksigner verify --verbose --print-certs`. Verify that the certificate's SHA-256 matches the published association. Never commit keys, passwords or a raw user session.
- Browser notifications use the website's service worker. Android APK notifications use the AWS inbox without a separate browser or Firebase. Android requires a signed-in approved account for team enrollment and permission to post notices. Force stop pauses background checks. Test a real Android device before a field shift.
- Publish only the reviewed signed Android build, its checksum and installation instructions. Match the app version in `src/Companion.jsx` and Android Gradle. Confirm that the release download works without a GitHub account.
