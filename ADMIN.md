# WarmLink operations and teacher preview

[Team sign-in](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/) · [Admin centre](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/#admin) · [Teacher preview](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/demo#admin) · [Four-person simulation](https://k3f3jrld6aa26qflqc67ciwsva0hgxkx.lambda-url.ap-southeast-2.on.aws/demo#relay)

## Sign in and approve members

1. Use **Create account** with the owner address configured for the Sydney deployment. Select Coordinator, verify the Cognito email and sign in. The owner identity is bound to the first verified account for that address. The server checks the address and the account ID. Selecting Coordinator alone confers no authority.
2. Open the separate AWS SNS subscription confirmation in the owner’s inbox. Confirm only the topic for this deployment ending in its generated OwnerAlerts suffix. This enables new access request emails. They contain no authorization links. Sign in to review membership.
3. In **Admin centre**, review new requests under **Members & access**. Check the person, choose their role and approve or decline. Use **Refresh** in Team access for new requests. Signing in with a verified email is still required.
4. Alternatively use **Add a member** to preapprove an email and role for seven days. Share the team link privately. The recipient creates an account and verifies that address. The saved invitation determines the role. Cancel unused invitations. No invitation email is sent automatically.
5. Give inspectors **Sub-admin**. They can see the directory, dispatch totals, trips and audit, filter events and ask the Guide. Only the owner can grant or remove roles. The admin audit contains member emails. Give this access only to trusted reviewers. Approved coordinators can dispatch and assign approved field workers to teams.
6. Choose **Dispatch network** to register real sites and their verified coordinates. Record stock, needs and delivery counts there. Keep the teacher exercises separate. They use invented people and sites. The admin teacher preview is a fixed example, independent of any room.

## Alerts when WarmLink is closed

Approved people keep their roles across sign-out and ordinary Cognito session expiry. At the next login after 90 days without a successful sign-in or a more recent approval, a non-owner must be reviewed again. The owner is exempt. Revoked users stay denied. Inactive review preserves existing assignment information.

If a verification code is missing, compare the displayed address with the intended inbox. Correct a misspelled domain with a new registration. For an existing unverified address choose **Verify email or resend code**. Verify first, then sign in to send an access request. The verified owner activates directly and gets an activation notice through the subscribed email topic.

Open **Enable device alerts** from the account panel, dispatch network or admin dashboard on a private device. Allow notifications and choose **Enable and test**. Check for a test notification, then close the tab. Sign-out disables the subscription. Use **Renew and test** to renew within 90 days. Device, browser, network and OS settings affect delivery.

Server-side Web Push covers route proposals, assignments, pickups, arrivals, receipts, shift changes and membership decisions. The service worker shows a generic notice with a link to WarmLink. Authentication is still required to see protected data. The AWS SNS owner subscription is separate. Review the dashboard even if a device misses a notification.

## Chat and navigation

Open **Ask guide** on the relevant screen. Quick questions and suggested actions work without downloading a model. Select **Enable conversational AI** on Wi-Fi for private, multi-turn text generation with Qwen2.5 0.5B Instruct using Transformers.js and WebAssembly. The model and runtime load from Hugging Face and jsDelivr. A browser may need to download several hundred MB again when its cache is unavailable. The local model can make mistakes. Verify the live counts and route. It cannot approve access or change stock.

The Guide uses the active role, visible records, a relevant workspace answer and up to three previous exchanges for AI context. Conversation text stays on the device. The server logs broad question topics, dispatch decisions, system proposals, access changes, sign-ins and notification attempts. Audit coverage starts with this release. Review **Activity & Guide audit** to search by account email, event or trip. Load older events to include them in the Guide’s context. The last automatic check reports team count and proposals. It runs at five-minute intervals on EventBridge. Chat generation runs only on demand.

On an assigned trip, while safely parked, select **Start GPS**, **Show Google Maps here** and **Follow GPS in Google Maps**. This shares the live origin and destination with Google. WarmLink requests a refreshed route after about 40 metres of movement, typically at most once per 12 seconds while the view is visible. Use **Stop live route** and **Stop GPS** to end sharing and tracking. For full turn-by-turn voice instructions, launch **Drive** or **Walk**. The embedded map is a route view and depends on Google’s web embed behavior.

## Implementation and checks

The Sydney stack uses infra/personal.yml. InitialCoordinator must be a verified owner-controlled email, supplied privately at deployment. The previous deployment in the other AWS account is independent. Preserve DynamoDB, Cognito and the stack’s original release bucket. Usage can consume AWS credits. AI inference runs on the user’s hardware.

Run npm test, then use DynamoDB Local for test/admin.mjs, test/network-access.mjs, test/access.mjs and test/monitor.mjs. Set WL_URL to the site’s base address ending in a slash for the browser tests. test/ai.cjs downloads the model. Browser tests use sample data. The push unit test uses a simulated notification service.

[Qwen model](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct) · [Transformers.js](https://huggingface.co/docs/transformers.js/index) · [Web Push](https://developer.mozilla.org/en-US/docs/Web/API/Push_API) · [AWS SNS email](https://docs.aws.amazon.com/sns/latest/dg/sns-email-notifications.html)
