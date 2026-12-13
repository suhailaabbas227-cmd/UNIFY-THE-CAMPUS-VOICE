# UNIFY: THE CAMPUS VOICE

**Verified Voices. Protected Identities. Zero Administrative Noise.**

UNIFY is a dependency-free, server-backed campus community prototype for universities and workplaces. “THE CAMPUS VOICE” reflects its purpose: verified people can speak, discuss, and raise concerns without exposing their identity to peers.

## Run locally

Requirements: Node.js 18 or newer.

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

The executive landing page supports two modes:

- **University Campus:** `@nu.edu.pk`, with Student and Dean terminology.
- **Corporate Workplace:** `@acme.com`, with Employee and HR Director terminology.

Choose **Launch Workspace Demo** to enter the three-zone workspace. The right panel switches between the ordinary member experience and the director/admin experience.

Students and employees use **Student / Employee Login** and join an institution that has already been created and funded by its administrator. They do not start a trial, select a plan, or pay individually. The workspace shows an “Institutional access active” confirmation instead of billing controls.

The director view demonstrates:

- real verified identities behind complaint aliases;
- logged audit-access messaging;
- complaint status management;
- RBAC Access Control Matrix status;
- Asynchronous FIFO Priority Queue depth;
- IPC channel isolation; and
- active worker-thread telemetry.

The verification modal displays its prototype one-time code so the full flow can be demonstrated without an email provider.

### Admin-approved community creation

Verified students and employees cannot create communities directly. They submit a proposed channel name, reason, and intended participants through **Request a community**. The institution administrator receives the request in **Community requests** and can approve or reject it. Approval creates the new channel inside that institution only.

Administrators also have a protected **Create approved community** form. This direct endpoint rejects ordinary member sessions, so students cannot bypass the request-and-approval workflow. The complaints channel remains complaint-only; when an administrator opens a complaint, its status changes to **Opened** and the interface marks it green.

### Create a university or workplace workspace

Choose **Create institution workspace** in the pilot dialog, then enter the institution name, short code, and official email domain. UNIFY validates only the part after `@`, so university-specific local formats remain flexible. For example, `name.id.campuslocation@iqra.edu.pk` is accepted when the registered domain is `iqra.edu.pk`. The first verified institutional user becomes the workspace administrator.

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
- **Revenue:** a 30-day pilot followed by monthly, six-month, or annual institution-paid licensing.
- **Pilot metrics:** verified activation, weekly participation, median director response time, resolution rate, and perceived safety.

## Production hardening

This repository is a course prototype, not yet a production privacy system. A real deployment should:

1. Replace JSON persistence with PostgreSQL and transactional migrations.
2. Encrypt sensitive identity data and manage keys outside the repository.
3. Use a transactional email provider with expiring, hashed verification codes.
4. Store sessions securely with HTTP-only cookies, CSRF protection, and durable session revocation.
5. Add SSO, granular administrative roles, immutable audit logs, rate limits, and abuse reporting.
6. Add backup recovery, retention controls, compliance review, and automated security testing.
7. Connect an institution-ready payment provider.

## Deployment

The repository is configured for Netlify:

- static files are published from `public/`;
- `/api/*` requests are rewritten to `netlify/functions/api.js`;
- the existing Node HTTP API is wrapped with `serverless-http`; and
- Netlify runs the smoke test suite before publishing.

For this course/demo deployment, writes use Netlify's temporary function storage and may reset when a function instance is replaced. Before production use, move persistence and sessions to PostgreSQL or another durable managed database as described above.
