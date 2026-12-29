# UNIFY: THE CAMPUS VOICE

**Verified Voices. Protected Identities. Zero Administrative Noise.**

UNIFY is a dependency-free, server-backed campus community prototype for universities and workplaces. “THE CAMPUS VOICE” reflects its purpose: verified people can speak, discuss, and raise concerns without exposing their identity to peers.

## Run locally

Requirements: Node.js 22.12 or newer.

```powershell
npm start
```

Open `http://127.0.0.1:3000`.

No dependency installation is required.

Run the end-to-end checks:

```powershell
npm test
```

## Demonstration paths

**Member sign up** lets students, staff and employees choose University or Workplace and enter their full name and official email. UNIFY matches the exact email domain to a registered workspace and displays its name during verification. Registration requires an active administrator account both when requesting the code and when using it. An empty workspace or a pending administrator signup cannot accept new members.

**Log in** uses an existing account's email and a fresh verification code. **Home** opens **My Activity**, which shows the signed-in account's own messages and complaints with their current status. Each account can endorse a discussion once. Existing totals are retained because older posts have no record of individual voters.

The Iqra University workspace accepts `@iqra.edu.pk` addresses. Only the saved administrator's exact email, matched using `IQRA_ADMIN_EMAIL_SHA256` in `server.js`, has admin access. Other addresses with a dot before the @ sign are labeled Student. Plain names are labeled Member. Both have the same member permissions.

The director view demonstrates:

- real verified identities behind complaint aliases;
- logged audit-access messaging;
- complaint status management;
- RBAC Access Control Matrix status;
- Asynchronous FIFO Priority Queue depth;
- IPC channel isolation; and
- active worker-thread telemetry.

Verification codes are random, expire after 10 minutes, are single-use, and are sent to the submitted inbox. The API does not return the code unless local demo mode has been explicitly enabled.

### Admin-approved community creation

Verified students and employees cannot create communities directly. They submit a proposed channel name, reason, and intended participants through **Request a community**. The institution administrator receives the request in **Community requests** and can approve or reject it. Approval creates the new channel inside that institution only.

Administrators also have a protected **Create approved community** form. This direct endpoint rejects ordinary member sessions, so students cannot bypass the request-and-approval workflow. The complaints channel remains complaint-only; when an administrator opens a complaint, its status changes to **Opened** and the interface marks it green.

### Create a university or workplace workspace

Once the UNIFY operator adds the institution-approved email to `APPROVED_ADMIN_EMAILS` or `WORKSPACE_OWNER_EMAILS`, choose **Admin sign up** and enter the workspace details. Enter the code delivered to the approved inbox to finish creating the workspace. An approved administrator without an account can also join a preconfigured workspace through this form.

Use the administrator's official domain, such as `example.edu`. When creating a workspace, you can also register a student or employee subdomain such as `students.example.edu`. Both domains then lead to the same workspace. Other subdomains remain separate. Campuses using the same exact email domain share one workspace. Member addresses can use numeric IDs, names, or dotted formats before the @ sign.

For an existing workspace, the approved administrator uses **Log in** with that email. This also works when an earlier signup created the workspace or the approved inbox already has a member account. A previously saved role cannot grant administrator access by itself.

## Authentication configuration

Set these environment variables before using login in a deployed environment:

- `RESEND_API_KEY`: API key used to deliver one-time codes.
- `AUTH_FROM_EMAIL`: verified sender address, for example `UNIFY <login@example.edu>`.
- `APPROVED_ADMIN_EMAILS`: comma-separated exact institutional email addresses approved to administer their respective workspaces.
- `WORKSPACE_OWNER_EMAILS`: comma-separated exact institutional email addresses approved to own their respective workspaces. Set both lists on the server and restart after changing them. At Iqra, only the saved administrator can receive owner access, and neither list can grant another account admin access. In other workspaces, owners inherit administrator access and empty lists give everyone member access.

For a standalone local demo, set `ALLOW_DEMO_AUTH=true`. In that mode the form shows the random one-time code. Netlify and production-mode servers require email delivery.

### Review workspace accounts

An approved owner can open **Manage accounts** to search signup names and emails within their workspace. The list shows recorded inbox verification and flags members previously marked as administrators. Use **Remove access** to sign the member out and block future sign-ins. **Restore access** lets them sign in with a fresh code. Prior posts and complaints remain linked to their account.

## Privacy boundary

Ordinary API responses contain an UNIFY alias such as `@CrimsonOwl_89` and a ticket such as `#UN-1042`. They do not expose the author ID, name, or email.

The separate `/api/admin/identities` and `/api/admin/telemetry` endpoints require an administrator session. The client cannot reveal protected data merely by changing interface state.

## Operating Systems concepts

These concepts are demonstrated by the server implementation and documented for the course presentation. They are intentionally kept out of the ordinary student and administrator dashboards so daily tasks remain simple.

| Concept | UNIFY implementation |
| --- | --- |
| Process management | The Node.js server runs as an operating-system process serving concurrent requests. |
| Access control | Role checks implement a member/director access-control matrix. |
| Scheduling | Reports enter an asynchronous FIFO-style priority review queue. |
| IPC and sockets | Browser and server exchange filtered JSON over HTTP/TCP. |
| Concurrency | The event loop multiplexes requests while the runtime manages worker operations. |
| Memory management | Active session tokens live in process memory and runtime objects are garbage-collected. |
| File system | Prototype records are persisted through operating-system file APIs. |

## Technopreneurship model

- **Problem:** verified people hesitate to raise concerns when institutional channels feel exposed, unstructured, or meeting-heavy.
- **Users:** students and employees.
- **Customers:** universities, offices, deans, directors, and HR teams.
- **Value:** domain-locked access, protected identities, structured discussion, asynchronous review, and logged accountability.

## Production hardening

This repository is a course prototype, not yet a production privacy system. A real deployment should:

1. Replace JSON persistence with PostgreSQL and transactional migrations.
2. Encrypt sensitive identity data and manage keys outside the repository.
3. Move verification records and rate limits to a shared, durable store when deploying multiple server instances.
4. Store sessions securely with HTTP-only cookies, CSRF protection, and durable session revocation.
5. Add SSO, granular administrative roles, immutable audit logs, rate limits, and abuse reporting.
6. Add backup recovery, retention controls, compliance review, and automated security testing.

## Deployment

The repository is configured for Netlify:

- static files are published from `public/`;
- `/api/*` requests are rewritten to `netlify/functions/api.js`;
- the existing Node HTTP API is wrapped with `serverless-http` and uses Netlify Blobs for workspace and sign-in state; and
- Netlify runs the smoke test suite before publishing.

The Netlify function uses a site-wide blob store named `unify-workspace`. Conditional writes prevent simultaneous requests from overwriting each other's changes. The standalone server continues to use its local JSON file and in-memory sessions.

### Restore a saved workspace account to Netlify

Run `node tools/export-workspace-account.js <institutional-email>` to export one saved workspace and account from the local database. Set the output as `UNIFY_WORKSPACE_RESTORE` in the Netlify project's production Functions environment. The first API request imports the record. The import preserves existing accounts and can be removed from the environment once the workspace appears in `/api/organizations`.

Set the institution-approved admin email in `APPROVED_ADMIN_EMAILS` or `WORKSPACE_OWNER_EMAILS`, along with `RESEND_API_KEY` and `AUTH_FROM_EMAIL` for production email OTPs. Deploy after setting these values. The saved role is historical and the restored account still needs its inbox code at sign-in.
