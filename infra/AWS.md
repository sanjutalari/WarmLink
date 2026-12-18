# WarmLink on AWS

This page describes the earlier Mumbai deployment. For the separate Sydney deployment with its own accounts, use [the personal release guide](../PERSONAL.md). Its public donor catalogue, GPS, Google Maps links and guide are live. Traffic estimates and SMS are disabled.

The Mumbai deployment uses the CloudFormation stack `warmlink-winter` in `ap-south-1`. See the [project guide](../README.md) for both live links. The earlier build prompt describes design goals. This guide describes the deployed stack.

## Access

1. The designated coordinator chooses **Create account**, verifies the configured email address with the emailed code and signs in. Only that verified address bootstraps the first coordinator.
2. Other users choose a role and verify their email. On sign-in, they may need to select their role again. They see **Awaiting approval** until a coordinator approves the assignment under **Manage team**.
3. The member selects **Check access**. The coordinator can revoke or change the assignment after any active pickup is reconciled. Shelter access is scoped to a single site.
4. Judges can open `/demo` without an account. Each shared shift link gives access to that sample shift. Use invented data. If a link expires, select **Start a fresh demo**.

## What runs in AWS

| Component | Responsibility |
| --- | --- |
| Lambda Function URL | Serves the Vite build and same-origin JSON endpoints over HTTPS. The endpoint is public. Application code checks access on every team request. |
| Lambda, Node.js 24 | Runs the shared planning logic, validates sessions and enforces roles. The package contains the bundled handler and static assets, including the WebP illustration. |
| Cognito Lite | Handles registration, email confirmation, password recovery and sign-in. A secure HTTP-only cookie carries the one-hour access token. |
| DynamoDB | Stores team membership, current shift, events and retry results. A transaction checks membership on delivery writes. The table has 10 provisioned read units and 12 write units. Demo records get a three-day expiry timestamp. Team records persist. |
| CloudWatch Logs | The stack keeps logs for three days. Keep credentials, session cookies, email codes and pickup codes out of logs. |
| CloudFormation and IAM | `site.yml` defines the stack, the function role and endpoint permissions. The table and user pool have retention policies. |

The public demo uses `/api` and sample shift IDs. The team uses `/team` and server-selected team records. The local launcher serves a demo only and starts DynamoDB Local on port 18273. It does not offer Cognito sign-in.

## Running checks and maintaining the deployment

- Use Node.js 24 and install locked dependencies with `npm ci`. Run `npm test`, `npm run build` and `node infra/package.mjs`. The last command writes `.local/function.zip`. Keep the entire `.local` folder out of source distributions.
- For local database checks, follow the README startup instructions, then run `npm run verify` and `node test/access.mjs` in another terminal. The membership check uses synthetic identities. It exercises the full pickup before 20:30 IST, then skips that time-dependent portion later in the evening.
- Before a future deployment, confirm the AWS account, region, active plan, permissions and intended coordinator address. Review the template and save the previous Lambda package for rollback. The PowerShell script `infra/publish.ps1` takes `-Coordinator` and an optional `-Profile` (default `warmlink`). It can create or change resources. Supply the same designated email for updates. Changing the parameter does not revoke an existing owner's membership.
- For a code-only update, use the existing function, check the current revision before uploading, wait for success and compare its SHA-256 digest with the local ZIP. Check sign-in, signed-out team denial and the public demo after each release. To roll back code, restore the previous verified package against the current function revision. Code rollback does not revert data.
- The deployment script checks for an active Free account plan. Usage can consume credits. Check the AWS Billing console before sharing broadly and monitor the account plan, request traffic, database capacity and storage. No automatic teardown or spending alarm is configured by this template.

## Verification on 17 December 2026

- The deployed package digest matched the local build. A temporary Cognito user with a verified test address signed in, requested coordinator access, remained pending, received a team access refusal and signed out. The test user and its membership were removed. No verification email was sent during this test.
- A phone-sized browser completed the public route change and three receipts for 100 sample blankets. An unavailable shift link recovered to a new sample shift.
- Local tests covered the four working roles, approval, restrictions, revocation, competing claims and returns. Actual team onboarding, email delivery, password-reset emails and real-world delivery times remain unverified.

This is a hackathon pilot with one depot, three sites and illustrative travel times. Use a separate readiness review before handling real beneficiary data or coordinating field deliveries.
