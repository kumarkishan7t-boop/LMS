# LIMS — Laboratory Sample Management

A production-quality assessment implementation of a laboratory sample management
module: sample registration, test assignment, result entry, technical review,
revision history and controlled PDF reports.

> **Status:** Phase 7 complete (attachments and PDF reports built, with Swagger docs and login UI). All phases complete through Phase 7.

> **Phases done:** 1. Monorepo, Prisma schema + migration, seed, API skeleton/health, MUI/Tailwind shell. 2. Auth, roles, middleware, error handling, Swagger. 3. Customers and sample registration (API then UI). 4. Sample listing, detail, edit. 5. Test definitions and assignment. 6. Result entry and submission and technical review and retest. 7. Attachments and PDF reports.

> **Features built in Phase 7:**
> - **Attachments**: allow PDF, images, CSV and XLSX up to 10 MB. Check real file type via `file-type` module, store under random name behind storage interface, download only through authorised endpoint. Role-scoped access (uploader, LAB_STAFF, REVIEWER, ADMIN).
> - **Reports**: PDF lab report generation using `pdfmake` server-side. Report number format `LAB-RPT-YYYY-000001` per UTC year via `ReportCodeCounter`. Re-generation creates new report version; sample stays `REPORT_GENERATED`. Only generated for `APPROVED` samples where every non-superseded test is APPROVED and at least one exists.
> - **ReportCodeCounter** model added to Prisma schema, migration applied.
> - Storage abstraction (`src/common/storage.ts`) with local-disk implementation.
> - Attachment service/controller/routes: upload, list, download, remove.
> - Report service/controller/routes: generate, list, download.
> - Audit actions: `ATTACHMENT_UPLOADED`, `ATTACHMENT_REMOVED`, `REPORT_GENERATED`.
> - Endpoints: `POST /api/sample-tests/{sampleTestId}/attachments`, `GET /api/sample-tests/{sampleTestId}/attachments`, `GET /api/attachments/download/{storedName}`, `DELETE /api/attachments/{attachmentId}`, `POST /api/reports`, `GET /api/reports/{sampleId}`, `GET /api/reports/{sampleId}/download/{reportNumber}`, `GET /api/report-code-counters`.

## Stack

| Layer | Technology |
| --- | --- |
| Web | Next.js 14 (App Router), React 18, TypeScript, shadcn/ui-style components, Tailwind CSS 3 (dark theme) |
| API | Node.js, Express 5, TypeScript, Zod, REST |
| Data | MySQL 8.4, Prisma ORM |
| Auth | JWT access token + rotating refresh token in an httpOnly cookie |
| Docs | Swagger UI / OpenAPI 3.1 generated from Zod schemas |
| Tests | Jest, ts-jest, Supertest |

## Repository layout

```
frontend/              Next.js application (dark shadcn/ui + Tailwind theme)
  app/                 App Router pages and layouts
    login/             Sign-in page
    samples/           Sample list, registration, detail and edit
    tests/             Test assignments, result entry and review
    attachments/       Per-test attachment lookup, upload and download
    reports/           Report-ready (approved) samples
    customers/         Customer directory (ADMIN / LAB_STAFF)
    test-definitions/  Test catalogue and parameter editor (ADMIN manages)
    users/             User administration (ADMIN only)
    activity-logs/     Audit trail viewer (ADMIN only)
  components/          App shell, navigation and shadcn-style UI primitives
  lib/                 API client, auth context, DTO types and formatting helpers
backend/               Express REST API
  prisma/              schema, migrations, seed
  src/
    common/            Prisma client, errors, shared helpers
    config/            validated environment
    middleware/        auth, validation, upload, rate limit, errors
    modules/           auth, users, customers, samples, test-definitions,
                       sample-tests, results, reviews, attachments,
                       reports, activity-logs
    workflow/          pure status-transition rules
tools/                 gitignored portable MySQL helper scripts
```

The web app talks only to the REST API. Controllers stay thin; business rules
live in services and workflow functions; services never touch `req`/`res`.

## Prerequisites

- Node.js 20 or newer (tested on Node 24)
- npm 10 or newer
- MySQL 8.4 — the local portable helper is included

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Create the API environment file

```bash
cp backend/.env.example backend/.env
```

Replace the two JWT secrets with random values of at least 32 characters.
The local MySQL instance listens on **port 3307**, matching the default
`DATABASE_URL`.

#### Why three database URLs?

All three point to the **same MySQL server** but use different schemas:

| Variable | Used by | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | API and Prisma | Development data you see in the UI |
| `TEST_DATABASE_URL` | Jest end-to-end/integration tests | Isolated database so tests never delete development data |
| `SHADOW_DATABASE_URL` | `prisma migrate dev` only | Empty scratch database Prisma uses to detect schema drift and validate migrations |

The shadow database is never used by the running API. Prisma can create a
temporary shadow database itself, but that requires the database user to have
global `CREATE DATABASE` permission. A pre-created shadow schema is safer.

### 3. Create the web environment file

```bash
cp frontend/.env.example frontend/.env.local
```

The default `NEXT_PUBLIC_API_URL` is `http://localhost:4000`, matching the API.

### 4. Start MySQL

```powershell
powershell -ExecutionPolicy Bypass -File tools/mysql-start.ps1
```

The script initializes a gitignored data directory under `tools/mysql`, starts
MySQL on `127.0.0.1:3307`, and creates `lims`, `lims_test`, `lims_shadow` and the
`lims` user. Stop it with `tools/mysql-stop.ps1`.

### 5. Migrate and seed

```bash
npm run db:migrate
npm run db:seed
```

### 6. Run both applications

```bash
npm run dev
```

- Web: http://localhost:3000 (sign in at http://localhost:3000/login)
- API: http://localhost:4000
- Health: http://localhost:4000/api/health
- Swagger UI: http://localhost:4000/api/docs
- OpenAPI JSON: http://localhost:4000/api/docs.json

## Demo logins

All seeded users use the password **`LimsDemo!2026`**.

| Role | Email |
| --- | --- |
| ADMIN (only one) | `admin@lims.demo` |
| LAB_STAFF | `staff1.labstaff@lims.demo`, `staff2.labstaff@lims.demo`, `staff3.labstaff@lims.demo` |
| ANALYST | `analyst1.analyst@lims.demo`, `analyst2.analyst@lims.demo`, `analyst3.analyst@lims.demo` |
| REVIEWER | `reviewer1.reviewer@lims.demo`, `reviewer2.reviewer@lims.demo`, `reviewer3.reviewer@lims.demo` |

The old `staff@lims.demo`, `analyst@lims.demo` and `reviewer@lims.demo`
accounts are deactivated and can no longer sign in.

Accounts follow the readable `<name>.<role>@lims.demo` convention. Email is
only a naming convention — authorization always uses the user's assigned role.

Seeded samples cover `REGISTERED`, `TESTS_ASSIGNED`, `IN_TESTING`,
`UNDER_REVIEW` and `APPROVED` states.

## Frontend UI

The web app uses Next.js 14 App Router with a dark shadcn/ui-style component
system built on Tailwind CSS 3 (no MUI). Shared primitives live in
`frontend/components/ui` and the role-aware navigation shell lives in
`frontend/components/app-shell.tsx`.

| Route | Who sees it | Purpose |
| --- | --- | --- |
| `/login` | Public | Sign in with email and password |
| `/` | All signed-in roles | Dashboard with counts and quick actions |
| `/samples` | All (role-scoped) | Sample list with search, status/priority filters, paging, staff/reviewer columns and ADMIN bulk **Assign** |
| `/samples/register` | LAB_STAFF | Register a sample |
| `/samples/[code]` | All (role-scoped) | Sample detail by LAB code (e.g. `/samples/LAB-2026-000001`), staff/reviewer assignment (ADMIN), assigned tests and test/analyst assignment (ADMIN) |
| `/samples/[code]/edit` | LAB_STAFF | Edit a `REGISTERED` sample |
| `/tests` | All (role-scoped) | Test assignments with search, status filter and out-of-spec flags |
| `/tests/[id]` | All (role-scoped) | Test detail, result, revision history and attachments |
| `/tests/[id]/results` | Assigned ANALYST | Save draft, submit results and upload supporting documents |
| `/tests/[id]/review` | REVIEWER | Approve, reject or request correction |
| `/attachments` | All signed-in roles | Look up a test's attachments, upload, download, delete |
| `/reports` | All signed-in roles | Report-ready approved samples (PDF API pending) |
| `/customers` | ADMIN, LAB_STAFF | Customer directory with create/edit |
| `/test-definitions` | All read; ADMIN edit | Test catalogue and parameter editor (Numeric, Text or Qualitative with configurable options such as Positive / Negative / Undefined) |
| `/users` | ADMIN | User administration |
| `/activity-logs` | ADMIN | Audit trail viewer with filters |

To verify locally after `npm run dev`: sign in as each demo role and confirm the
sidebar links match the table above; as `staff1.labstaff@lims.demo` register a
sample (it is automatically assigned to that staff member); as
`admin@lims.demo` assign the sample's lab staff and reviewer, then assign a test
to `analyst1.analyst@lims.demo`; as the analyst save and submit the result; as
the assigned reviewer approve it. The Samples list also supports selecting
multiple samples and applying one staff member / reviewer via **Assign
selected**. Use `admin@lims.demo` to browse users, test definitions and activity
logs.

## Authentication API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/auth/login` | Validate credentials, return a 15-minute access token, set the refresh cookie |
| POST | `/api/auth/refresh` | Rotate the refresh token and issue a new access token |
| POST | `/api/auth/logout` | Revoke the current refresh token and clear the cookie |
| GET | `/api/auth/me` | Return the authenticated user (Bearer token required) |

- Login is rate limited to 10 failed attempts per IP per 15 minutes.
- Auth mutations reject cross-origin requests (`Origin` must match `WEB_ORIGIN`).
- Refresh tokens are opaque, stored only as SHA-256 hashes, grouped into a
  family, and rotated on every use. Replaying a rotated token revokes the whole
  family.
- Request bodies are parsed with strict Zod schemas; unknown fields are rejected.
- Errors use one JSON shape: `{ statusCode, code, message, details? }`.

## Administration & catalogue API (Phase 3)

All routes below require a Bearer access token. List endpoints use
`page` (default 1) and `pageSize` (default 20, maximum 100) and return
`{ data, meta: { page, pageSize, total, totalPages } }`.

| Method | Endpoint | Roles | Notes |
| --- | --- | --- | --- |
| GET | `/api/users` | ADMIN | Filters: `search`, `role`, `isActive` |
| POST | `/api/users` | ADMIN | Strong password (10+ chars, letter and number), hashed with bcrypt |
| GET | `/api/users/{id}` | ADMIN | Never returns the password hash |
| PATCH | `/api/users/{id}` | ADMIN | Update profile, role, active state or reset password |
| GET | `/api/customers` | Any signed-in | Filters: `search`, `isActive` |
| GET | `/api/customers/{id}` | Any signed-in | |
| POST | `/api/customers` | ADMIN, LAB_STAFF | Name unique (case-insensitive) |
| PATCH | `/api/customers/{id}` | ADMIN, LAB_STAFF | Update or deactivate with `isActive: false` |
| GET | `/api/test-definitions` | Any signed-in | Filters: `search`, `isActive`; includes parameters |
| GET | `/api/test-definitions/{id}` | Any signed-in | |
| POST | `/api/test-definitions` | ADMIN | Code normalised to upper case, parameters required |
| PATCH | `/api/test-definitions/{id}` | ADMIN | Update metadata, replace parameters, deactivate/reactivate |
| GET | `/api/activity-logs` | ADMIN | Read-only audit list |
| GET | `/api/samples` | All signed-in (scoped) | Filters: `search`, `status`, `priority`, `customerId`, `staffId`, `reviewerId`, `registeredFrom`, `registeredTo` |
| GET | `/api/samples/{id}` | All signed-in (scoped) | Detail with tests and snapshots |
| GET | `/api/samples/by-code/{code}` | All signed-in (scoped) | Detail looked up by LAB code (used by UI URLs) |
| POST | `/api/samples` | LAB_STAFF | Register a sample (auto-assigns the registering staff as custodian) |
| PATCH | `/api/samples/{id}` | LAB_STAFF | Edit while `REGISTERED`; requires `version` |
| PATCH | `/api/samples/{id}/assignment` | ADMIN | Assign/reassign sample lab staff and reviewer; requires `version` |
| POST | `/api/samples/bulk-assignment` | ADMIN | Bulk assign staff and/or reviewer to selected `sampleIds` |
| POST | `/api/samples/{id}/tests` | ADMIN | Assign tests/analysts; requires `version` |
| GET | `/api/sample-tests` | All signed-in (scoped) | List tests; filters: `search`, `status`, `sampleId` |
| GET | `/api/sample-tests/{id}` | All signed-in (scoped) | Test detail with working result and revisions |
| PUT | `/api/sample-tests/{id}/result` | Assigned ANALYST | Save draft result values; requires `version` |
| POST | `/api/sample-tests/{id}/submit` | Assigned ANALYST | Submit draft for review; requires `version` |
| POST | `/api/sample-tests/{id}/review` | REVIEWER | Approve, reject or request correction; requires `version` |

### Rules enforced

- **Users**: you cannot deactivate or change the role of your own account, and
  the last active administrator cannot be demoted or deactivated. Deactivating a
  user or resetting their password revokes all their refresh tokens. Deactivated
  users cannot log in or refresh. There is no delete endpoint.
- **Customers**: never deleted, only deactivated. Blank optional fields are
  stored as `null`. Duplicate names (ignoring case) return `409`.
- **Test definitions**: never deleted, only deactivated; `deactivatedAt` records
  when. The `code` is immutable after creation. Deactivated definitions cannot
  be used for new assignments (enforced from Phase 4).
- **Parameters**: at least one parameter is required and names must be unique
  within a definition (ignoring case).
  - `NUMERIC` parameters require `minValue` and `maxValue` with `min <= max`,
    accepting up to 6 decimal places (string or number).
  - `TEXT` parameters must not define `minValue` or `maxValue`.
  - Replacing a definition's parameters never changes existing assignments
    because each `SampleTest` keeps its own `parameterSnapshot`.
- **Activity logs**: every create/update above writes an `ActivityLog` row in
  the same transaction as the change, with before/after snapshots. Passwords and
  password hashes are never recorded. Actions:
  - `USER_CREATED`, `USER_UPDATED`
  - `CUSTOMER_CREATED`, `CUSTOMER_UPDATED`
  - `TEST_DEFINITION_CREATED`, `TEST_DEFINITION_UPDATED`,
    `TEST_DEFINITION_DEACTIVATED`, `TEST_DEFINITION_REACTIVATED`

### Samples and test assignment (Phase 4)

- **Registration** (`POST /api/samples`, LAB_STAFF only):
  - Allocates the next `LAB-YYYY-000001` code from `sample_code_counters`
    inside the same transaction. Codes are unique and not reused.
  - The customer must exist and be active.
  - `(customerId, customerSampleRef)` is unique when a reference is supplied;
    blank references are stored as `null`.
  - `collectionDate` and `receivedDate` are date-only (`YYYY-MM-DD`), stored as
    UTC midnight. Future dates (relative to UTC today) and
    `collectionDate > receivedDate` are rejected.
  - `quantity` must be positive with up to 3 decimal places. New samples start
    as `REGISTERED` with `version: 1`.
- **Visibility**:
  - ADMIN reads all samples.
  - LAB_STAFF reads only samples where they are the assigned staff member
    (`staffId = me`). Registering a sample auto-assigns the registering staff.
  - ANALYST reads only samples with at least one test assigned to them.
  - REVIEWER reads samples assigned to them (`reviewerId = me`) plus the
    unassigned pool (`reviewerId = null`); once ADMIN assigns a reviewer, other
    reviewers cannot see or review the sample.
  - Only LAB_STAFF can register or edit samples. Only ADMIN can assign sample
    staff/reviewer and assign tests/analysts (including retests).
- **Assignment** (`PATCH /api/samples/{id}/assignment`):
  - Body `{ version, staffId?, reviewerId? }` — staff must be an active
    `LAB_STAFF` user, reviewer an active `REVIEWER` user; `null` clears.
  - One lab staff and one reviewer per sample. Blocked after `APPROVED` /
    `REPORT_GENERATED`. Requires the current `version`.
  - Bulk `POST /api/samples/bulk-assignment` with `{ sampleIds, staffId?, reviewerId? }`
    applies the same change to each sample; final-state samples are returned in
    `skipped` with a reason. Audited as `SAMPLE_ASSIGNED`.
- **Editing** (`PATCH /api/samples/{id}`):
  - Allowed only while the sample is `REGISTERED`; afterwards returns
    `409 INVALID_TRANSITION`.
  - Requires the current `version`. A stale version returns
    `409 VERSION_CONFLICT` with `details.currentVersion`.
  - Any field can be edited, including customer and reference (uniqueness and
    active-customer rules still apply). Blank optional fields become `null`.
- **Test assignment** (`POST /api/samples/{id}/tests`):
  - Body: `{ version, tests: [{ testDefinitionId, analystId }] }` with at least
    one test and no duplicate test definitions in the request.
  - Allowed only while the sample is `REGISTERED` or `TESTS_ASSIGNED`.
  - Definitions must exist and be active. Analysts must exist, be active and
    hold the `ANALYST` role.
  - A test definition can be assigned as an active test only once; after a
    rejection, the same definition can be assigned again as a retest (see
    Phase 6).
  - Each assignment stores a frozen `parameterSnapshot` (name, unit, dataType,
    min/max, sortOrder) copied from the definition at assignment time; later
    edits to the definition never change existing assignments.
  - The derived sample status is set (`TESTS_ASSIGNED` for new samples),
    `version` increments, and all of this commits atomically with the audit log
    row.
- **Audit actions**: `SAMPLE_REGISTERED`, `SAMPLE_UPDATED`,
  `SAMPLE_TESTS_ASSIGNED` (entity type `SAMPLE`).

### Result entry and submission (Phase 5)

- **Endpoints**:
  - `GET /api/sample-tests` — paginated list, most recently updated first.
    ADMIN sees all; ANALYST sees tests assigned to them; LAB_STAFF sees tests on
    samples assigned to them; REVIEWER sees tests on their assigned samples plus
    unassigned ones. Filters: `search` (test/sample code or name), `status`,
    `sampleId`.
  - `GET /api/sample-tests/{id}` — includes the frozen snapshot, working
    `result` (or `null`) and all `revisions`. Same role scoping as the list;
    tests outside the viewer's scope return `404`.
  - `PUT /api/sample-tests/{id}/result` — save draft (ANALYST only, assigned).
  - `POST /api/sample-tests/{id}/submit` — submit draft (ANALYST only, assigned).
- **Draft result**:
  - Body: `{ version, observations?, values: [{ parameterName, value }] }`.
    `values` may be empty or partial for drafts.
  - Parameter names are matched to the test's frozen snapshot ignoring case and
    stored under the snapshot name. Unknown, duplicate or blank values are
    rejected with `400`.
  - `NUMERIC` values must be decimals with up to 6 decimal places (string or
    number). Values outside the snapshot `minValue`/`maxValue` are accepted and
    stored with `isOutOfSpec: true` for the reviewer; comparisons are exact to 6
    decimals.
  - `TEXT` values are trimmed, non-empty and at most 1000 characters;
    `isOutOfSpec` is always `false`.
  - Draft values are a working copy: each save replaces them atomically. The
    first save moves the test `ASSIGNED → DRAFT`; further saves are allowed
    while `DRAFT` (and `CORRECTION_REQUESTED`, used from Phase 6).
  - Requires the current test `version`; stale versions return
    `409 VERSION_CONFLICT` with `details.currentVersion`.
- **Submission**:
  - Body: `{ version }`. Allowed only while the test is `DRAFT`; a saved value
    is required for every snapshot parameter (missing ones are listed in
    `details.missing` with `400 VALIDATION_ERROR`).
  - Freezes observations and values into a new immutable `ResultRevision`
    (`revisionNumber` increments from 1), moves the test to `SUBMITTED`, sets
    `submittedAt` and increments the test `version`.
  - Submitted tests can no longer be edited or resubmitted until review
    (Phase 6).
- **Derived sample status** (pure rule, applied after every draft/submit and
  audited as `SAMPLE_STATUS_CHANGED` when it changes):
  - all tests `APPROVED` → `APPROVED`
  - all tests `SUBMITTED`/`APPROVED` → `UNDER_REVIEW`
  - any test `DRAFT`/`SUBMITTED`/`CORRECTION_REQUESTED`/`APPROVED` →
    `IN_TESTING`
  - otherwise (`ASSIGNED`/`REJECTED` only) → `TESTS_ASSIGNED`
  - no tests → `REGISTERED`
- **Audit actions**: `RESULT_DRAFT_SAVED`, `RESULT_SUBMITTED` (entity type
  `SAMPLE_TEST`, entity id = test id), `SAMPLE_STATUS_CHANGED` (entity type
  `SAMPLE`). Result changes for the same sample are serialised with a row lock
  on the sample so the derived status is never computed from stale test data.

### Technical review and retest (Phase 6)

- **Review endpoint**: `POST /api/sample-tests/{id}/review`, `REVIEWER` only.
  - Body: `{ version, decision: "APPROVED" | "REJECTED" | "CORRECTION_REQUESTED", comment? }`.
  - A non-blank `comment` is required for `REJECTED` and
    `CORRECTION_REQUESTED`; for `APPROVED` it is optional and stored as `null`
    when blank.
  - Only a `SUBMITTED` test can be reviewed, and the decision applies to its
    latest `ResultRevision`. A check prevents a user from reviewing their own
    submission.
  - Each revision is decided at most once: the revision stores `decision`,
    `reviewerId`, `comment` and `decidedAt`. A second decision on the same
    revision is rejected (once the test has moved on, its status is no longer
    `SUBMITTED` → `409 INVALID_TRANSITION`; a concurrent double decision is
    stopped by the atomic claim / `decision: null` guard).
  - Requires the current test `version`; stale versions return
    `409 VERSION_CONFLICT` with `details.currentVersion`.
- **Decision outcomes**:
  - `APPROVED` → test `APPROVED`, `decidedAt` set.
  - `REJECTED` → test `REJECTED`; the analyst can no longer edit or resubmit
    it. The rejected test stays active until a retest supersedes it.
  - `CORRECTION_REQUESTED` → test `CORRECTION_REQUESTED`; the assigned analyst
    may edit the draft again (`PUT .../result` moves it back to `DRAFT`) and
    submit; each submission creates a new `ResultRevision`
    (`revisionNumber` 1, 2, …) while earlier revisions keep their frozen
    snapshot, decision, reviewer and comment.
- **Retest assignment** (`POST /api/samples/{id}/tests`, `ADMIN` only):
  - A definition that already has an active test can be requested again only
    when that active test is `REJECTED`; otherwise `409 CONFLICT`. The new
    test stores `supersedesId` pointing at the rejected test (unique →
    one-to-one supersession) and the rejected test gets `supersededAt` set.
  - New definitions (not currently active on the sample) still require the
    sample to be `REGISTERED` or `TESTS_ASSIGNED` (tests can’t be added after
    testing starts). A retest request is allowed while the sample is
    `TESTS_ASSIGNED`, `IN_TESTING` or `UNDER_REVIEW`.
  - A retest gets a fresh `parameterSnapshot` copied from the current
    definition and must pass the same active-definition / active-`ANALYST`
    checks.
- **Derived sample status ignores superseded tests**: only active tests
  (`supersededAt = null`) count. So a rejected-only sample becomes
  `TESTS_ASSIGNED` (ready for a retest); once the retest is submitted while
  another test is approved, the sample is `UNDER_REVIEW`; when all active tests
  are approved it becomes `APPROVED`, even though the superseded rejected test
  remains on record.
- **Audit actions**:
  - `RESULT_APPROVED`, `RESULT_REJECTED`, `CORRECTION_REQUESTED` (entity
    `SAMPLE_TEST`)
  - `RETEST_ASSIGNED` (entity `SAMPLE_TEST`, entity id = new retest id, after
    includes `supersedesId`; before includes the superseded test)
  - `SAMPLE_TESTS_ASSIGNED` (entity `SAMPLE`, includes `supersedesId` on
    retests)
  - `SAMPLE_STATUS_CHANGED` (entity `SAMPLE`) whenever a review changes the
    derived sample status.

### Role matrix (current)

| Capability | ADMIN | LAB_STAFF | ANALYST | REVIEWER |
| --- | --- | --- | --- | --- |
| Read customers, test definitions | Yes | Yes | Yes | Yes |
| Create/update customers | Yes | Yes | No | No |
| Manage users | Yes | No | No | No |
| Manage test definitions | Yes | No | No | No |
| View activity logs | Yes | No | No | No |
| Register/edit samples | No | Yes | No | No |
| Assign sample staff/reviewer and tests/analysts | Yes | No | No | No |
| Read samples | All | Own assigned only | Samples with own tests only | Assigned + unassigned pool |
| List/read tests and results | All | Own samples only | Own assigned only | Assigned + unassigned pool |
| Save drafts and submit results | No | No | Own assigned only | No |
| Review results (approve/reject/request correction) | No | No | No | Assigned reviewer only (or any reviewer while unassigned) |
| Assign retests after rejection | Yes | No | No | No |

## Useful scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run API and web together |
| `npm run build` | Build API and web |
| `npm test` | API unit tests |
| `npm run test:e2e` | API end-to-end tests against MySQL (auth, users, customers, definitions, samples, assignment, results, reviews, retests, audit) |
| `npm run db:migrate` | Create/apply development migrations |
| `npm run db:deploy` | Apply committed migrations |
| `npm run db:seed` | Seed roles, users, customers and demo samples |
| `npm run db:studio` | Open Prisma Studio |

## Database conventions

- Sample codes use `LAB-YYYY-000001`, allocated from `sample_code_counters`
  inside the registration transaction. The code has a unique constraint.
- `(customerId, customerSampleRef)` is unique when a customer reference is supplied.
- Test parameters are snapshotted onto `SampleTest.parameterSnapshot` at
  assignment, freezing names, units and limits for historical results/reports.
- `ResultRevision` stores an immutable JSON snapshot per submission; review
  fields are added once by the review service.
- `ActivityLog` stores actor, action, entity type/id, before/after JSON and time.
- Foreign keys are restrictive; laboratory records are never cascade-deleted.
- Definitions and users are deactivated rather than deleted.

## Assumptions

1. **Roles are fixed** (ADMIN, LAB_STAFF, ANALYST, REVIEWER) and permissions are
   enforced in code by role. There are no per-user permission overrides.
2. **ADMIN is administrative**, matching the role table: users, test definitions
   and activity logs. ADMIN does not register samples, enter results or review.
3. **Dates** (`collectionDate`, `receivedDate`) are date-only values stored as UTC
   midnight. "No future dates" is evaluated against the server's UTC date.
4. **One working `TestResult` per `SampleTest`.** Draft edits update it. Every
   submission freezes its values into a numbered `ResultRevision`; a correction
   creates the next revision after new draft work.
5. **Supersession is one-to-one.** A retest points at the rejected test and the
   rejected test records `supersededAt`; only non-superseded tests drive sample
   status and report eligibility. A retest uses the same test definition.
6. **Status is derived, never supplied.** Every mutation recalculates the parent
   sample status inside the same transaction. Once testing has started, the
   sample never moves backwards to `REGISTERED` or `TESTS_ASSIGNED`.
7. **Tests may be assigned only before testing starts** (REGISTERED /
   TESTS_ASSIGNED). Retests are the exception for rejected tests. Reports are
   generated only for `APPROVED` samples and move them to `REPORT_GENERATED`.
8. **Review is restricted to REVIEWER.** The submitter can never review their own
   test, even if they hold another role. Reject and correction decisions require
   a comment.
9. **Read-only once submitted.** Submitted/approved results and their revision
   snapshots cannot be edited, and attachments cannot be changed after submission.
10. **Attachments** are stored on local disk behind a storage interface, using
    random names. Type is verified from file content, not just the extension.
    Downloads are served only by an authorised API endpoint.
11. **Reports** are generated server-side with pdfmake. Re-generation is allowed
    and creates a new report version; the sample remains `REPORT_GENERATED`.
12. **Authentication**: access tokens are short-lived (15 min) and sent as Bearer
    tokens; refresh tokens rotate and live in an httpOnly, SameSite=Lax cookie.
    Access tokens are kept in memory on the client, not `localStorage`.
13. **Pagination** is server-side with `page`/`pageSize` (default 20, maximum 100);
    filters are represented in the web URL query string.
14. **Environment**: the included portable MySQL helper is the only supported
    local database setup; no Docker service is required.
#LMS