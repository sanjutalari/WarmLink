# WarmLink · Four phones, two shelters, one decision

[Open a fresh relay](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/demo#relay) · [Team login](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/) · [Practice dispatch](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/demo#network)

## Set up before the recording

1. On a laptop, open the fresh relay once. Keep the Coordinator view. Choose **Invite players** and have each teammate scan the join QR for their own role. Share the individual links if everyone is remote. Opening the fresh link independently creates separate rooms.
2. Maya and Dev use two phones. Player four represents both receiving desks on a tablet or laptop. Keep the pages visible. Each player should see the same room and version. If rehearsing solo, the four tabs switch roles in the same room.
3. Keep a 40 card and a 60 card on two bundles. Use **Park** and **Station** signs. Film while stationary. Screen-record each device and cut between them. Never drive to the sample map locations. Use the actual in-app QR at the shelter, distinct from the invitation QR.
4. Before filming, check camera permission and Google Maps connectivity. Allow about four seconds after each handoff. If a camera fails, type the six digits shown beside the matching shelter QR. Start a new room for the final take and share its new links.

## Recording script · 2 minutes 40 seconds

| Time | Screen and action | Spoken line |
| --- | --- | --- |
| 0:00–0:12 | Show two bundles and both shelter signs. Cut to coverage bars. | “What if two vans reach a shelter that already has enough blankets, while another shelter gets nothing?” |
| 0:12–0:30 | Coordinator shows Maya’s 40 and Dev’s 60. Select **Assign both to Park**. | “Park needs 100 first. Station still needs 40. We have 100 inspected blankets, and both loads fit the volunteers’ capacity.” |
| 0:30–0:46 | Each volunteer taps **Collect**. Show both routes going to Park on Google Maps. | “Maya has 40. Dev has 60. Both are heading to Park. Assigned blankets are shown separately from confirmed deliveries.” |
| 0:46–1:02 | On Shelters, press **Record 40 from partner**. Cut to Maya’s orange alert. | “Another group just delivered 40 to Park. Dev’s 60 are enough. Sending both vans there would leave 40 blankets in the wrong place.” |
| 1:02–1:24 | Maya stops, opens **Ask guide**, selects **Why reroute?**, closes the panel and chooses **Accept new route**. Show the changed map. | “The Guide spotted the overlap. My full load fits Station’s remaining need. I can decline if the route is unsafe. I’m stopped, so I can review and accept.” |
| 1:24–1:52 | Maya scans Station’s QR and taps **Verify arrival**. Point out the unchanged delivered total. Staff enter 40 and confirm Maya. Dev scans Park’s QR. Staff enter 60 and confirm Dev. | “The QR checks the destination. Only the shelter’s physical count creates a receipt. A second scan cannot count the delivery twice.” |
| 1:52–2:12 | Show the coordinator’s completed screen and the two green bars. | “With fixed routes, only 60 of our blankets would have met the remaining need. We delivered 100. The partner supplied another 40. That covers 140 requested blankets across both sites in this simulation.” |
| 2:12–2:33 | Show AWS in Sydney. Crop to the deployed Lambda function, the enabled EventBridge rule, and DynamoDB table status. Show team login separately. Hide identifiers, emails, keys and actual team records. | “AWS Lambda checks changes. DynamoDB protects the shared counts when phones update together. EventBridge reviews team routes every five minutes. Cognito protects the separate team workspace.” |
| 2:33–2:40 | End on the shareable demo link and team name. | “One change at Park, one safer decision for Maya, and 40 more blankets where they’re needed.” |

## What the demo proves

| Measure | Fixed destinations after the partner delivery | With the accepted route |
| --- | ---: | ---: |
| Team blankets needed and received at Park | 60 | 60 |
| Team blankets received at Station | 0 | 40 |
| Useful team deliveries | 60 of 100 | 100 of 100 |
| Partner delivery counted independently | 40 | 40 |
| Outstanding blankets | 40 | 0 |

This is a controlled scenario. The fixed route is a calculated comparison. The rerouted result comes from two recorded receipts. The units are blankets. No beneficiary count, real-world savings, travel time savings or field trial is claimed.

## Scope and evidence

- The shared room expires after 72 hours. All roles are selectable, so use only sample data. The coordinator dispatches two preconfigured loads. Pickup desk approval is simulated. In the team workspace a collection lead checks the pickup code and count. Staff can issue one-use check-in QR codes in Dispatch network.
- The same route review runs for network changes and for the demonstration. It compares unexpired needs with committed stock, favours a complete load that fits, and proposes one change at a time. It leaves partial or multi-stop decisions to the coordinator. Declining pauses the proposed change. The volunteer remains responsible for travel decisions.
- The Guide uses a small on-device text classifier trained on example phrases in English and romanized Hindi, with rules for role-specific help. It links to allowed actions. The server enforces permissions and validates quantities. Bedrock is unavailable on this AWS project. [Optional Qwen chat, real team alerts and the admin preview](ADMIN.md) are separate from the scripted simulation.
- Google Maps displays a web route inside the page. The demo uses a fixed sample depot. For a real assigned trip choose **Show Google Maps here**, **Start GPS**, then **Follow GPS in Google Maps** while stopped. Google receives the points. Open **Drive** or **Walk** for full Google navigation. The embedded view depends on Google and the browser. No Maps Platform key or trial is used.
- The [Winter Hacks rules](https://www.wemakedevs.org/aws/winter/rules) require AWS to be visible in the video. Show the working product, upload a public or unlisted YouTube video under three minutes, provide a public repository and a short write-up, and credit tools and assets. Check the event’s eligibility and submission dates separately.

## Rehearsal test

Run `npm test`, then use the local DynamoDB setup in the README. With the server running, set `WL_URL` to its base URL with a trailing slash and run `node test/relay-browser.cjs`. This creates only synthetic data. The test uses Edge and a simulated camera stream of the actual QR rendered by the shelter page.
