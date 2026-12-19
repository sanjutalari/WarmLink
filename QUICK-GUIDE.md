# WarmLink | Quick guide

## 01 · What WarmLink does

WarmLink helps volunteers get winter supplies to shelters that still need them.
Collection leads count donations and coordinators plan each trip.
When a shelter gets help from another group, the Guide suggests a better stop.
The volunteer chooses whether to change route, and staff count what arrives.
The team can see which deliveries were completed and what is still missing.

### Try it without a real account
1. Open the judge page and choose Start the relay. The names, locations and quantities are examples.
2. Use the four role tabs on one phone, or choose Invite players and share the same room. Opening a new room on each phone separates the players.
3. The coordinator sends Maya with 40 blankets and Dev with 60 to Park. Each volunteer selects Collect.
4. In Shelters, record the partner's 40. Ask the Guide why Maya should go to Station. Review the change while stopped and accept it.
5. Scan the correct desk QR or enter the six digits. The shelter confirms 40 for Maya and 60 for Dev. Return to Coordinator and select Verify AWS activity.

### How to read the result
After the partner arrives, Park needs 60 and Station needs 40. With unchanged routes only 60 team blankets would meet a remaining need. The rerouted team delivers 100 useful blankets. The partner's 40 are counted separately. This is a simulation, not a field impact study.

[Judge page](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/demo#judges) · [Four-person relay](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/demo#relay) · [Original demo](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/demo)

## 02 · Using the app on a real shift

### Install and sign in
- [Open WarmLink](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/#install) in a browser. On Windows, use Edge → … → More tools → Apps → Install this site as an app. Keep the withdrawn Windows installer blocked. Avoid the old desktop shortcut.
- On Android, open Chrome → ⋮ → Add to Home screen → Install. If you have the original Android app, use the [signed Android update](https://github.com/sanjutalari/WarmLink/releases/latest) and choose Update. Use a current Chrome version. Finish its welcome screen if prompted. You do not need to delete your WarmLink account.
- On iPhone, use Safari → Share → Add to Home Screen → Add. Live work requires an internet connection.
- Create an account, verify the emailed code and sign in. The owner approves the requested role. Returning members keep approval unless access was revoked or 90 days have passed without a login or more recent approval. The owner is exempt.

### Who does what
- Owner and sub-admins inspect the activity log. Only the owner grants access or appoints reviewers.
- Coordinators add collection points and shelters, assign approved people and offer loads.
- Donors choose a public desk. The collection lead checks the donation and pickup count. A pledge alone adds no stock.
- Volunteers reserve, collect and follow the current route. Stop safely before using the screen. The Guide recommends changes and the driver decides.
- Shelter staff update the amount still needed, check arrival and confirm the physical count. Return leftover or damaged items to the collection lead.

### Settings and alerts
Open the sliders icon for Settings & about. Choose the theme, switch snow on or off, or enable and test alerts in an approved account. Allow notifications and remain signed in. Closing the tab is fine on supported devices. Signing out disables alerts. If the phone is offline, check the latest receipt before submitting again.

[Live workspace](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/) · [App downloads](https://github.com/sanjutalari/WarmLink/releases/latest)

## 03 · Services and documents

### What runs the project
- AWS Lambda runs the site and checks who may change each record.
- Amazon DynamoDB stores teams, loads, receipts and history. It checks conflicting updates so two people cannot collect the same load.
- Amazon Cognito handles accounts, passwords and email codes. Amazon SNS sends approval notices to the owner.
- EventBridge reviews operational teams every five minutes. Web Push and the service worker deliver device alerts where supported.
- S3 stores release files. CloudFormation updates the site. The deployment role limits access and a stack policy protects important resources. CloudWatch keeps short operational logs.
- Google Maps previews routes. Drive or Walk opens navigation. Leaflet and OpenStreetMap display nearby points. GPS requires permission.
- The Guide uses explicit rules to recommend a route. Optional Qwen chat runs on the device after a download. Check its answers against the records.
- GitHub Actions builds the app packages. A local signing key identifies Android updates. The web interface updates separately on AWS.

### Which document should I open?
- README.md gives a quick overview. ADMIN.md explains access and notifications.
- NETWORK.md covers stock, trips and returns. RELAY.md explains the four-player rehearsal.
- agent.md helps another developer or AI continue. PERSONAL.md covers the Sydney site. RELEASE.md explains how to publish safely.
- film/STORY.md contains the new female narrator script, shot timings and phone-screen directions. The earlier film/VIDEO.md uses the previous design.

[Source and documents](https://github.com/sanjutalari/WarmLink) · [Developer handoff](https://github.com/sanjutalari/WarmLink/blob/main/agent.md)
