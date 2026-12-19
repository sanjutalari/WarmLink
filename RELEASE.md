# WarmLink release guide

## Current verified deployment

- Personal AWS project, Sydney (`ap-southeast-2`), stack `warmlink-personal`. The other deployment in Mumbai is separate.
- Live source `6df2215`. Both CloudFormation and Lambda were checked against `stable/app-7bdfa28c2e1149a7.zip`. Lambda CodeSha256 was `e9+ijC4RSaecNAAhktnkJkWLUlWgHwlOTCT+gF1irZ4=`.
- Previous working build `stable/winter-fbf8f2e9bf63d513.zip`. Both packages are outside the seven-day lifecycle rule on `releases/`. Retain the active package and at least the previous compatible build. Review storage charges and lifecycle rules before removing older copies.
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

## Android and Windows packages

The [native build workflow](.github/workflows/apps.yml) builds launchers when their sources change or an operator triggers it. Both launch the same HTTPS site. Frontend updates are served by AWS. Changes to the native package, certificate, host or launcher require a new app build.

- Android uses the Google Android Browser Helper and a Trusted Web Activity. The signed package is `org.warmlink.relief`. The site serves [the certificate association](public/.well-known/assetlinks.json) as JSON. Keep signing keys private. The original signing store and Windows user-protected password are in the ignored local build folder on the release PC. Protect that PC and keep a secure, recoverable backup separate from source code. A new signing identity can prevent in-place upgrades. The Android build workflow produces an unsigned APK for local signing.
- For the next Android build, increment `versionCode` and `versionName`, download the artifact for the reviewed SHA, use Android build-tools `apksigner sign` with the same private store, then `apksigner verify --verbose --print-certs`. Verify that the certificate's SHA-256 matches the published association. Never commit keys, passwords or a raw user session.
- Windows uses a C# launcher and Inno Setup per-user installer. GitHub Actions tests installation and removal on its hosted Windows machine. The publisher is unsigned. Keep its download checksum current.
- Update the visible version in `src/Companion.jsx`, Android Gradle and Windows installer metadata together. Publish reviewed artifacts on GitHub Releases and test the download link from Settings.
- Notifications use the website's browser service worker. A device needs a supported browser, permissions and an opted-in signed-in user. A web push check with all site tabs closed does not prove delivery on a force-stopped phone. Test a real Android device and Windows desktop before a field shift.
