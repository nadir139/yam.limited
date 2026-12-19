# YAM — Maritime Intelligence Platform
## Knowledge Base · Session Log · Development Roadmap

> Last updated: 9 December 2026 (sections 50–63)  
> Primary repo: `nadir139/yam.limited` (deployed by Vercel from `main`; GitHub Pages is being retired -- see section 12)  
> Live URL: `yam.limited`  
> App URL: `yam.limited/app/dashboard`  
> Supabase project: `xgpdfefxarllgykjbppn` -- provisioned and live (see section 12)

---

## 1. What This Is

YAM is a **maritime intelligence platform** — not a project management tool. The distinction is critical.

A PM tool tracks tasks. YAM maintains a **world model of the vessel's reality**: every survey finding, change order, owner approval, and document is a typed object linked to other objects. The system propagates state changes automatically. Stakeholders get what they need to decide, not a status update.

The two intellectual frameworks underpinning the architecture:

### Jack Dorsey / Block framework
> *"We are not the first to try to move beyond traditional hierarchy. What they lacked was a technology capable of actually performing the coordination functions that hierarchy exists to provide. AI is that technology."*

Applied to YAM:
- **World model** = the live, continuously updated state of the project (Supabase as the event-sourced store)
- **Honest signal** = survey findings and NCRs (a frame is either to spec or it isn't — these are facts)
- **Intelligence layer** = cascade rules that propagate state changes without human relay (NCR → CO → OwnerApproval triggered automatically)
- **Capabilities** = the 10 atomic object types (Vessel, Project, WorkPackage, etc.) — not products, building blocks
- **Interfaces** = role-based dashboards (Owner, Owner's Rep, Yard PM, Class Surveyor, Captain)
- **No middle management** = the world model routes context to each stakeholder. The Owner's Rep focuses on edge decisions only.

### Palantir Foundry framework
- **Ontology-first** = the 10 object types ARE the schema of reality, everything else derives from them
- **Actions on objects** = not forms, typed operations (`RaiseDefectRecord`, `ApproveChangeOrder`, `CloseNCR`) with preconditions and cascade effects
- **Workshops** = each role gets a composed view built from the same objects, not a separate system
- **The cascade** = one defect → 8 object state changes, automatically, traceably

---

## 2. Current System Architecture

```
yam.limited/              ← public marketing site
yam.limited/ontology      ← public domain credibility artifact (Palantir pitch)
yam.limited/login         ← Supabase magic link auth + role selector
yam.limited/app/*         ← authenticated world model (all routes below)
```

### App routes
| Route | Page | Purpose |
|-------|------|---------|
| `/app/dashboard` | Dashboard | World model overview — stats, Needs Attention, Recent Activity, phase timeline |
| `/app/project` | ProjectOverview | Vessel + project detail, quick-link counts |
| `/app/work-packages` | WorkPackageList | Survey scope, filterable by discipline/status |
| `/app/work-packages/:id` | WorkPackageDetail | WP detail + linked inspections/defects/documents + parts |
| `/app/schedule` | SchedulePage | Gantt: forecast vs plan vs baseline, critical path, drag to reschedule |
| `/app/parts` | PartsPage | The asset's parts tree (by system or by space) and each part's record, connections and drawings |
| `/app/parts/import` | PartsImportPage | Read a manual and drawings into a reviewable proposal of parts, spaces and connections |
| `/app/inspections` | InspectionList | Survey events, inspector role, result badges |
| `/app/defects` | DefectList | NCR tracker with severity/status, table+card toggle |
| `/app/defects/:id` | DefectDetail | Full NCR + cascade chain visualization |
| `/app/change-orders` | ChangeOrderList | CO cards with cost/schedule delta |
| `/app/approvals` | ApprovalQueue | Owner approval queue with Approve/Reject dialogs |
| `/app/documents` | DocumentLibrary | Linked document store |
| `/app/team` | TeamView | Stakeholder roles + permissions |

### Tech stack
- **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS v3
- **UI components**: shadcn/ui (full set — all Radix primitives)
- **Data**: Supabase (PostgreSQL + Realtime + Storage + Auth)
- **Write path**: all mutations go through **Actions** — `SECURITY DEFINER`
  Postgres functions called via `supabase.rpc()`. The client holds no
  INSERT/UPDATE/DELETE grant on any table, so Actions are not the preferred
  write path, they are the only one. See §13.
- **State**: React Query (@tanstack/react-query) for server state
- **Auth**: Supabase magic link (OTP) — role stored in localStorage by email key
- **Deployment**: GitHub Pages (auto-deploy on push to `main`); Vercel builds the
  same repo but serves preview URLs only
- **Design tokens**: Deep navy primary (`hsl(215 50% 23%)`), teal accent (`hsl(185 60% 40%)`)

### Key source files
```
src/
  lib/
    types.ts          ← ALL TypeScript types (the ontology in code)
    db.ts             ← reads via PostgREST; writes via rpc() to Actions
    query-hooks.ts    ← React Query hooks wrapping db.ts
    supabase.ts       ← Supabase client + `isSupabaseConfigured` guard
  contexts/
    AuthContext.tsx   ← Supabase auth context (magic link)
  components/
    layout/
      AppShell.tsx    ← Desktop/mobile shell (JS-based responsive, not Tailwind)
      Sidebar.tsx     ← Navy sidebar, live badge counts from query hooks
      Topbar.tsx      ← Project name, phase badge, theme toggle
  pages/
    auth/Login.tsx    ← Email + role selector → magic link flow
    dashboard/        ← World model overview
    [all other pages as above]
```

---

## 3. The 10 Object Types (The Ontology)

> ⚠️ **Superseded — historical.** This was the design sketch. The built system
> has **nine** object types, and they live in `ontology_object_types` (migration
> 009), which is the only authoritative list. The differences: `SystemComponent`
> was never built; `Subcontractor` became `Stakeholder` over `project_members`;
> `WorldModelEvent` is the audit log rather than an object type in the registry.
> Read the registry, or §14–15, before quoting anything below.

| Object | Key Fields | Links To |
|--------|-----------|----------|
| **Vessel** | hullId, flagState, classNotation, LOA, GT | Project, SystemComponent |
| **Project** | phase, budgetLocked, plannedDelivery, classSociety | Vessel, WorkPackage, ChangeOrder |
| **WorkPackage** | discipline, status, plannedHours, plannedCost, isClassItem | Project, Subcontractor, InspectionEvent |
| **ChangeOrder** | triggerType, costDelta, scheduleDelta, approvalStatus | Project, DefectRecord, OwnerApproval |
| **InspectionEvent** | inspectorRole, result, isClassInspection | WorkPackage, DefectRecord, OwnerApproval |
| **DefectRecord** | severity, status, rootCause, disposition, costImpact | InspectionEvent, ChangeOrder, SystemComponent |
| **OwnerApproval** | tier (1/2/3), status, deadline, costAmount | ChangeOrder, InspectionEvent, Project |
| **SystemComponent** | equipmentClass, maker, serial, installFrame | Vessel, WorkPackage, DefectRecord |
| **Document** | docType, revision, status, linkedObjectType/Id | WorkPackage, OwnerApproval |
| **WorldModelEvent** | eventType, objectType, before/afterState, cascadeFromEventId | All objects (append-only audit log) |

### Approval tiers
- **Tier 1**: < €10,000 — quick sign-off
- **Tier 2**: €10,000–€50,000 — owner rep + owner
- **Tier 3**: > €50,000 — full owner decision

---

## 4. The Change Order Cascade (Core Intelligence Insight)

> ⚠️ **Superseded — historical.** The eight-step chain below was an aspiration,
> written against a demo vessel (`M/Y TESSERA`, `NCR-2026-047`) that does not
> exist in any database. What is actually built cascades **three** objects —
> Defect → Change Order → Owner Approval — gated on
> `severity in ('HIGH','CRITICAL') and coalesce(cost_impact, 0) > 0`. See §13
> and the `/ontology` Cascade tab, which quotes the live rule. The pitch below
> is still the right pitch; do not quote its object IDs as if they were real.

The single most important demo moment. One finding triggers 8 connected object state changes automatically.

```
[Survey Finding — Day 1]
Frame corrosion at stations 47–49, portside bilge
           ↓
1. DefectRecord (NCR-2026-047)        NEW → OPEN
2. InspectionEvent (INSP-HULL-003)    PASS → CONDITIONAL_PASS  
3. WorkPackage (WP-STRUCT-002)        SCOPED → EXPANDED (+78h, material order)
4. WorkPackage (WP-COAT-001)          SCHEDULED → ON_HOLD (blocked by steel)
5. ChangeOrder (CO-2026-009)          — → CREATED (+€47,200, +12 days)
6. Project (PROJ-TESSERA-2026)        ON_SCHEDULE → DELAYED (delivery +12d)
7. OwnerApproval (APPR-2026-031)      — → PENDING (Tier 2, decision in 48h)
8. Subcontractor (Marintek Acciaio)   MOBILIZED → SCHEDULE_REVISED
```

**What to say in the Pendennis/Damen demo:**
> "Standard MES systems capture task completion. This system captures object state. When that NCR is raised, the system already knows coating is blocked, the owner needs to decide in 48 hours, and the delivery date has moved — without anyone sending a single email."

---

## 5. Project ZERO — Live Test Project

| Field | Value |
|-------|-------|
| Vessel name | Project ZERO |
| Type | Sailing Yacht Ketch |
| LOA | 55.0m |
| Beam | 10.2m |
| Draft | 4.8m |
| Flag | Cayman Islands |
| Class | RINA |
| Year built | 2008 |
| Builder | Perini Navi |
| Project type | 5-Year Survey 2026 |
| Yard | Pendennis Shipyard, Falmouth |
| Planned start | 01 May 2026 |
| Planned delivery | 15 August 2026 |
| Budget | €1,850,000 + €185,000 contingency |
| Current phase | Pre-Survey |

### Supabase fixed UUIDs (seed data)
```
vessel:   a1b2c3d4-0001-0000-0000-000000000001
project:  a1b2c3d4-0002-0000-0000-000000000001
```
See `supabase-seed.sql` for all object UUIDs.

---

## 6. Auth Flow

1. User visits `yam.limited/login`
2. Enters email + selects role (Owner's Rep, Owner, Captain, Yard PM, Class Surveyor)
3. Clicks "Send Magic Link" → Supabase sends OTP email
4. User clicks link → redirected to `/app/dashboard`
5. Role stored in `localStorage` keyed by email (`yam_role_{email}`)
6. Supabase session persists across refreshes

**To add a new stakeholder**: Give them the URL and tell them to sign in with their email + correct role.

---

## 7. Supabase Schema Notes

- All tables have RLS enabled
- Current policy: `auth_all` — any authenticated user can read/write all tables
- This is phase 1 — intentionally open for demo
- Phase 2 will add per-role, per-project RLS (project_members table ready)
- World model events table is append-only (no DELETE policy)
- SQL files in repo root:
  - `supabase-schema.sql` — full schema (run first on new Supabase project)
  - `supabase-migration-001-permissions.sql` — open RLS policies
  - `supabase-seed.sql` — Project ZERO seed data

---

## 8. Growth Strategy Context

YAM positions at the intersection no one occupies:
- Shipyard-floor operational knowledge (change orders, QC, yard management)
- Owner-side representation (knows what armators actually need)
- Coding + data modeling (can prototype, not just describe)
- European base (Fincantieri, Leonardo, NATO/EU programs)

### Target clients (priority order)
1. **Fincantieri Ingenium** — Italian, accessible, digital twin / MES validation
2. **Capgemini Engineering** — day-rate SME subcontracting (fastest revenue)
3. **Palantir** — after Foundry certification + published domain artifact
4. **EU/NATO programs** — EDF, Horizon Europe subcontracting (slow but large)

### The pitch to Pendennis / Damen
YAM is not selling software — it's demonstrating what a domain-expert-led intelligence system looks like. The app is proof. The ontology page is the explainer. The cascade demo is the moment that lands.

---

## 9. Completed Work (Session Log)

### Session 5 — Actions Layer + Intelligence Layer
- **Auth callback fixed**: Added `/auth/callback` route + `vercel.json` SPA rewrites — magic link now lands correctly in the app
- **RaiseDefectForm** (`src/components/actions/RaiseDefectForm.tsx`):
  - Modal form with full NCR fields
  - Cascade preview: shows warning when HIGH/CRITICAL + cost impact → "will auto-create CO + Approval"
  - On save: creates DefectRecord, evaluates cascade rules, auto-creates ChangeOrder + OwnerApproval if triggered
  - Result screen shows the full cascade chain (NCR → CO → Approval) with real data
  - Wired into DefectList toolbar and WorkPackageDetail defects tab
- **DefectDetail status actions**:
  - "Mark In Progress" button (OPEN → IN_PROGRESS)
  - "Close NCR" button with dialog + closure notes (→ CLOSED, sets closed_date)
- **Dashboard Advance Phase button**:
  - 3 gate checks: no critical NCRs, no Tier-2+ pending approvals, no WPs on hold
  - Button shows locked state when gates fail; unlocked when all pass
  - Advances project.phase in DB, logs WorldModelEvent
- **Supabase Realtime** (`src/hooks/useRealtimeSync.ts`):
  - Subscribes to postgres_changes on 6 tables
  - Invalidates React Query cache on any remote change
  - All browser sessions see live badge updates without polling
  - Wired into AppShell — active whenever user is authenticated
- **db.ts additions**: `createApproval`, `updateChangeOrder`, `updateProject`, `nextNumber` (sequential NCR/CO/APPR numbering)
- **query-hooks.ts additions**: `useCreateDefectWithCascade` (full cascade in one mutation), `useAdvancePhase`

### Session 1 — Strategy
- Full Yam.Limited growth strategy document (Naval Domain Expert → Defense/Maritime Tech)
- Tier 1/2 service lines, approach strategies for Palantir/Fincantieri/Leonardo
- Pitch templates and collaboration models

### Session 2 — Ontology Page
- Built `yam.limited/ontology` — interactive naval refit ontology
- 10 entity type cards with expand/collapse TypeScript interface blocks
- 6-phase refit lifecycle with M/Y TESSERA demo project
- Change Order Cascade visualization (trigger → 8 state changes)
- Committed and deployed

### Session 3 — App Build
- Scaffolded `yam-app` (Vite + React + TypeScript + Tailwind + Supabase)
- Built complete app: all 13 pages, AppShell, Sidebar, Topbar
- Intelligence layer (cascade rules, blocking detection)
- Project ZERO mock seed data
- Supabase schema SQL (10 tables + RLS)

### Session 4 — Integration
- Merged `yam-app` into `yam.limited` (one codebase, one deployment)
- Added `RefitIntelligence` section to marketing homepage
- DigitalLogbook kept separate (external `digital-logbook.com`)
- Fixed sidebar (inline style was overriding `md:block`)
- Wired Supabase magic link auth
- Replaced all mock data with live Supabase queries
- Schema + seed SQL deployed to Supabase
- App live at `yam.limited/app/dashboard`

---

## 10. Active To-Do List (Next Session)

### Immediate
- [ ] **Enter real Project ZERO data** — replace seed data with actual survey scope from real documents
- [ ] **InspectionList action** — "Record Inspection Result" form (set result to PASS/FAIL/CONDITIONAL_PASS)

### Document management
- [ ] **File upload** — wire Supabase Storage for actual PDF/image uploads (currently UI placeholder only)
- [ ] **Document link to object** — ensure every uploaded doc is linked to its NCR/CO/WP

### Multi-stakeholder
- [ ] **Role-based view restrictions** — Owner sees only Dashboard + Approvals + Documents
- [ ] **Invite flow** — Owner's Rep adds stakeholder by email, creates project_member record
- [ ] **Per-role RLS** — `supabase-migration-002-role-rls.sql`

### Demo preparation (Pendennis / Damen)
- [ ] **Demo script** — 10-min walkthrough: login → dashboard → raise NCR → cascade fires → approve in queue → phase advances
- [ ] **Export report** — "Survey Status Report" PDF (RINA/BV/Lloyd's format)
- [ ] **Mobile test** — sidebar drawer on iPad

### Phase 2 features (after demo)
- [ ] **Claude API integration** — NCR root cause suggestion, CO scope drafting, risk summary
- [ ] **Multi-project support** — project selector in Topbar
- [ ] **Notification system** — email when OwnerApproval created (Supabase Edge Function → Resend)

---

## 11. Key Technical Decisions & Rationale

| Decision | Rationale |
|----------|-----------|
| One codebase (yam.limited) not two apps | Single deployment, consistent auth, no CORS, easier demo |
| Mock data kept as fallback | Allows offline dev + demonstrates data shape clearly |
| Magic link auth (no password) | Right security model for multi-stakeholder maritime context. Yard PMs don't want passwords |
| Open RLS in phase 1 | Unblocks demo. Per-role enforcement added after shape is proven |
| Event-sourced world_model_events | Full audit trail — required for class society compliance |
| JS-based responsive sidebar | Tailwind `md:block` was overridden by inline style in production build — pure JS is reliable |
| React Query for all data | Handles caching, background refetch, optimistic updates. No Redux needed |
| snake_case types match Supabase | Zero transformation layer — DB columns map directly to TypeScript fields |

---

## 12. Credentials & Config

| Item | Value |
|------|-------|
| Supabase project | `yam-limited` — ref `xgpdfefxarllgykjbppn`, region `eu-central-1` |
| Supabase URL | `https://xgpdfefxarllgykjbppn.supabase.co` |
| Production host | **GitHub Pages** via `.github/workflows/deploy.yml` |
| Custom domain | `yam.limited`, from the `CNAME` file copied into `dist/` |
| Vercel project | `project-0` — builds the same repo, **preview URLs only, no custom domain** |
| GitHub repo | `nadir139/yam.limited` |
| Dev branch convention | `claude/[description]-[hash]` |
| Deploy branch | `main` |

> ⚠️ **History:** the project `ihippazqdkwssxnfzlwx` named by earlier revisions of
> this file never existed on the account, and its anon key was never set as a CI
> secret — so *every* production build from the Supabase cutover (`5cdfbc0`) until
> `eecb204` shipped without credentials and white-screened, because `createClient`
> throws on a missing URL. The client now degrades gracefully instead.
>
> **`yam-limited` (`xgpdfefxarllgykjbppn`) replaces it**, provisioned July 2026 with
> the full schema, all four migrations, the `project-documents` storage bucket, and
> `supabase-seed-v2.sql` loaded (1 vessel, 1 project, 24 work packages, 15
> inspections, 8 NCRs, 4 change orders, 3 approvals, 12 documents, 8 members, 15
> world-model events). `/app/*` needs `VITE_SUPABASE_URL` and
> `VITE_SUPABASE_ANON_KEY` set as **GitHub Actions secrets** — Vite inlines them at
> build time, so a local `.env` does not affect the deployed bundle.

> ⚠️ **RLS is deliberately permissive.** Migration 001 replaced the per-role
> policies with `auth_all` (`USING (true)`) on every table, so *any* authenticated
> user can read and write everything. Combined with unrestricted magic-link
> sign-up, anyone who can receive email can sign in and edit the demo data. This is
> the documented "phase 2 deferred" state, and it is required for the demo to work
> at all — the seeded `project_members` rows carry synthetic UUIDs that never match
> a real `auth.uid()`, so a membership-scoped policy would show an empty app.
> Restricting sign-up (allowlist) is the prerequisite for tightening this.

> ⚠️ Both GitHub Pages and Vercel build this repo on every push to `main`. Only
> Pages serves the custom domain — Vercel needs its own env vars if it is ever
> promoted to production.

---

*This file is the single source of truth for the YAM development context. Update it at the end of each session.*

---

## 13. The Actions Layer (added July 2026)

### Why

Until this change, `authenticated` held **33 direct INSERT/UPDATE/DELETE grants**
across the public schema. Any signed-in user could mutate any row straight from
the browser, and Workspace sign-up is unrestricted. Two consequences:

1. **Cascade rules were advisory.** The NCR → CO → Approval chain was
   orchestrated as ~8 sequential writes from `query-hooks.ts`, with no
   transaction around them. A failure at step 5 left a change order with no
   approval, pointing at a defect whose status was never updated.
2. **Provenance was forgeable.** `world_model_events` was written by the client,
   with `triggered_by` supplied by the caller. A client could stamp any actor,
   or skip the event entirely. Provenance you can forge is not provenance.

### What replaced it

Every mutation is now an **Action**: a `SECURITY DEFINER` Postgres function
called via `supabase.rpc()`. Migration 008 revokes all direct write grants, so
Actions are the only way to change anything. `SELECT` is retained — reads still
go through PostgREST under the existing RLS policies.

| Action | Cascades |
|---|---|
| `action_raise_defect` | → Change Order → Owner Approval (when HIGH/CRITICAL with cost impact) |
| `action_decide_approval` | → Change Order status |
| `action_update_defect_status` | — |
| `action_record_inspection_result` | recomputes `defect_count` |
| `action_advance_project_phase` | — |
| `action_register_document` | — |

Properties this buys:

- **Atomicity.** Each Action is one transaction. Half-built cascades are now impossible.
- **Unforgeable actor.** `triggered_by` comes from `auth.uid()`; the display name
  is resolved from `project_members` by JWT email. Neither is client-supplied.
- **Mandatory audit trail.** The `world_model_events` row is written in the same
  transaction as the mutation, so a write cannot exist without its event.
- **Agent-ready.** An agent given execute rights on these functions is safe by
  construction — there is no other write path for it to misuse.

Two behaviours changed as a side effect, both fixes:
- Approving an approval now moves its Change Order to APPROVED. Previously the CO
  stayed stuck in PENDING_APPROVAL forever.
- Approvals can only be decided once; closed NCRs cannot be reopened.

### Deleted

`src/lib/intelligence.ts` and `src/lib/actions.ts` are gone. The cascade rules
they held now live in the database, which is where they are enforced. Keeping a
second TypeScript copy that nothing called was a live risk of the two drifting —
particularly the approval tier thresholds, now solely in
`approval_tier_for_cost()`.

### The ontology registry

Migration 009 adds `ontology_object_types`, `ontology_links` and
`ontology_actions` — the object model as data the system can read about itself.
`ontology_actions` doubles as an agent tool manifest: name, description,
parameter schema, and which object types each Action cascades to. Verified
against `information_schema` so the registry cannot silently drift from the
functions it describes.

These tables are **descriptive, not authoritative** — the real tables and the
real Actions are the system; this describes them.

### The registry now drives the public page

Migration 010 opens the three `ontology_*` tables to `anon` so `/ontology` can
render from them. It also closes a gap 008 left: those tables were created in
009, *after* the write lockdown, so they had picked up Supabase's default
`grant all`. Nothing was exploitable — RLS was on with SELECT-only policies —
but the registry is what the agent builds its tool manifest from, and it should
not have been one permissive policy away from editable. 010 revokes the writes.

---

## 14. The Agent (added July 2026)

`supabase/functions/agent/index.ts`, surfaced at `/app/agent`.

### The design decision that matters

The function creates its Supabase client from **the caller's JWT**, not the
service-role key:

```ts
const supabase = createClient(supabaseUrl, anonKey, {
  global: { headers: { Authorization: authHeader } },
})
```

Everything follows from that one line. The agent inherits exactly the signed-in
user's permissions — no more. It cannot write directly to a table, because §13
revoked those grants from `authenticated` and the agent *is* `authenticated`.
When it calls an Action, `auth.uid()` inside that function resolves to the human,
so `world_model_events` records them as the actor, not "the agent". There is no
second write path for it to reach for, and no privilege for it to escalate to.

If someone ever swaps in `SUPABASE_SERVICE_ROLE_KEY` to "fix" a permissions
error, all of that is gone at once: RLS off, write guard off, provenance
meaningless. That is the single change to never make to this file.

### Tools are generated, not hardcoded

On each request the function reads `ontology_object_types`, `ontology_links` and
`ontology_actions`, then builds:

- `list_objects` / `get_object` — table names come from the registry, never from
  the model, so a hallucinated table name resolves to nothing rather than to a
  query
- `get_event_history` — the append-only log, so the agent can explain *why*
  something is in the state it is in
- one tool per `ontology_actions` row where `is_agent_usable` — JSON Schema
  derived from the `parameters` JSONB, description carrying the cascade note

Adding an Action in SQL and registering it makes it available to the agent
without touching TypeScript. The registry is the tool manifest.

### Loop shape

Manual agentic loop, `MAX_TURNS = 8`. Two details that are easy to get wrong:

- the **entire** `response.content` array is pushed back as the assistant turn,
  not just the text — thinking blocks must be replayed verbatim or the next
  request is rejected
- all parallel `tool_result` blocks go into **one** user message; splitting them
  teaches the model to stop parallelising

Model is `claude-opus-5` with adaptive thinking, `output_config.effort: "high"`,
and server-side fallbacks enabled so a refusal is re-routed rather than returned.

### Configuration

`ANTHROPIC_API_KEY` must be set under *Project Settings → Edge Functions →
Secrets*. Without it the function returns
`{ error: "The agent is not configured on this project." }` with HTTP 500 — it
fails closed and says so, rather than degrading silently.

### Conversation memory (added after first testing)

The first build sent no history: every request started from an empty message
list. In testing this was fatal, not cosmetic. Across five turns the agent
re-asked for the same severity, cost and location three times, took **zero**
Actions, and finally replied that the NCRs "don't exist yet… I'd have to invent
the substance of them" — one message after being given every detail. It was
also the hidden cause of the verbosity, since each answer had to re-establish
the whole project from scratch.

The console now sends the prior turns (12 max, 4000 chars each, error bubbles
dropped) and `sanitizeHistory` coerces them into alternating roles. The history
is client-supplied, so it is not trusted as a record of what happened — only as
context the user chose to re-send. That is the same trust level as the prompt,
and every tool remains bounded by the caller's own permissions, so a forged
history grants nothing. It is bounded for cost, not for safety.

### Object links and the cascade chain

`ObjectIndex` collects every row the agent reads, keyed by its human number
(`NCR-2026-001` → `{type, id, label}`), and the response carries it as `index`.
The console linkifies any of those numbers appearing in the reply, so the agent
writing "NCR-2026-001" produces a clickable chip into the record. Derived from
tool results rather than asked of the model, so a link can never point at
something that does not exist.

`changed` carries what an Action touched, in order: its own target first, then
whatever the cascade produced. The console draws that as connected nodes.
Prose describing that recording one thing created two others is exactly the
part a reader skims — the whole argument for a world model over a task list
should not be buried in a paragraph.

### What this does not yet do

- No streaming. The console waits for the complete response.
- No cost or rate limiting per user.
- No Action creates a work package, or re-links an existing defect onto one.
  Both were asked for in testing and both hit a wall.

---

## 15. The /ontology page (rewritten July 2026)

### What was wrong with it

The page was a hardcoded array, and it had drifted badly. It documented ten
"entity types" including `SystemComponent` and `DocumentRevision`, which were
never built, and walked through a cascade on `M/Y TESSERA` / `NCR-2026-047` —
a vessel and a defect that do not exist. The public claim and the running
system had nothing to do with each other.

### What it does now

Reads `ontology_object_types`, `ontology_links` and `ontology_actions` at page
load and renders from them. Three tabs:

- **Object Graph** — an SVG of the nine types and eleven links. Hovering isolates
  a node's edges; clicking pins it and fills a detail panel with its links in
  both directions and the Actions that target it.
- **Actions** — all six, with their real parameter schemas expanded from the
  registry's `parameters` JSONB, and which object types each one cascades to.
- **Cascade** — the gate condition quoted from `action_raise_defect`
  (`severity in ('HIGH','CRITICAL') and coalesce(cost_impact, 0) > 0`) and the
  tier thresholds from `approval_tier_for_cost()`.

The counts in the hero are `types.length` / `links.length` / `actions.length`,
so the page cannot advertise a number the database does not agree with.

### The fallback

`FALLBACK_ONTOLOGY` in `src/lib/ontology.ts` mirrors migration 009. It is used
when Supabase is unconfigured, unreachable, or returns a partial result — a
marketing page must never render empty. It is a fallback, not a source of
truth; when it and the database disagree the database is right and this is
stale. Update it if 009's seed data changes.

### Graph layout

Node positions are hand-placed in `LAYOUT`, not force-simulated. Nine nodes is
few enough that a deliberate composition beats a solver, and fixed positions do
not jitter between renders. The arrangement is load-bearing: the structural
spine runs down the left, and the cascade turns the corner across the top
right. A type present in the registry but missing from `LAYOUT` is still drawn,
in a spare row, so the graph cannot silently under-report the model.

Edge labels are offset perpendicular to their line and anchored toward the side
they were pushed. Centring them on the line makes the halo that keeps them
readable erase the arrow underneath.

---

## 16. Planning the work (migration 011)

### The gap

The Actions layer could record what went wrong but not plan the work. You could
raise an NCR, record an inspection result and decide an approval — but nothing
created a work package, and nothing created an inspection. The job list could be
seeded and never grown, which made the system a defect tracker bolted to a fixed
scope rather than a model of the project. Testing the agent surfaced it twice in
one conversation: it was asked to create an HVAC work package and to re-file an
NCR under it, and had no tool for either.

### What 011 adds

| Action | Does |
| --- | --- |
| `action_create_work_package` | Adds scope. Starts DRAFT. |
| `action_update_work_package` | Progresses it, books actuals. |
| `action_schedule_inspection` | Books an attendance *before* it happens. |
| `action_link_defect_to_work_package` | Attaches an open NCR to the scope it hits. |

Registering them in `ontology_actions` is what makes them available to the
agent — no TypeScript change. The `/ontology` page picked them up for the same
reason.

### Two guards worth keeping

**A work package cannot go COMPLETE while open NCRs are linked to it**, and the
rejection names them (`Cannot complete WP-MECH-007: open NCRs against it
(NCR-2026-007)`). This is the clearest demonstration of why defects and scope
belong in one model: the database refuses a claim the project's own records
contradict, instead of leaving someone to notice later. The UI surfaces that
message verbatim rather than rewording it.

**A closed NCR cannot be re-linked.** A settled record may already have an
approval granted against it; re-filing it under different scope rewrites
history.

### Numbering

`WP-<ABBREV>-<seq>` / `INSP-<ABBREV>-<seq>`, sequence taken from the highest
suffix sharing the same *prefix* — not per discipline. The seed is not perfectly
consistent (WP-HULL-002 is a STRUCTURAL package), so numbering follows the
numbers that exist rather than the category they ought to belong to.
`discipline_abbrev()` holds the mapping; an inspection with no work package
falls back to `INSP-CLASS-` or `INSP-GEN-`.

### Partial updates

In `action_update_work_package` a null parameter means "leave this field alone",
so the Action can overwrite a value but never clear one. `actual_start` and
`actual_end` are filled from the status when the caller omits them: a package
that is ACTIVE started, one that is COMPLETE ended.

---

## 17. Object pages and recorded history (July 2026)

### The 404

`WorkPackageList` navigated to `/work-packages/${id}` — missing the `/app`
prefix — so every work package row fell through to NotFound. It was the only
occurrence of that mistake, but a second dead link existed alongside it:
`ChangeOrderList` linked to `/app/change-orders/:id`, a route that was never
registered. Both are fixed; `ChangeOrderDetail` is new.

### ObjectHistory

`src/components/ObjectHistory.tsx` renders the complete recorded history of one
object from `world_model_events`, oldest first, showing only the fields that
actually changed as `before → after` with the actor and timestamp. Events
carrying `cascade_from_event_id` are marked as consequences rather than
decisions.

`fetchObjectEvents` is deliberately unbounded, unlike `fetchEvents` (which caps
at 20 for the dashboard): an object's own page should show everything that ever
happened to it. Nothing here is a changelog someone maintains — every Action
writes its event in the same transaction as its mutation, so the history cannot
drift from what actually happened.

It is mounted on the work package, change order and NCR detail pages. Objects
created by the original seed have no events, and the empty state says so rather
than implying nothing happened.

### A type that was wrong

`WorldModelEvent` was missing `triggered_by_name`, which the table has and every
Action writes. The name is resolved from `project_members` at write time rather
than joined at read time, so history still reads correctly after someone leaves
the project.

---

## 18. The chat as the working surface (July 2026)

The agent console is intended to be where most work happens — the user says what
they want, the agent does it. Three things blocked that.

### The conversation was lost on every navigation

Clicking an object reference navigated away, and the console's turns lived only
in component state. Coming back gave a blank page with no way to resume: no
memory, no history, nothing to scroll. Turns are now persisted to
`sessionStorage` (`yam.agent.turns`) and restored on mount — per tab, cleared
when the tab closes, which matches the lifetime of a working conversation. A
**Clear conversation** control appears once there is something to clear.

The scroll-to-bottom effect skips its first run when a conversation was
restored, so returning to the page leaves you where the thread was rather than
yanking you to the end.

### Objects now open inside the chat

Clicking a reference toggles an inline panel under that turn instead of
navigating: key fields, and the actions that object supports —
approve/reject for an Owner Approval, a status select for an NCR or work
package. Several can be open at once, they close independently, and an
external-link icon still opens the full record for anyone who wants it.

Panels read from the lists React Query already holds, so opening one costs no
round trip and reflects changes made anywhere else in the app. `ChatObjectPanel`
is keyed by object type; a type it does not know renders its number and a link
rather than failing.

Inspections are the one case that needed a form rather than a control — result,
date and notes — so `InlineInspectionResult` expands in place instead of opening
the full dialog, which would have sent the user out of the chat. Notes are
required for anything other than a pass, enforced by the field itself. After a
FAIL or CONDITIONAL_PASS it offers to raise the NCR, through `RaiseDefectForm`;
that one is a dialog rather than a route change, so the conversation survives it.
Amending an already-recorded result is allowed, because
`action_record_inspection_result` allows it and every amendment lands in the
object's history.

### Markdown was rendering as literal asterisks

The agent writes `**bold**` and `- ` bullets and the console printed them raw.
`renderInline` handles exactly that subset, building React nodes — never
injected HTML, since the reply is model output.

---

## 19. Roles become permissions (migration 012)

### What "role" used to mean

Nothing. The user picked one at sign-in and it was stored in `localStorage`
under `yam_role_<email>`. No Action ever read it, and anyone could change their
own role from the browser console. The Actions layer made the write path
*auditable* but not *authorised*: it recorded who did something, never whether
they were allowed to.

### What it means now

`current_actor_role()` resolves the role from `project_members` by the verified
JWT email. `action_permissions(action_key, role)` holds the matrix as data, and
every Action begins with `perform require_permission('<its own name>')`.

The matrix is a table rather than a `CASE` statement so it can be read by the
`/ontology` page and the agent, and changed without a deploy. Reading it is
public; writing it is granted to nobody.

### The shape of the matrix

- **Anyone on the project can raise an NCR, upload a document, and post.**
  Reporting a problem is never gated. A system that makes bad news hard to file
  gets the bad news late, which is the failure this product exists to prevent.
- **Recording a survey result** is the class surveyor, yard QC and owner's rep.
- **Scope and money** — creating and updating work packages, re-linking NCRs —
  is the owner's rep, yard PM and naval architect. Not the captain, not
  subcontractors, not class.
- **Approvals** are the owner and the owner's rep, and `require_approval_authority`
  adds the rule the tiers always implied but never enforced: Tier 3 (over
  €50,000) is the owner's decision alone.
- **Advancing the project phase** is the owner's rep only.

### How the guard was applied

Ten functions each needed one line. Rather than re-emitting ten bodies by hand,
where a transcription slip would silently change behaviour, the migration reads
each definition from `pg_catalog` and inserts the call after its outer `begin`.
Verified first that every `action_*` function contains exactly one occurrence of
that marker, and afterwards that each contains exactly one guard. Re-creating
the function proves it still compiles. The block is idempotent — a second run
inserts nothing.

### ⚠️ Behaviour change

An authenticated user whose email is not in `project_members` can now call **no
Action at all**; they get `You are not a member of this project`. Reads are
unaffected, so they can still see everything — that is the pre-existing RLS
looseness recorded in §12, not something 012 introduced.

### The client

`AuthContext` resolves name and role from `project_members`; the sign-in screen
no longer asks for a role, because it was never the user's to choose.
`usePermissions()` exposes `can('action_x')`, used to hide controls a role
cannot use. That is courtesy, not security: every Action re-checks, and a client
that skips the check is refused by Postgres.

---

## 20. Conversation, and immutability (migration 013)

### TRUNCATE was open

Migration 008 revoked `INSERT`/`UPDATE`/`DELETE` from `anon` and
`authenticated` and missed `TRUNCATE`, which Supabase grants by default.
`TRUNCATE` **bypasses row-level security entirely** — a holder of the public
anon key could have emptied `defect_records` in one statement and no policy
would have been consulted. Closed, along with `TRIGGER` and `REFERENCES`, and
`ALTER DEFAULT PRIVILEGES` now stops new tables picking the grants back up —
which is exactly how 009's registry tables ended up writable.

Both roles now hold `SELECT` and nothing else, on all 15 tables. The check is in
the README; run it after any schema change.

### Messages

`messages` uses the same polymorphic link documents use, so a thread hangs off
the object it concerns. That is the whole point: "what did the yard say about
the chiller" is answerable because the conversation is attached to the chiller's
work package rather than filed in a room called `#general`.

Registered in `ontology_object_types` as MESSAGE, which means the agent's
`list_objects MESSAGE` and `get_object` tools are **generated, not written** —
the payoff from building the tool manifest off the registry. Conversation
therefore enters the world model rather than sitting beside it.

**Append-only by construction.** No Action edits or deletes a message, and
neither role holds `UPDATE` or `DELETE` on the table. A message is a statement
someone made at a time; unmaking it would make the record a worse witness than a
notebook. `action_post_message` is permitted to all seven roles — excluding
anyone would leave a hole exactly where the site knowledge lives.

### `kind`, and learning from side quests

`UNPLANNED_WORK` is the load-bearing one. The extra half-day someone spends
re-bedding a flange "while we were in there" is invisible in every system that
only tracks the plan, and it is precisely what you want to know before scoping
the next survey. Tagged, it collects on `/app/messages` under **Unplanned
work**, with the object it happened against, as a list you can read at the end
of a job.

The others: `DECISION` so the reason survives the person who took it,
`MEETING_NOTE`, `HANDOVER`, `NOTE`.

### The hook for meetings

`source` is `APP | MEETING | EMAIL`, and `meeting_ref` groups an import. A
transcript arrives as messages with `source = MEETING` sharing a ref, and lands
in the same thread as what people typed. The column and the read path exist; the
video integration does not.

### Where threads appear

Work package and change order detail pages (a Conversation tab), the NCR page (a
card), and `/app/messages` for the project channel plus the unplanned-work view.

---

## 21. More than one project (migration 014)

Until 014 the app was Project ZERO with the seams painted over. Two habits made
that structural rather than cosmetic.

### Every read policy was `USING (true)`

Any signed-in address could read every row of every project. With one demo
project that reads as a permissive demo; with a real second project on the same
database it is a data breach waiting for a second tenant. Reads are now
`USING (is_project_member(project_id))`, and `projects` and `vessels` get the
two special cases they need — `projects` keys on `id`, and a vessel is visible
through the project that refits it.

Verified by signing a second address in and counting: zero rows from every
domain table.

### The Actions guessed the project

Every creating Action resolved its project as `select id from projects order by
created_at limit 1` — "the first project that exists". Harmless with one.
Silently wrong with two: an NCR raised on the Sardinia property would have been
filed against the ketch, and nothing would have looked broken.

`resolve_project(p_explicit uuid)` replaces the guess. Given null it looks up
the caller's memberships, and **raises rather than picking** when there is more
than one. Refusing beats guessing here: a wrong project assignment is invisible
for weeks.

### Role was checked on the wrong project

Migration 012's guard was `require_permission('action_x')` — does the caller
hold a role permitting this *anywhere*. `require_permission_for_object` resolves
the object's own project first, so a YARD_PM on one project cannot act on
another project's objects.

### A DO block that silently did nothing

The first attempt at rewriting those guards looped over a 2-D array and sliced
it `pairs[i:i][1:3]`, which matches nothing in Postgres. The block ran, threw no
error, and changed not one function. It was caught only because the result was
verified afterwards — which is the entire argument for verifying afterwards. The
replacement is one explicit `rewrite_action_guard()` call per function, each
returning what it did.

### Still to do

`action_raise_defect`, `action_register_document` and
`action_advance_project_phase` still hardcode
`'a1b2c3d4-0002-0000-0000-000000000001'`. Each needs a `p_project_id` threaded
through `resolve_project()`, which changes its signature and therefore the
client and the registry with it. The client still hardcodes `PROJECT_ID` in
`src/lib/db.ts` (11 call sites) and has no project switcher.

---

## 22. The reason, and the correction (migration 015)

Reported from use, not found by review, and the most instructive bug in the
project so far.

Someone raised an NCR for a light in the master cabin, closed it, and typed
"forget about the light, it was the switch actually" into the closure notes box.
Asked about that NCR afterwards, the agent reported €30, one day, closed, no
comment — every word true of the row, and none of it true of the job.

### The note was never sent

`DefectDetail.tsx` collected `closeNotes` into React state; the mutate call
omitted it. `action_update_defect_status` had no notes parameter to send it to.
In a system whose entire claim is that nothing is lost, the single most
important fact about a closure was discarded at the browser — invisibly, because
the field looked like it worked. That text is gone. It was never written
anywhere; there was nothing to recover.

The note is now part of the Action, and **required** for `CLOSED` and
`DISPUTED` — the two transitions that end an argument. It is written to
`world_model_events.after_state.reason` *and* posted as a message on the NCR's
thread, so the agent picks it up with the rest of the record rather than only
when it thinks to read the audit log.

### The numbers could not be corrected

Even with the note, the figures were stuck. The cost and duration on an NCR are
an estimate made in its first five minutes; closing was terminal; €30 and one
day stayed €30 and one day forever. The project totals were built on guesses
nobody could correct, so the agent's only remaining move was to file a prose
note saying the record was wrong.

`action_amend_defect_impact` corrects cost, schedule, root cause and
description, **including on a closed NCR** — closing ends the status, not the
record. It is not an edit: the old values go into the event's `before_state`,
the reason is required, and the change is posted to the thread. What was first
believed stays recoverable alongside what turned out to be true, which is the
difference between an ontology and a spreadsheet.

Guards, all verified inside a rolled-back transaction: no reason → refused,
nothing to change → refused, negative cost → refused, close without a note →
refused.

### The agent could not see any of it

Both fixes would have been useless on their own, because the agent had no tool
that read one object's history. `get_event_history` returns the *project's* last
N events, newest first — an NCR's own story was reachable only by luck. Hence
`get_object_story(object_type, id)`: the row, its events oldest-first, and every
message on its thread, in one call. The system prompt now says a row is not the
whole record, and to read the story before reporting what anything cost.

### Where it appears

A required closure-notes field on the NCR page and a staged reason prompt in the
chat panel (the select no longer fires straight into a refusal). "Correct
impact" opens `AmendDefectImpact` — a dialog on the NCR page, expanded in place
in the chat. `ObjectHistory` pulls `reason` out of the diff and renders it as a
quote, because it is why the other fields moved, not another field that moved.

---

## 23. Finishing multi-project (migration 016, and the client)

§21 scoped the reads and rewrote the object-scoped Actions, then stopped. This
is the rest, and it turned up two holes that were invisible from the interface.

### `resolve_project` trusted its argument

```sql
if p_explicit is not null then
  return p_explicit;    -- no membership check
end if;
```

Unreachable with one project. With two it is an escalation: name any project's
uuid and the Action writes into it. It now verifies membership before returning.

### Six Actions asked the wrong question

`action_raise_defect`, `action_register_document`,
`action_advance_project_phase`, `action_create_work_package`,
`action_schedule_inspection` and `action_post_message` all called the
one-argument `require_permission(key)` — "does this caller hold a permitting
role *anywhere*". A YARD_PM on the ketch could have raised NCRs against
somebody else's property. It is the same bug §21 fixed for the object-scoped
Actions and never applied to the creating ones.

Each now takes `p_project_id`, defaulting to null so a single-project user is
unaffected, and guards with `require_permission(key, resolve_project(p_project_id))`.
The one-argument `require_permission(text)` is **dropped**, not merely unused:
leaving it would let the next Action written pick the wrong one by autocomplete.

### The probe found what review did not

Dropping `current_actor_role()` broke two callers the `action\_%` scan missed,
because neither is an Action:

- `action_post_message` declared `v_role user_role := current_actor_role()` in
  its DECLARE block, which the rewrite left alone.
- `require_approval_authority` — the Tier-3 owner gate called from
  `action_decide_approval`. Between one migration and the next, **every owner
  approval failed outright.**

Both were caught by running the Actions inside a rolled-back transaction with
a faked JWT claim, not by reading the diff. Changing anything underneath an
Action means exercising the Action.

```sql
begin;
create temp table probe(t text, outcome text);
grant all on probe to authenticated;
-- set up rows as superuser, then:
set local role authenticated;
set local request.jwt.claims = '{"email":"...","sub":"...","role":"authenticated"}';
-- ... do $$ begin perform action_x(...); ... exception when others then ...
select * from probe;
rollback;
```

Six probes, all passing: writing into a project you are not in is refused;
reading one returns zero rows; posting without naming a project when you are on
two is refused; naming the second project files it there with the role you hold
*there*; NCR numbering restarts per project (`NCR-2026-001` on a fresh project,
not `-013`); work packages likewise.

### PROPERTY

`project_type` gained `PROPERTY`. A building has no vessel, no class society
and no haul-out, but it carries exactly the same work packages, findings,
change orders and approvals — which is the argument for one ontology rather
than a second product. `projects.vessel_id` stopped being `NOT NULL` in §21;
this is what makes use of it.

### The client

`PROJECT_ID` was a module constant in `db.ts` referenced by eleven queries.
Every read now takes the project explicitly and every cache key carries it:
`['defects', projectId]`. That last part is not cosmetic — without it, React
Query would serve the ketch's NCRs under the property's heading for the moment
between switching and refetching.

- `ProjectContext` holds the list (RLS-filtered) and the selection, persisted
  per user email rather than globally, and falls back to the first project when
  the stored one is no longer readable.
- `useMyRole()` asks about the **active** project. `AuthUser` no longer carries
  a role at all: a role is held on a project, not by a person, and storing one
  would have to pick.
- "Signed in, member of nothing" is a real state and gets its own screen
  (`NoProjects`) rather than eleven empty tables.

### The agent

The system prompt hardcoded "Project ZERO, a 55m sailing ketch undergoing a
RINA 5-year special survey at Pendennis Shipyard". It is now built from the
project row, and told explicitly that not every project is a boat.

The client sends `projectId`; the function does not trust it, but neither does
it need a branch to check it — `projects` is read through the caller's own JWT
under a membership-scoped policy, so a project that is not theirs simply
returns no row. Every read tool filters on the project, and `p_project_id` is
injected by the dispatcher and **hidden from the tool schema**: exposing it
would offer the model a decision it has no basis for.

`action_create_project` is registered but `is_agent_usable = false`. An agent
that can create a project can create somewhere to hide work.

---

## 24. Language

Five languages — English, Italian, French, Spanish, German — with no i18n
framework. i18next brings a plugin system, a resource loader and a backend;
what this needs is a flat dictionary per language, a lookup that falls back to
English, and `{placeholder}` interpolation. That is about forty lines in
`src/lib/i18n.tsx`.

**English is the fallback, not the key.** A missing Italian string renders the
English sentence, never `project.emptyTitle` — a half-translated app should
look unfinished, not broken.

Coverage is **measured, not claimed**: `translationCoverage()` counts how many
of English's keys each dictionary actually has, and the language menu shows a
percentage for anything under 95%. Nobody picks German expecting the whole app
and quietly gets half of it.

What is translated: the application chrome and every enum that appears across
screens — navigation, project types, phases, roles, statuses, severities,
disciplines. Those carry the most weight per string, because they appear on
nearly every page. Page prose and form copy are still English.

Terminology follows trade usage rather than dictionaries: *non conformità* for
NCR in Italian, *varo/alaggio* for haul out, *pruebas de mar* in Spanish,
*Klassifikationsgesellschaft* in German. For the Italian property vertical,
*difformità* is the word a technician actually uses for an unpermitted
balcony — not *difetto*.

Detection order: stored choice → `navigator.languages` → English. Read in an
effect rather than a `useState` initialiser, because this module is imported by
the marketing bundle and touching `localStorage` during module evaluation
breaks any environment without it.

---

## 25. What rendering the app caught that building it did not

The multi-project rewrite type-checked and built cleanly, and was still wrong in
three places. All three were found by putting the authenticated shell in a
browser with stubbed data — none is the kind of thing a compiler can see.

### `Project ZERO — World Model Overview`

Hard-coded as the Dashboard subtitle, and on the login page. Correct for the
demo, wrong for every project after it. Now `vessel name — project name`.

### `NaN% used`

`Math.round((budget_spent / budget_locked) * 100)` is `NaN` when both are zero,
and `action_create_project` defaults the budget to zero. So the very first
thing a newly created project showed was **NaN% used** — the Sardinia property
would have opened on it. Now reads "Not set" until a budget exists.

### The switcher named the wrong thing

The project row is called "5-Year Survey 2026"; everyone working on it calls it
"Project ZERO", which is the *vessel*. A switcher showing only the project name
would have been accurate and unrecognisable. `fetchMyProjects` now joins the
vessel name and the subtitle leads with it.

### Two harness artifacts that were NOT bugs

The first run also showed "Phase 0 of 7" and a blank phase label. Both came
from the stub returning a JSON array where PostgREST returns a bare object for
`.single()` — so every field was `undefined`. Worth recording because the
temptation was to "fix" the app. **A test double that is wrong about the
protocol manufactures bugs that do not exist.** The stub now honours the
`Accept: application/vnd.pgrst.object+json` header.

### Why there is no test harness checked in

Simulating a Supabase session from the outside does not work: planting a
session in `localStorage` or calling `setSession()` makes supabase-js hang
before it issues a single request, and chasing that is testing supabase-js
rather than this app. The harness that worked mounted the tree with a supplied
auth context, which needed `AuthContext` exported. That export was reverted
with the harness — an unused export added for a deleted test is exactly the
kind of thing that rots. Re-add it the same way when this is needed again.

### Known limitation: the phases are vessel-shaped

A PROPERTY project still shows the vessel phase ladder — Pre-Survey, **Haul
Out**, Structural, Systems, Interior, **Sea Trials**, Delivered — and offers
"Advance to Haul Out" on a building. `project_phase` is one enum for every
project type. Making it per-type changes the enum, `action_advance_project_phase`
and the timeline component together, so it is deliberately not smuggled in
here. It is the first thing to fix for the property vertical.

---

## 26. Staffing a project (migration 017)

Shipping "New project" in §23 without this made a real gap worse: the button
produced projects **nobody else could ever join**. `action_create_project` was
the only function that wrote to `project_members`, and it enrolled the creator
alone. Project ZERO has a team purely because it was seeded.

So on any project made through the app, none of the following was reachable:
the roles, the permission matrix, the internal conversation, or "naval
architects and subcontractors should be able to add files". Multi-project
without multi-person is several private notebooks.

### Invited people appear immediately

The decision worth recording. An invitation creates the member row at once, in
`INVITED`, before that person has ever signed in.

That is the point, not a shortcut. `invited_at` and `first_seen_at` are
separate facts, and the distance between them is a sentence an owner's rep
actually needs: *"I sent you the link a week ago and you still have not opened
it."* Recorded after the fact it would be a guess; recorded this way it is
measured. The team page shows it in that voice — "Invited last week · never
opened it" — rather than as a timestamp.

No auth user is created and no mail is sent from the Action. Membership is
keyed on the email address, so the moment that address signs in with a magic
link, `is_project_member` matches and they are in.

### LEFT has to mean gone

`is_project_member` is the predicate behind every read policy on every table.
Adding a status column without changing it would have made "remove from
project" a label change while the person kept reading everything.

Four functions now exclude `LEFT`: `is_project_member`, `current_actor_role`,
`current_actor_name` and `resolve_project`. `INVITED` deliberately still counts
— someone invited who signs in must be able to see the project, and that first
read is what flips them to `ACTIVE`.

The row is never deleted. That is what keeps an author on every message, NCR
and approval they wrote: removing access is not the same as unhappening them.
Re-inviting someone reuses their original row, so nothing detaches.

### The last-member trap

Removing the final active member would make a project unreachable **forever**:
nothing can be deleted, and nobody would remain who could invite anyone back.
`action_remove_member` refuses.

### "Here now" is a heartbeat, not presence

Supabase Realtime Presence would give a live roster, and it was the obvious
choice. It was rejected: Realtime channels are not covered by the row-level
security that protects everything else here, so a signed-in non-member who
guessed a project id could watch who is online.

`action_record_project_access` instead writes `last_seen_at`, throttled
server-side to one write per 30 seconds, and "here now" is `last_seen_at`
within two minutes. It is protected by the same policies as the rest, it
survives a reload, and it leaves a durable trace. What it cannot do is notice
someone closed their laptop three seconds ago — not a question this product
needs answered.

The heartbeat writes **no event** except the first one, where `INVITED` becomes
`ACTIVE`. A `MEMBER_JOINED` row every minute would bury the history the log
exists to preserve.

### The permissions table was prose, and had drifted

The team page carried a hand-written "what each role can do" table that did not
list `NAVAL_ARCHITECT` or `SUBCONTRACTOR` at all. It now renders
`action_permissions` — the same table the Actions check — so it cannot drift
from what is enforced.

### Verified

Sixteen probes inside rolled-back transactions, listed at the foot of the
migration file. The ones that matter: a LEFT member reads 0 projects, 0 NCRs
and 0 messages and cannot post; a subcontractor cannot invite or remove; nobody
can invite into a project they are not on; and the last member cannot be
removed.

---

## 27. The vocabulary is per project type (migration 018)

Every enum in this system was named by someone looking at a boat. Adding
`PROPERTY` in §23 made that visible rather than creating it: a farmhouse
outside Olbia walked Pre-Survey → **Haul Out** → … → **Sea Trials**, was
offered `RIGGING` and `PAINT` as disciplines, and had nowhere to file a visura
catastale except `OTHER`.

All of it worked. All of it was wrong about the thing it described, which is
the one thing an ontology cannot afford to be — a system whose whole pitch is
that the model matches reality cannot offer to haul out a house.

### The shape of the fix

The enums become the **union** of every vertical's values, and
`ontology_vocabulary` decides which ones each project type may actually use.
`applies_to = null` is the shared spine; a row with a project type narrows to
it.

That keeps enums' type safety — a bad value is still rejected by Postgres —
while making a new vertical a set of `INSERT`s rather than a schema change. The
obvious alternative, converting the columns to `text`, was rejected: it trades a
compile-time guarantee for a convention, on the very columns the cascade rules
read.

Phases are deliberately **not** shared. A ladder is the one vocabulary where
the order carries the meaning, so each type gets a complete sequence of its own
rather than a spine plus extras.

### Property vocabulary

The Italian process is the model: find out what is actually there, gather what
the state thinks is there, compare them, regularise the difference, certify the
result. Hence `DOCUMENT_GATHERING → SURVEY → COMPLIANCE_REVIEW → REMEDIATION →
CERTIFICATION`.

Document types are named in the **Italian originals** — `VISURA_CATASTALE`,
`PLANIMETRIA_CATASTALE`, `AMNESTY` (sanatoria), `HABITABILITY` (agibilità),
`ENERGY_CERTIFICATE` (APE), `LANDSCAPE_CLEARANCE` (autorizzazione
paesaggistica, which matters on a Sardinian coast). A geometra asked for a
"land registry extract" will not recognise it; the label shown in each language
comes from the i18n dictionary anyway.

Root causes likewise: `UNPERMITTED_WORKS` (difformità edilizia),
`CADASTRAL_MISMATCH`, `MISSING_CERTIFICATE`, `EXPIRED_PERMIT`. "Corrosion" is
rarely the answer on a building.

### Where it lands

`useVocabulary(kind)` filters the registry by the active project's type. The
dashboard's phase ladder, the work-package discipline select, the NCR root-cause
select and the document-type select all read from it; every hardcoded list is
gone. It falls back to **nothing** rather than to every value — a form that
silently offers "haul out" on a farmhouse is worse than one that briefly offers
nothing while the registry loads.

### A probe label that was wrong, and the code that was right

One probe read "ketch advances from STRUCTURAL to → HAUL_OUT", which looks like
a backwards transition. The code was correct: the real project is in
`PRE_SURVEY`, and `PRE_SURVEY → HAUL_OUT` is the right step. **The label came
from my assumption about the data, not from the data.** Checking the row before
believing the probe is the habit; a probe is only as good as the state you
verified it against.

---

## 28. The crash §27 shipped

Reported from the live site within minutes of deploying the vocabulary work:

```
Uncaught TypeError: Cannot read properties of undefined (reading 'bg')
  at WorkPackageList
```

Creating a work package on the Sardinia project with discipline `CADASTRAL`
white-screened the whole Work Packages page.

### Why the compiler did not catch it

`DISCIPLINE_COLORS` is typed `Record<Discipline, {bg, text}>` — exactly the
construct that should have failed to compile the moment a discipline was added.
It did not, because **migration 018 added the values to the Postgres enum and
nobody added them to the TypeScript union.** With `Discipline` still listing
nine values, a nine-key record satisfied `Record<Discipline, …>` perfectly.

The type system was pointed at a stale copy of the truth. It was not weak
typing that failed here; it was two sources of truth for one enum, with no link
between them.

### The two-part fix

1. **The unions now match the database.** `Discipline`, `RootCause`,
   `ProjectPhase` and a new `DocType` carry every value migration 018 added.
   Adding the four disciplines immediately produced the compile error the crash
   should have been — which is the point: the next omission is a build failure.
2. **The lookups no longer trust their key.** `?? NEUTRAL` on the discipline,
   status and document-type maps. A missing colour is a grey badge; it must
   never be a blank page. Defence in depth, because part 1 relies on a human
   remembering.

Verified both directions: with the pre-fix code the harness rendered an empty
page on a `CADASTRAL` work package; with the fix it renders the row, labelled
"Cadastral" rather than `CADASTRAL`.

### The related bug that was already there

Filters and badges rendered raw enum values (`CADASTRAL`, `VISURA_CATASTALE`)
and the discipline filter listed the marine set on a property project. Both now
read `useVocabulary` and the i18n dictionary, so what a project offers and what
it calls things follow the same registry.

### The lesson

**A generated enum and a hand-written union are two sources of truth.** Every
`ALTER TYPE … ADD VALUE` must be paired with the TypeScript union in the same
change, or the type checker is quietly grading itself against last week's
schema. Generating `src/lib/types.ts` from the database — Supabase can do this —
would remove the class entirely and is the right long-term fix.

---

## 29. Types are generated now

§28's lesson, acted on. `src/lib/database.types.ts` is generated from the live
schema; `src/lib/types.ts` derives from it:

```ts
export type Discipline = Database['public']['Enums']['discipline']
export type WorkPackage = Database['public']['Tables']['work_packages']['Row']
```

`Discipline` *is* the Postgres enum rather than a copy that drifts. What stays
hand-written is what has no row behind it: `AuthUser`, assembled from the JWT,
and the `vessel?` join shape on `Project`.

Proved rather than assumed, with a throwaway file of `@ts-expect-error`
assertions — all four fire:

```ts
const d: Discipline = 'CADASTRAL'                 // now valid
// @ts-expect-error not a discipline
const bad: Discipline = 'MARITIME'
// @ts-expect-error yard_name is nullable in Postgres
const yard: string = ({} as Project).yard_name
// @ts-expect-error missing PLANNING, CADASTRAL, ENERGY, LANDSCAPE
const partial: Record<Discipline, string> = { STRUCTURAL: '', /* …9 keys */ }
```

### `strict` was off, and that mattered

Switching to generated types produced **zero** errors, which was suspicious —
the schema is full of nullable columns the UI treated as present. The reason
was `"strict": false` in `tsconfig.app.json`: the nullability was there in the
types and simply not checked.

Turning it on cost **31 errors**, all `strictNullChecks`, in exactly two shapes:

```ts
Math.round((actual / planned) * 100)   // NaN when both are null or 0
format(new Date(planned_start), …)     // "Invalid Date" when null
```

The first had already shipped once, by hand, as "NaN% used" on the dashboard of
every newly created project — §25. The compiler found the other nine instances
in WorkPackageList, WorkPackageDetail and ProjectOverview. The second would have
printed "Invalid Date" all over the Sardinia project, since every date field on
a new project is empty.

Generated types without `strict` are decoration. The two go together.

### `src/lib/format.ts`

Nine copies of the same `eur()` existed, each typed `(n: number)` — nine places
a nullable column could be passed. They are now one helper that takes
`number | null` and renders an em dash, alongside `percent` (null, not 0, when
there is nothing to divide by — those are different facts), `day`, `sinceNow`,
`at` and `num`.

An em dash is the right answer for a project that has no budget yet. A zero is
a claim.

---

## 30. Deployed is not the same as served

The site went white with:

```
Failed to load module script: Expected a JavaScript-or-Wasm module script but
the server responded with a MIME type of "application/octet-stream".  main.tsx:1
```

`main.tsx` is the **source** entry point. For a browser to ask for it, the HTML
it received must be the repository's `index.html`, not the one Vite builds —
and for the server to answer at all, `/src/main.tsx` must exist on it. Both are
true only if GitHub Pages is serving the **repository root** rather than the
uploaded artifact.

What ruled the code out, in order:

- the repo is clean — no `dist/`, no stray HTML committed
- a clean build from `main` produces `dist/index.html` referencing
  `/assets/index-*.js`
- every deploy run succeeded: typecheck, build, upload, deploy
- **nothing had deployed between the site working and the site breaking**

That last point is the one that matters. A failure that appears with no
deployment is not in the artifact; it is in what answers for the domain. The
fix is `Settings → Pages → Build and deployment → Source = GitHub Actions`,
which is repository configuration and not visible from the code.

### Two guards, because this was silent

1. **Before upload** — the build fails if `dist/index.html` still references
   `/src/main.tsx` or has no hashed bundle. Verified against both a real
   artifact (passes) and the source `index.html` (fails).
2. **After deploy** — the run fetches `https://yam.limited/` and fails if the
   served page does not contain `assets/index-`, with an error message naming
   the Pages source setting. Deploying successfully and being served are
   different facts, and until now nothing checked the second one.

A green pipeline that ships a white page is worse than a red one.

---

## 31. A detail page must not wait on things it merely decorates

Opening NCR-2026-012 showed "Loading..." forever, with no error in the console.

Every detail page gated its whole render on the supplementary lists as well as
on its own record:

```ts
const isLoading = defectLoading || coLoading || approvalsLoading           // NCR
const isLoading = wpLoading || inspLoading || defectsLoading || docsLoading // WP
const isLoading = projectLoading || wpLoading || … || teamLoading           // overview
```

Under React Query v5, `isLoading = isPending && isFetching`. A request that is
in flight and has never resolved is both — so **one slow or stuck list holds the
page on "Loading..." indefinitely**, while the record itself sits fetched in the
cache, unreachable. `WorkPackageDetail` had four chances to hit this; the
project overview had seven.

Each page now gates on its own record only. The linked sections all default to
`[]`, so they render as "nothing linked" and fill in when their data arrives —
which is the correct behaviour anyway: the NCR is the page, the cascade cards
are decoration.

Reproduced and verified both ways, with the stub making `change_orders` never
answer:

| Gate | Result |
| --- | --- |
| `defectLoading \|\| coLoading \|\| approvalsLoading` | stuck on "Loading..." |
| `defectLoading` | full record renders, cost impact €50 |

The negative control matters here. Without it this is a plausible story about a
loading flag; with it, it is the cause.

### The agent had done its job

The same report said the NCR "didn't really update". It had: the database held
€50, 3 days and the corrected description, with a `DEFECT_IMPACT_AMENDED` event
carrying the old €30 and the reason. What the screenshot showed was a panel
rendered before the refetch landed. Worth checking the database before believing
a screenshot — the write path and the view are different things, and only one of
them was wrong.

---

## 32. A mention is an obligation (migration 019)

The request arrived as a screenshot of WP-PAINT-002 — "New Varnish on the
capping rail", Antigua Varnish, 5–12 August 2026 — with this in its
conversation:

> Will need to have the chef prepare food for the varnishers - 1 of the 3 is
> vegetarian so let's make a vegetarian option **@chef**

Three things were wrong with that sentence as stored, and only the first is
obvious.

**"@chef" named nobody.** It was text. There was no chef on the project, and no
way to put one there: the seven roles are all decision-making roles, so a cook
would have had to be enrolled as a captain or a subcontractor. `user_role` now
has `CREW`.

**Nothing happened.** The request lived in a paragraph on a page the chef had no
particular reason to open. It would be discovered on the 4th of August, or it
would not.

**The available fix was a second system.** Her own list — which means the same
fact typed twice, in two places that immediately begin to disagree. The
instruction was explicit: *she shouldn't waste time doing an entry in her
personal joblist, everything should be saved recorded automatically.*

### The shape

Naming a project member creates an `action_items` row **in the same
transaction** as the message. Same cascade discipline as defect → change order →
approval: one Action, several objects, no client-side orchestration.

What it inherits is the point:

| Column | Where it comes from |
| --- | --- |
| `assignee_member_id` | who was named |
| `body` | what was said |
| `linked_object_type/id` | the object the thread already hung off |
| `context_label` | `WP-PAINT-002 — New Varnish on the capping rail` |
| `due_date` | **the work package's own `planned_start`** — 5 Aug 2026 |
| `due_date_source` | `WORK_PACKAGE_PLANNED_START`, so a date nobody typed can be explained |

`mention_context()` does that lookup, and knows about work packages,
inspections, approvals, NCRs, change orders and documents. Nothing is entered by
hand, because there is nothing left to enter. **There is deliberately no Action
that takes an assignee and a due date.** An obligation with no conversation
behind it is a note to self, and a note to self is exactly the thing that gets
lost when the person holding it goes ashore.

### The half that makes it not a notification

`OPEN → ACKNOWLEDGED → DONE`, plus `DECLINED`. An item stays `OPEN` until the
person named **says something back** — `action_acknowledge_item` raises if the
response trims to empty, and the reply is inserted as a `messages` row linked to
the same object, so the answer appears in the thread where the question was
asked. `action_decline_item` requires a reason and files it as a `DECISION`.

That is the difference between having been told and having agreed, and it is the
whole reason this is an object rather than a badge.

### Identity, not role

The three answering Actions have **no `action_permissions` rows**. Every other
Action asks "what role do you hold on this project"; these ask "are you the
person this was asked of", by comparing `assignee_email` to the JWT. A role
cannot express "the chef", and a permissive matrix would let an owner's rep tick
off somebody else's obligation — at which point the record stops meaning
anything.

`is_agent_usable` is `false` on all three for the same reason. The agent can
raise items by posting a message with mentions; it cannot answer on a human's
behalf. It waits like everyone else.

### `messages.mentions uuid[]`, not a join table

Messages are immutable and append-only. A join table would never be updated
after insert, so it would be an array with extra steps and an extra join on
every read. The array is GIN-indexed.

Storing ids rather than parsing the text is also what makes rendering correct.
`MentionText` highlights **only the names that actually became obligations** —
so "@ 3 coats" is not a mention, an email address in the middle of a sentence is
not a mention, and a mention still renders years later when the person has left
and their display name has changed.

### Two gotchas worth keeping

**Supabase's default privileges grant `ALL` on new public tables.** A new table
silently undoes migration 008 unless the migration takes it back:

```sql
revoke all on action_items from anon, authenticated;
grant select on action_items to anon, authenticated;
```

The check from §13 still applies and still passes — `anon` and `authenticated`
hold `SELECT` and nothing else across the whole schema.

**Adding a defaulted parameter to an existing Action is not additive.**
`create or replace function` with a different arity creates a *second* function.
With every parameter defaulted, PostgREST cannot tell them apart, and the old
one keeps answering some fraction of calls. `action_post_message` is dropped by
its old signature first.

### Verified before the client was touched

In a rolled-back transaction, as two different signed-in identities:

| Probe | Result |
| --- | --- |
| item due date | `2026-08-05` |
| due date source | `WORK_PACKAGE_PLANNED_START` |
| context | `WP-PAINT-002 — New Varnish on the capping rail` |
| the asker answers for the assignee | refused |
| mention someone on another project | refused |
| empty answer | refused |
| the chef answers | `ACKNOWLEDGED`, reply posted, linked to the same WP |
| answering twice | refused |
| the chef's job list, never typed into | 1 |

## 33. The plan has a shape in time (migration 026)

Work packages had dates and nothing else, so a chart could draw bars but not
say why one moved. Migration 026 adds what the forecast needs and nothing it
can derive:

- `baseline_start` / `baseline_end`, frozen by `action_set_schedule_baseline`.
- `work_package_dependencies` (FS or SS, lag in days), soft-deleted with a
  reason, cycle-checked in `action_link_work_packages`.
- `action_reschedule_work_package`, whose event carries the dates before and
  after and the reason — dragging a bar reads like any other change.

The forecast, float, slip and critical path are **derived**, by one engine in
`supabase/functions/agent/schedule.ts` that the app re-exports
(`src/lib/schedule.ts`) and the agent imports. One copy, so the chart and the
agent cannot disagree. Slip is measured against the *committed* finish: each
package's baseline end where it has one, its planned end where it does not —
comparing the whole plan with only the baselined packages showed a false
"+12 days" on the first try.

The agent reads the plan with `get_schedule` and the chat draws a live
mini-Gantt (`AgentScheduleCard`) under any reply that read or changed it.

## 34. The boat has parts (migration 027)

The model had a vessel and the work done to it, and nothing in between: "the
port primary winch" existed only inside work package titles. Now:

- `parts` is a tree (parent_id) of systems, assemblies and components with
  location, make, model, serial and install date. A part belongs to the
  **vessel** (`vessel_id`), not the project, so the next project on the boat
  starts with the tree and the part's history runs across both. A property has
  no asset row yet, so its parts belong to the project (`project_id`); exactly
  one of the two is set.
- `part_links` points work packages, NCRs, inspections, change orders and
  documents at parts. A link belongs to the **linked record's** project, so
  reading it needs membership of that project, like the record itself.
- Actions: create (returns the existing part when the same name already sits
  under the same parent, so a list filed twice does not double the boat),
  update (omitted keeps; `p_clear` empties named fields), remove (soft, with a
  reason, refused while it has current sub-parts), link, unlink.

`part_is_on_project` originally returned NULL for a project with no vessel,
and `if not found or not NULL` does not raise — a vessel part could be linked
to a work package on the Lucky Bird project. Caught in the rolled-back test,
fixed with `coalesce(..., false)`. Helpers called only from Actions
(`part_is_on_project`, `project_of_object`, `clean_text`, `parse_discipline`)
are revoked from `authenticated`; `can_read_part` stays callable because RLS
evaluates it as the reader.

In the app: `/app/parts` (tree with rolled-up open-NCR and active-WP counts,
search, the part's record across projects, history), part chips on work
packages and NCRs with search-or-create, and "Group by system" on the Gantt.
The agent has `get_parts` (the tree, or one part's record) and the five part
Actions from the registry.

## 35. The boat from her drawings (migration 028, `extract-parts`)

A boat arrives with a manual and a drawing set; nobody types her parts in by
hand. The import reads them and proposes; a person decides.

**The model gained** spaces (a second tree: where things are, beside the
systems tree of what they do), and on parts a kind, the designation the
drawings use (11.1Q21), a space and a safety-critical flag. `part_connections`
records how parts relate (POWERS, PROTECTS, CONTROLS, SIGNALS, FLOWS_TO,
CONNECTED) so "this breaker tripped, what stopped?" is a traversal, not a
guess. `part_references` records where a part is drawn: document, page, sheet,
grid cell and an approximate box on the page.

**Reading** runs in passes the app drives one request at a time, so no single
request runs long (edge functions have a wall-clock limit):

1. *Map* — every document at once. What each page is (prose, a drawing sheet,
   a copy of a sheet that is also in the set, photos, an index), the vessel,
   the systems, the spaces. Lucky Bird's manual embeds smaller copies of the
   schematics; the map marks them `SCHEMATIC_COPY` and they are not read
   again, which is what stops every pump being created twice.
2. *Parts* — two drawing pages or four prose pages per pass, three passes at
   once, each sliced out of the PDF with pdf-lib and sent with the map as
   context. A pass that fails is retried a page at a time.
3. *Merge* (`supabase/functions/extract-parts/proposal.ts`, shared with the
   app like the schedule engine) — folds the partial readings: the same
   drawing tag is the same part; the same name in the same system is the same
   part ("Bilge pump engine room" in the manual and "Bilge pump E/R" on sheet
   50.4: names normalise E/R, PS/SB, port/starboard). Cross-sheet references
   (`=>11.1/21`) resolve to the breaker tagged 11.1Q21 or the part drawn in that
   row of that sheet; what cannot be resolved becomes a warning, not a guess.
   Parts and spaces already on the asset are matched by name.

The proposal is saved as a draft (`part_imports`) and opened for review:
untick, rename, move to a space, open the drawing on any part. Edits autosave.
`action_apply_part_import` applies it in one transaction: it creates the
vessel first if the project has none, creates parents before children (a loop
of parents lands at the top level rather than spinning), reuses existing parts
and spaces and only fills their empty fields, skips anything nameless or
excluded, and records PART_CREATED per part plus one PARTS_IMPORTED summary.
A draft moves from DRAFT to APPLIED or DISCARDED once.

The model is `claude-opus-5-5` with strict tool schemas, adaptive thinking
(effort medium for the map, high for parts) and server-side refusal
fallbacks. Forced tool choice is not available on that model, so a response
without the tool call is retried once. The function only imports the
constants from `proposal.ts`; the deployed bundle carries that subset.

**Verified** in rolled-back transactions on the live database (vessel created
from the import, parent loop, excluded and nameless items, connection and
reference dedupe, reuse that fills only empty fields, re-apply refused,
surveyor refused, outsider sees nothing); with Deno tests on the merge built
from what Lucky Bird's sheets actually show; and in the browser against
mocks, including pdf.js rendering the real sheet 11.1 with the part
highlighted. The model passes themselves can only be exercised against the
real API, from the deployed function.

## 36. YAManagement: the project as one model (`/app/model`)

The interface the /ontology page promises, inside the app. Two tabs:

- **Vessel.** A 3D view (three.js through `@react-three/fiber` and `drei`,
  lazy-loaded, ~235 kB gzipped, so nobody else downloads it). The hull is
  procedural, drawn from `vessels.loa / beam / draft` (defaults flagged when
  missing): stations of a half-beam curve that peaks at 45 % of the length and
  closes at the stem, a canoe body, and for a sailing yacht a fin keel, rudder
  and mast. Spaces are boxes and parts are spheres, placed by reading their
  names (`src/lib/vessel-model.ts`): "aft peak SB" goes aft and to starboard,
  "E/R" low a third of the way forward, anything under "Rig & sails" up the
  mast. A part goes in its own space, else the nearest ancestor's, else where
  the names along its path point; the panel says which. Systems and
  assemblies are drawn only when a connection touches them. Picking a system
  lights up its parts and connections; picking a part shows its path, space,
  make, connections both ways and open NCRs. Colour by system or by status
  (open NCR, work in progress, nothing open).
- **Object graph.** The registry graph with this project's record counts on
  each node; click a type to list its records and jump to them, or to a part
  on the boat.

**The frame** is fixed now so stored positions survive a scan later: metres,
x forward (stern at -LOA/2), y up from the waterline, z to starboard.
Nothing is stored yet; every position is recomputed from names. Two rules
learned on Lucky Bird: a root space named after the boat (or a root with
no place in its name holding three or more spaces) is the whole boat, not a
place, so it is not drawn and its spaces are placed by their own names; and
a part with no space anywhere up its tree sits beside the parts it is
connected to (a breaker by its switchboard), else amidships. Storing them
(an Action that sets a space's box or a part's position, by dragging) is the
next step, then a scan registered into the same frame.

**The /ontology graph** was redrawn for 14 types: a 4×4 grid (people left,
project and asset centre, the cascade right), one loop per self-linked type
carrying every self-link's name, and labels that move along their edge until
clear. `SUBCONTRACTOR` duplicated `PROJECT_MEMBER` (same table, no actions);
migration 029 drops it but is **pending**: the Supabase MCP holds deletes
for a confirmation, which timed out in the cloud session.

**Stored positions (migration 030).** `spaces.model_box` {x, y, z, sx, sy,
sz} and `parts.model_position` {x, y, z}, metres in the model frame, rounded
to the centimetre. Set through `action_place_space` / `action_place_part`
(same roles as recording parts; not agent-usable: the agent has no picture to
place against), which check the shape (`model_vector_ok`: the listed numeric
keys only, within 500 m, sizes positive) and write SPACE_PLACED / PART_PLACED
events; `p_clear` hands an object back to the guess. In the app: Edit layout,
tap a space's name or a part, drag the handle (Move, or Resize for a space);
it saves on release. A stored box wins over the name; stored spaces claim
their slots before the guesses are laid out; children of a placed space
follow it; a stored part also anchors the connection-based placement of its
neighbours. The camera backs off to fit the hull across whatever frame it
has, so a phone held upright sees the whole boat.

**Picking something in 3D.** The camera glides to it (0.7 s, keeping the
angle; "Whole boat" frames everything again), space names thin out to the
picked space or the picked part's, and a picked space dims everything not
in it. All details opens the Parts page's own `PartDetail` (record,
connections, drawings, history, edit, sub-part) in a sheet: from the right
on a desktop, from the bottom on a phone, where a card above the bottom bar
shows what was tapped. A space's details list its parts by status (open
NCR, work in progress) with the counts; tapping one opens that part.

## 37. On a phone

The app is used on the boat, so every page was checked at 390 px against
mocks (no sideways scrolling anywhere) and the shared pieces were changed
rather than each page:

- **Shell.** `100dvh` instead of `100vh` (iOS counted the strip under its
  toolbar, hiding the bottom of pages and the sidebar's sign-out); 16 px
  page gutter; a bottom bar (`MobileNav`: Agent, Dashboard, YAManagement,
  NCRs with the open count, More = the full menu) above the safe area; the
  topbar drops the phase badge so the project name fits.
- **Tables** (`components/ui/table.tsx`) label every cell with its column
  heading and below 640 px index.css shows each row as a card of label /
  value lines. `<Table stack={false}>` opts out.
- **Tabs** scroll sideways instead of spilling off the screen; **dialogs**
  sit inset from the edges and scroll when taller than the screen; **fields**
  are 16 px on phones so iOS does not zoom in on focus; grid columns may
  shrink (`main .grid > * { min-width: 0 }`), which is what pushed the
  graph tab, a part's record and the NCR page wider than the phone.
- **Pages.** NCR and work-package headers wrap their buttons under the
  title; the Gantt's name column is 136 px on a phone; the agent's input
  sticks above the bottom bar; YAManagement puts the boat first and fits
  the camera to the frame.
- **Home screen.** `manifest.webmanifest`, icons and Apple meta tags: Add to
  Home Screen opens YAM full screen on the dashboard. There is no service
  worker, so it needs a connection.

## 38. The schedule you can trust: drop where you mean, calendar beside it

**What was wrong.** The chart draws the *forecast*; the record stores the
*plan*. A drop added the dragged distance to the plan, so whenever the two
differed the bar did not land where it was let go and the stored dates
drifted. The event log showed it: WP-MECH-001 (under way since 6 Oct) was
dragged 12 times and never moved, because work under way is drawn from its
actual start, while its planned start walked to 13 Nov; WP-RIG-001, not
started, was dragged into August and stayed at today.

**What is true now.**
- `planForDrop` (schedule.ts, shared, Deno-tested) works back from the
  dropped bar to the plan that produces it: change-order days stay on the
  end, work not started cannot begin before today, work under way keeps its
  start and only its finish moves (its start handle is gone).
- Work under way finishes on its **planned end** (plus change-order days).
  It used to count the planned duration from the actual start, which is why
  moving the end of a started bar changed nothing visible.
- The bar previews exactly what will be saved, with a live date label;
  dragging counts the chart scrolling under the pointer and scrolls by
  itself at the edges; on touch a bar is tapped to select, then dragged
  (other bars let a swipe scroll).
- The move is optimistic (the bar stays put while the Action runs, rolls
  back on refusal) and the confirmation says what the record now says:
  held by a predecessor, which packages moved with it, the new forecast
  finish, and inspections now booked outside the work.
- **Calendar** (Schedule → Calendar): a month of the same record. Work
  packages are bars across their forecast days; inspections, owner
  decisions due, open action items due and the project's milestones sit on
  their day; a day lists everything on it. Dragging a bar uses the same
  `planForDrop` and Action as the timeline.

**Agent v10 (deployed 8 Oct).** v9 still ran the old engine and told the
owner WP-MECH-001's finish "stays 7 Dec" while the chart said 10 Dec. v10
bundles the new engine (verified byte-identical to the repo's computeSchedule;
the deployed schedule.ts leaves out planForDrop, which the agent does not
use) and its prompt says work under way keeps its actual start: give it more
days by moving only its planned end.

**Reading the timeline.** Week and month labels sit at their first day,
against the line marking it (centred, "7" read as the 10th and bars looked
days off); a faint line runs down from each; the month name sticks at the
left while its days are on screen.

**Agent as a chat.** The conversation scrolls in its own area and the input
is fixed beneath it on a solid strip (AppShell gives /app/agent a
non-scrolling main); a restored conversation opens on its latest message.

**Phone navigation.** Dashboard · Schedule · Agent (raised, centre) ·
YAManagement · More. More is a bottom sheet of every other section with its
count (open NCRs, owner decisions, items asked of you); the More tab carries
their total.

**Plan and forecast: one pair of dates on screen.** The record keeps a
*plan* (what someone committed to; what you edit; what a baseline freezes)
and the engine derives a *forecast* (when the work will really happen once
the actual start, today, predecessors and change-order days are counted).
Both are needed in the model: the plan is the promise, the forecast is the
consequence, and slip is the gap. On screen they read as two answers to one
question ("Planned 15 Nov, Forecast 6 Oct"), so the panel and the work
package page now show one Start and one Finish (the forecast), and the plan
only where the real dates moved away from it, with the reason ("held by
WP-N", "passed without starting", "overdue"). Work under way shows
"Started 6 Oct" as a fact, not a field: only its finish is edited, and
saving (or dragging) it writes the actual start into the plan's start, so a
stale planned start cannot linger. The Gantt no longer draws a planned
ghost behind work under way.

**Dates are day first, everywhere.** `<input type="date">` draws in the
browser's locale; on a US-English machine it showed 11/15/2026, and on 9 Oct
a planned start was saved as 15 Oct and then 15 Nov within 35 seconds.
`DateField` (components/ui/date-field.tsx) replaces every date input: it
shows "15 Nov 2026", picks from a Monday-first calendar, and passes the same
'YYYY-MM-DD' value as before. Displays already used 'd MMM yyyy'.


## 39. The vessel's whole life, and the logbook (migrations 032–034)

**The standing direction, from the owner (11 Oct 2026).** YAM is the full
ontology of a vessel, from the newbuild project that creates her, through
every season of operation, every refit, every change of owner, to the day she
is retired. Nothing recorded about her is ever thrown away: the data is the
asset. Later, the boat's own electronics feed the same record (PLC, B&G
processor, AIS, communications), so YAM becomes an online black box of what
the yacht is and what happened to her: valuable for search and rescue, claims,
surveys, sale and many other cases. Every schema decision should keep that
open: the **vessel** is the root that outlives projects, people and owners;
records are corrected with a reason, never deleted; times are stored as
timestamps with a zone, positions as data rather than prose where possible.

**Many boats, many roles, kept apart.** One person can crew one boat, captain
another and be owner's rep on a third, at the same time. Access is per project
membership, so each boat's records are separate by construction: a boat's
operations live in its own project, and nothing in one boat's project is
readable from another's.

**The operations project.** A refit is a project with a start and an end;
operations are not. Each vessel gets at most one standing project of type
`OPERATIONS` (a partial unique index enforces it) that never closes. Its
members are the boat's people (`CAPTAIN`, `CREW`, and the owner side), so
invitations, permissions, the event log, realtime and the agent work for the
logbook with no new access model. Opened by `action_open_logbook`: from a
refit project that has a vessel (owner, owner's rep or captain there), or by
naming a new boat (the caller becomes its captain). Only one can exist per
vessel; anyone else must be invited from it (by the captain, the owner or the
owner's rep, who run the crew list), so nobody can join a boat's logbook by
opening it a second time. Invitations from the crew list are for CREW or
CAPTAIN only, so running a boat's crew gives no power over a refit.

**What the logbook holds.**
- `crew`: the boat's people as the boat knows them (position, department,
  dates, emergency contact, holiday and flight allowances), linked to a
  member when they have a login. Belongs to the vessel and the operations
  project. Leaving sets `left_on`; the row stays.
- `log_days`: one per vessel per date: status (sea service, standby, yard),
  position, ports, miles, watchkeeping, notes. Recording a day again after
  it has passed needs a reason; the old values go into the event.
- `log_day_crew`: who was aboard that day (present, holiday, absent), saved
  with the day so the day is one fact.
- `log_entries`: timestamped entries by any member (note, navigation,
  engine, defect, safety, bunkering, weather, maintenance). An entry is never
  edited or deleted: it is voided with a reason (by its author or the
  captain) and a new one written, and the voided text stays visible.

**Hours of rest (migration 033, `/app/rest`).** One `rest_records` row per
crew member per month: `schedule` is `{day: [48 half-hours, true = working]}`,
so watches that change on the half hour are recorded as worked. The rules
(STCW A-VIII/1, MLC A2.3) live twice, identically: `src/lib/rest-hours.ts`
(checked as you edit, unit-tested with vitest) and `rest_breaches()` in SQL,
which judges what is saved so a browser cannot store a clean verdict on a
breaching month. They are: at least 10 h rest in every rolling 24 h (checked
from each half-hour), at least 77 h in every 7 days, rest in at most two
periods with one of 6 h or more (a period is at least 1 h unbroken, counted
on the day it starts, so a night's sleep over midnight and a lunch break are
not extra periods), and no stretch of work over 14 h. A day left blank is
unknown, not rest: no window touching it is judged.
- **Private by construction.** RLS lets a record be read only through
  `can_read_rest`: the crew member it belongs to (crew.member_id → their
  membership by JWT email) or the boat's captain. `action_record_rest`
  applies the same rule to writes. Everyone else on the boat calls
  `rest_summary` and gets three counts (aboard, recorded, with breaches).
  The `REST_RECORDED` event carries only year and month, because the event
  log is readable by the whole boat.
- **Live (migration 035).** `rest_records` is in the realtime publication;
  realtime applies RLS per subscriber, so only the crew member and the
  captain receive the row. Everyone else refreshes the counts when the
  `REST_RECORDED` event arrives.
- Saving a month again copies the previous schedule into
  `rest_record_versions` (same privacy rule) with an optional reason.
  Months that have not begun are refused.
- Verified in a rolled-back transaction on the live database: captain saves
  for crew, crew saves own, crew refused for another, another crew member
  and the owner's rep read nothing, the rep gets counts, direct writes
  denied; and `rest_breaches` returns the same breaches as the TypeScript
  engine on nine fixture months.

**A defect at sea becomes an NCR (migration 034).** A `DEFECT` entry has a
"Raise NCR" link: `action_raise_ncr_from_entry` calls `action_raise_defect`
on the boat's operations project (title from the entry's first line, body
plus when and who as the description, root cause OTHER and disposition
PENDING until someone investigates), links the entry's part to the NCR and
sets `log_entries.defect_id`, so the entry shows the NCR number and cannot
be raised twice. Captain, crew and the owner's rep may do it (migration 035). The defects page is therefore
part of a logbook project's navigation.

**The agent reads the log.** `get_logbook` (Edge Function `agent`) returns
days, entries (struck-out ones with their reason, and the NCR each defect
became), crew names and positions (no contact details), the days in the
range nobody logged, and the month's rest counts. From a refit project it
reads the same vessel's logbook if the caller is on it.

The logbook's own app (`nadir139/d-logbook`) is retired, not migrated: its
data was declared expendable on 11 Oct 2026.

## 40. Maintenance: readings, service intervals, work done (migration 036)

Phase 3 of the logbook merge, first part. An engineer writes "main engine
4,312 h"; the reading lands on the part, the part's service intervals say
what is due, and the Maintenance page, the part's Maintenance tab, the 3D
view (colour by maintenance) and the agent all show it.

**Three tables, all belonging to the vessel** (readable by any member of
any project on it, through `can_read_part`): the engine's hours are the same
fact for the crew, the yard and the next owner.
- `part_readings`: a meter reading on a part (`RUNNING_HOURS` in h,
  `FUEL_LEVEL` in L, or `OTHER` with a unit), when it was read and by whom.
  Running hours only go up: a figure out of step with the readings around it
  is refused unless `reset_reason` says the meter was replaced or reset.
- `service_intervals`: what a part needs and how often (`every_hours`
  and/or `every_days`). A change records before and after and needs a reason
  once services count against it; retiring needs a reason. Never deleted.
- `service_records`: maintenance done, against an interval or described in
  a note, with the running hours at the time (given, which also records a
  reading, or taken from the last reading that day). The "last done" given
  when an interval is set up is kept as a baseline record
  (`is_baseline`), so the due date has a start without pretending the work
  was recorded here.

**Nothing is lost.** Readings and services are struck out with a reason
(voided), never edited or deleted; striking out the log entry a reading or
service was written as strikes those out too, and the other way round. Each
write is a `world_model_events` row on the project it was made from. On a
boat's logbook each reading and service is also a log entry (ENGINE,
MAINTENANCE) in its place in the day. Every write from the browser carries
a `client_id`; the same write sent twice (a retry after lost signal, an
offline queue replayed) is recorded once and the first row returned.

**What is due** is decided in one place, `service_due(project)` (security
invoker, so the caller's read rights apply). Hours run since the last
service are added reading by reading, and a reading with a `reset_reason`
starts a new count instead of making the engine look new (verified: 251 h
before a meter swap + 48 h after = 299 h). Status: `OVERDUE`, `DUE_SOON`
(within a tenth of the interval, at least 10 h / 14 days), `OK`,
`NO_BASELINE` (never recorded: say when it was last done), `NO_READING`.
`src/lib/maintenance.ts` only words and colours it (unit-tested).

**Who.** Readings and services: captain, crew, owner's rep, yard PM.
Intervals: those plus the owner. The agent can record readings, services
and intervals, write log entries and raise NCRs from them
(`is_agent_usable`), and reads it all through `get_maintenance`.

Verified in rolled-back transactions on the live database: due soon at
4,245 h of a 250 h interval from 4,000 h, overdue at 4,251 h, back in date
after a service at 4,260 h (next at 4,510 h), overdue again when that
service's log entry is struck out; a backwards reading refused without a
reason; a repeated client id recorded once; the refit's owner's rep sees
the same intervals and readings and records a reading (event on the refit,
no log entry); an outsider sees and writes nothing.

## 41. Yard days, crew certificates, sea time (migration 037)

Phase 3 of the logbook merge, second part.

**Yard days count toward the refit.** `log_days.refit_project_id` is set by
`action_record_log_day` when a day is logged as YARD and a project of work
on the same vessel is under way that day (`refit_for_day`: started by then,
not yet delivered; the latest started wins). The refit's own event log gets
`YARD_DAY_LOGGED`, and `YARD_DAY_UNLINKED` (with the reason) when the day is
corrected to something else, so the refit's people see the real days in the
yard without being members of the boat's logbook. They read them through
`yard_days(refit)`: date, port, how many aboard, who logged it; never the
crew's notes, positions or names. Shown on the refit's overview ("Days in
the yard, from the logbook") and in the agent's `get_schedule`.

**Crew certificates** (`crew_certificates`): title, number, issuer, issued
and expiry dates, one row each so an expiry can be flagged (expired, or
within 90 days: `src/lib/crew.ts`). A correction records before and after
(and what was wrong); a renewal or lapse retires the row with a reason;
nothing is deleted. Kept by the crew member themselves or by the captain,
owner and owner's rep (`can_keep_crew_record`). The crew page flags due
certificates and opens each person's record.

**Sea time** is worked out, never typed: `sea_time(project, from, to)`
counts the days each crew member was PRESENT, by what the boat was doing
(sea service, standby, yard), watchkeeping days and miles. It cannot drift
from the log it comes from.

Verified in a rolled-back transaction on the live database (inside the
real Lucky Bird logbook, left as it was): a yard day on 1 Oct links to the
refit under way and appears in `yard_days` with port and headcount but no
notes; a yard day corrected to standby unlinks with an event on the refit;
a sea day never links; a crew member records their own certificate and is
refused for another's; retiring needs a reason and keeps the row; sea time
adds up (3 days aboard: 1 at sea with watch and 80 nm, 1 yard, 1 standby);
an outsider gets nothing from either function.
## 42. Offline mode: nothing written at sea is lost (migration 038)

Phase 3 of the logbook merge, last part. A phone at sea loses signal for
hours; what the crew write then must reach the record, once, and the app
must open and show the log without a connection.

**Writes: the outbox** (`src/lib/outbox.ts`, `src/lib/sync.ts`). Log
entries, days, readings, services and months of rest go through
`sendOrQueue`: with signal they are sent at once as before; when the
browser is offline, or a request gets no answer (failed fetch, timeout,
expired session), the write is kept in IndexedDB (`yam-outbox`), which
survives closing the app and restarting the phone, and the page says
"kept on this device". Kept entries show in the day's log with a dashed
border. `useOutboxSync` (in the app shell) sends them oldest first on
start, when the browser comes back online, when the app returns to the
foreground and every 30 s; it stops at the first that gets no answer.
- **Once, never twice.** Every kept write carries the client id it was
  first sent with. Entries (`log_entries.client_id`, this migration),
  readings and services (036) return the first row when the same id comes
  again, so a request that did reach the server before the signal dropped
  is not recorded twice. A day or a month of rest is one record; saving it
  again before the first was sent replaces the unsent one (`replaceKey`),
  because the later save is what the person meant and sending both would
  make the second a change needing a reason.
- **Never silently dropped.** A write the server refuses (a rule, a
  permission) stays in the outbox marked with the server's reason. The
  outbox button in the top bar ("Offline · 2 kept", "1 refused") lists
  everything kept; a refused past day can be given its reason there and
  resent. Discarding, with a confirmation, is the only way anything leaves
  the outbox without reaching the server.
- **Whose.** Each kept write is tagged with the signed-in email and only
  sent while that person is signed in, so a shared phone never sends one
  person's writes as another's. Sign-out keeps the outbox.
- Mutations for these writes run with `networkMode: 'always'`, so React
  Query never parks them in memory where closing the app would lose them.
- `action_add_log_entry` gained `p_client_id`; its old signature was
  renamed `action_add_log_entry_superseded_038` and its execute right
  revoked (this project's SQL tooling does not run DROP). The event of an
  entry sent more than an hour after it happened carries `sent_late`.

**Reads: the last-read data on the device** (`src/lib/query-persist.tsx`,
`query-cache-store.ts`). The query cache is saved to IndexedDB
(`yam-cache`) per user two seconds after it changes and restored before the
pages render, so the log, crew, maintenance and hours of rest show as last
seen when the server cannot be reached; fresher server data always wins.
Kept for 14 days; deleted on sign-out.

**The app itself: a service worker** (`public/sw.js`, registered in
production only). Pages are network first with the last `index.html` as
fallback, so a deploy is picked up as soon as there is signal; `/assets/*`
(content-hashed) are cache first. It never touches Supabase or any data.
`vercel.json` serves `sw.js` with `no-cache`.

Verified: unit tests (`src/lib/sync.test.ts`: sent with signal, kept with
its id without, refused not kept, replace, oldest first, stop when the
signal goes, refused kept with the reason, never another person's); a
browser run (write an entry and a day offline, both in IndexedDB; close the
app; reopen with signal: the entry sent once with its id, the day refused
for want of a reason, resent from the outbox with one; with the server
unreachable the last-read log still shows); a production build opened with
the network off loads from the service worker; on the live database the
same client id twice records one entry and the old signature is refused.

## 43. The electronic Oil Record Book, Part I (migration 039)

MARPOL Annex I, regulation 17: ships of 400 GT and above (oil tankers from
150 GT) keep an Oil Record Book; smaller yachts often keep one voluntarily.
Part I records machinery space operations under the codes of the IMO
guidance (MEPC.1/Circ.736/Rev.2): A ballasting/cleaning fuel tanks, B dirty
ballast discharge, C sludge collection and disposal, D manual bilge water
discharge or transfer, E automatic bilge discharge, F oil filtering
equipment condition, G accidental or exceptional discharges, H bunkering,
I other operations and remarks. `src/lib/oil-record.ts` holds the codes and
item numbers (11.1, 12.3, 26.2...) with what each asks for; the form shows
the items of the chosen code and sends only those filled in.

`orb_entries`, kept to the IMO guidelines for electronic record books
(MEPC.312(74)):
- **Numbered** in one unbroken sequence per vessel, assigned by the server
  under a lock, so a missing number would show.
- **Signed** by the member who made the entry (name, role, time) and
  **countersigned** by the master (`action_master_sign_orb`: every entry
  made so far, like signing a page). Only the captain countersigns.
- **Never deleted or overwritten** (no write grants on the table). A wrong
  entry is struck through by its maker or the master, with the reason, and
  stays legible; the correction is a new entry with `corrects_id`, and one
  cannot be recorded until the wrong entry is struck.
- Quantities in m3 (tonnes for bunkers); a bunkering entry must state one.
- A code G entry (oil discharged by accident) is also written in the log as
  a SAFETY entry: it is an incident as well as a record-book line.
- Written in the engine room, so it goes through the offline outbox like
  the log (`client_id`; a repeat returns the first entry).
- Prints in the book's layout (No., date, code, item, record of operations
  and signature, master's signature) for port state control.
- Not agent-writable: it is a signed legal record, entered by the person
  signing. The agent reads it through the registry (`ORB_ENTRY`).

Verified in a rolled-back transaction on the live database (inside the
Lucky Bird logbook, left as it was): sequence 1-4; the engineer's signature
carries name and role; a repeated client id returns the first entry; a
bunkering entry without quantity, a blank item and litres are refused; a
correction before striking is refused; strike then correct works; code G
appears in the log; the engineer cannot countersign, the master signs all
four once and a second time finds nothing; direct delete and update are
denied; the owner's rep cannot write the book.

## 44. The money in the ontology: ledger and Revolut import (migration 040)

Owners of the yachts YAM serves typically run the boat out of a Revolut
Business account and a pile of receipts, with no accounting system. Yacht
management firms (Voly and others) hold the operating float and sell the
owner a cost report. YAM already has what that report lacks: the thing each
payment was for. So the ledger records every bank transaction against an
object of the model, and the cost of ownership falls out of it (per work
package, per system, per bunkering, per day in port).

Plan, in three steps: **F1** (this) the ledger and the CSV import; **F2** a
direct Revolut Business API connection (accounts and transactions synced,
no export); **F3** refit milestone payments held and released against the
model (work package done, inspection passed, NCR closed). F3 moves real
money only through a licensed partner (escrow / safeguarding); until a
contract exists the model records agreements, milestones and approvals, and
the money stays in the owner's bank.

Tables (all RLS by `can_read_finance(vessel, project)`: OWNER, OWNERS_REP or
CAPTAIN on any project of the vessel, or of a property project):
- `finance_accounts` — one per account and currency (a Revolut EUR and GBP
  pocket are two accounts). Kept by vessel, so every project of the boat
  sees the same ledger.
- `finance_transactions` — as the bank said it, with the raw row. Never
  edited by people. A re-import adds nothing (unique account + external
  id); a row the bank changed (pending → completed, reverted) is updated and
  the before/after kept.
- `finance_allocations` — amount + category + optionally an object
  (WORK_PACKAGE, DEFECT_RECORD, CHANGE_ORDER, INSPECTION_EVENT, PROJECT,
  PART, SERVICE_RECORD, ORB_ENTRY, LOG_DAY, CREW). Split allowed; the total
  cannot exceed the transaction; the object must be on the same asset.
  Removed with a reason, never deleted.
- `finance_imports` — file, source, counts. `finance_receipts` — file name,
  sha256, size, path in the private bucket `finance-receipts`.
- `finance_events` — the before/after of every finance change. Finance
  writes go **only** here, not to `world_model_events`, which crew read.

Reads: `finance_summary(project, from, to)` (month × category × currency,
with UNALLOCATED_OUT / UNALLOCATED_IN for money not yet put against
anything) and `finance_by_object(project)` (spent/received per object, all
time).

Receipts: the bucket has no storage policies on purpose (crew read the
project documents bucket; they must not read the owner's). The
`finance-files` Edge Function checks with the caller's JWT that they can see
the transaction, hashes and stores the file with the service role, then
registers it through `action_attach_receipt` as the caller; GET returns a
5-minute signed URL.

Client: `src/lib/revolut-csv.ts` reads business and personal exports
(columns looked up by any name they have had; "Payer" in a business export
is the cardholder, not the merchant, so the counterparty comes from the
description; personal exports have no id, so a fingerprint of the row
stands in). `src/lib/finance-match.ts` suggests what a payment was for
(bunkering in the Oil Record Book within two days, exact change-order
amount, the work package's contractor, a marina on a day in port); nothing
is allocated until a person confirms. Page `/app/finance`, in the nav for
the three finance roles only.

Agent: `get_finance` (refuses for other roles rather than returning an
empty ledger); `action_allocate_transaction` is agent-usable, the other
finance actions are not. The agent records payments, never makes them.

Verified: migration steps tested in rolled-back transactions on the live
database (Lucky Bird refit and logbook); browser test against a mocked
backend (add account, import a business CSV with a GBP row left out, fuel
suggestion → ORB entry, a yard payment split into two allocations, one
removed with its reason, summary and cost by object, re-import adds
nothing, crew get the private message and no finance calls).
**Not yet verified with a real Revolut export:** column names follow
Revolut's documented exports; check the first real file and adjust.

## 45. Revolut Business connected straight to the ledger (migration 041)

F2 of the finance plan (§44). The owner connects the Revolut Business
account once; accounts and transactions then arrive by themselves, through
the same import as a statement upload (`finance_import_rows`, shared by
`action_import_transactions` and the sync), so a CSV row and the synced
transaction meet on one row: both carry Revolut's transaction id.

**Read only.** Consent asks for scope READ. The connection can see
accounts and transactions; it cannot make a payment.

How Revolut's Business API is connected (no "sign in with Revolut"):
1. `create` — the `revolut` Edge Function makes an RSA 2048 key pair and a
   self-signed X.509 certificate (`supabase/functions/revolut/revolut.ts`,
   a minimal DER writer; OpenSSL verifies it in the unit test). The private
   key goes to Supabase Vault; the certificate is downloaded by the owner.
2. In Revolut Business (Settings → APIs → Business API) the owner uploads
   the certificate with the redirect URI `https://yam.limited/app/finance/revolut`
   and gets a client ID, pasted back (`client_id`).
3. The owner approves read access on Revolut's page; Revolut returns to
   `/app/finance/revolut?code=`, which hands the code to `exchange`. The
   server signs a client assertion (RS256 JWT: iss = redirect host, sub =
   client id, aud = https://revolut.com), trades the code for tokens, keeps
   the refresh token in the vault, registers a webhook
   (TransactionCreated, TransactionStateChanged) and keeps its signing
   secret in the vault, then syncs a year back.

Sync: refresh → access token; `/accounts` (each active account maps to a
ledger account: already linked, else the one unlinked Revolut account of
that currency on the asset — so a statement imported by hand dedupes — else
a new one); `/transactions` from the last sync minus 3 days, paged 1,000 at a
time; one row per leg (fee in the amount, as the CSV's "Total amount"; the
whole transaction kept as `raw`). Imports run one per account at a time
(advisory lock), so webhooks arriving together cannot race.

Webhook: `revolut?webhook=<connection id>`, verify_jwt off. Accepted only
with a valid `Revolut-Signature` (HMAC-SHA256 of `v1.{timestamp}.{body}`)
and a timestamp within 5 minutes; the payload is not trusted, it only
triggers a sync that reads from Revolut. People are authenticated inside
the function (auth.getUser), then checked with their own session:
`finance_connect_check` / `finance_connection_check` (owner and owner's rep
connect, approve and disconnect — `action_connect_bank`; the captain sees
the state and can Sync now).

Storage: `finance_connections` (state, client id, certificate, last sync,
last error; finance readers only, written only by the service role through
`finance_connection_update`, which allows only state fields and logs every
change to `finance_events` with before/after). `finance_connection_secrets`
maps PRIVATE_KEY / REFRESH_TOKEN / WEBHOOK_SECRET to vault ids; no grants
to the browser at all. Disconnecting deletes the webhook at Revolut and
overwrites each secret with nothing (`finance_secrets_revoke`); the
connection row, its history and every transaction stay. Machine actors are
named in the record ("Revolut sync", "Revolut (webhook)") through the
`yam.actor_name` setting read by `finance_actor_name()`.

Verified: unit tests (certificate read and self-verified by OpenSSL and
matching the key; JWT claims and signature checked against the
certificate; webhook signature accept/refuse incl. replay; leg mapping);
the database side in a rolled-back transaction on the live project
(stranger refused, service functions and secrets closed to the browser,
certificate immutable, re-sync dedupes and records a bank-side change,
statement path intact, revoke empties the secrets, nothing in the shared
log); browser test of the whole flow against a mocked function (certificate
download, client id, Revolut's page simulated, return with a code, first
sync, Sync now, disconnect with reason, captain can sync but not manage).
**Not yet verified against Revolut itself:** endpoints, field names and the
webhook signature format follow Revolut's documentation; connect the
sandbox first (choose "Revolut sandbox" when connecting) before the live
account.

## 46. Refit payments released against the model (migration 042)

F3 of the finance plan (§44). A refit is paid in stages; each stage
carries conditions the model checks (`payment_condition`):
WORK_PACKAGE_COMPLETE, INSPECTION_PASSED (a conditional pass counts and
says so), NO_OPEN_NCR on a work package, CHANGE_ORDER_APPROVED, DATE, and
MANUAL (a sentence the approver confirms). A stage goes PENDING →
RELEASE_REQUESTED (the yard's PM, or the owner's rep) → APPROVED (owner
side: every checkable condition met, or an override with a reason; the
conditions as they stood are stored with the approval; rule BOTH needs one
OWNER and one OWNERS_REP, two people) → PAID (the owner's payment, picked
from the ledger, is matched to the stage and its amount allocated REFIT to
the stage's work package, through `action_allocate_transaction`). "Not yet"
sends it back with a reason; a stage is cancelled with a reason, never
deleted. A plan is DRAFT until agreed; once ACTIVE its stages, amounts and
conditions are fixed. It closes when every stage is paid or cancelled.

**Who holds the money.** `holder = OWNER_ACCOUNT`: the money stays in the
owner's own account until they pay it; YAM records the agreement, the
checks, the approvals and the payment. `PARTNER_ESCROW` exists in the
schema and is refused with an explanation: YAM is not licensed to hold
client money, and real escrow (funds released by these approvals) needs a
contracted, licensed escrow or safeguarding partner. This is the piece to
build next commercially, not technically: the approvals and conditions
here are what such a partner would act on.

Visibility: `payment_can_read` — finance readers (owner, owner's rep,
captain) and the project's YARD_PM. The yard sees its plan, stages,
conditions and the names/times on each stage, never the owner's ledger.
Every change is in `finance_events` (before/after), not in the shared log.
Page `/app/payments` (nav: the four roles, refit projects). The agent
reads stages through the registry and may ask for a release
(`action_request_release`); approving and recording payment are people's.

Verified on the live database in a rolled-back transaction (Lucky Bird
refit, temporary members): escrow refused; crew sees nothing; the yard
sees the plan and can ask but not approve; an unmet condition blocks
approval without a reason; the same person cannot approve twice; under
BOTH the rep's approval waits for the owner's; an incoming transaction is
refused as payment; the payment allocates 10,000 REFIT to the work package
and closes the plan; 8 private events, none shared. Real data showed the
NCR condition working: WP-MECH-001 has an open NCR. Browser test against a
mocked backend: plan, stage with a work-package and a manual condition,
agree, yard asks, rep approves with override and confirms the manual
condition, payment picked (the yard's transfer offered first, the marina
charge not offered), plan shown as all paid; crew locked out.

## 47. The asset is a boat, a building or an aircraft (migration 043)

Step A1 of taking the model beyond boats (plan: A1 assets of any kind; A2
a building in use — maintenance, money, payments — like a boat's logbook
project; A3 aircraft: registration, maintenance-check projects, a tech log
of flights with hours and cycles).

`vessels` is now the **asset** record, with `asset_kind` VESSEL | BUILDING |
AIRCRAFT and kind-specific `details` (jsonb). The table and every
`vessel_id` keep their names: RLS, functions and indexes all scope by them,
and renaming would change nothing but risk. In the app, docs and agent it
is "the asset"; the registry's VESSEL type is labelled Asset.

- Details are checked per kind (`asset_details_spec`, `clean_asset_details`):
  BUILDING address, city, postcode, country, cadastral_ref, building_use,
  floor_area_m2, plot_area_m2, floors, units, energy_class, latitude,
  longitude; AIRCRAFT registration, manufacturer, model, msn, category,
  engines, engine_model, mtow_kg, seats, base, operator, type_certificate.
  Unknown keys ("adress") and non-numbers are refused; text is trimmed;
  "" removes a key. A boat's LOA/beam/draft/hull/flag/class stay columns.
- `project_asset_kind(type)`: PROPERTY → BUILDING, otherwise VESSEL (A3 adds
  the aircraft types).
- `action_set_project_asset(project, name, details, year_built)` records or
  updates the building (merge). When a building is first recorded,
  whatever the project held on its own moves onto it: parts, spaces,
  connections (re-homed, `project_id` → `vessel_id`), and its finance
  accounts, transactions, bank connections and payment plans are tied to
  it. Logged as ASSET_CREATED with the counts moved.
- Boat-only actions refuse other kinds (`require_vessel_kind`):
  `action_set_project_vessel` and `action_open_logbook`.
- UI: the Project page shows "The building" card (AssetCard) on a property
  project, with its form; the boat logbook card is shown for boats only;
  Finance and Parts word themselves by asset kind (`src/lib/asset.ts`).

Verified on the live database in rolled-back transactions on the real
property project (H&C Estate): typo and non-number details refused; boat
action refused on the property; building created with clean details;
a part recorded before the building moved onto it; merge and removal of
details; new parts land on the building; the boat project unchanged; a
building cannot open a boat's logbook. Browser test of the card and form
(create with details and year, then clear a field and add another).

## 48. A building in use (migration 044)

Step A2. A building gets what a boat's logbook project gives a boat: a
record between renovations. `action_open_in_use(from_project | building
name)` opens an OPERATIONS project "<name> · In use" on a BUILDING asset
(owner or owner's rep only; one per building; refused on a boat or a
project with no building). Its parts, intervals, services, money and NCRs
hang on the building (vessel_id), so the property project and the next
renovation see them. OWNER may now record services and readings (a
building has no captain).

App: navigation is chosen by project type *and* asset kind
(`navItemsFor(type, role, kind)`, `homeFor`, `pathFits`): a building in
use shows Agent, Maintenance (home), Project, Parts, NCRs, Finance,
Documents, My Items, Messages, Team — no log, crew, rest or Oil Record
Book; the phone bar is Maintenance, Parts, Agent, Finance. The boat-only
pages are wrapped in `BoatOnly` and send a building to its home. The
property's Project page has "The building in use" card (open / go to);
the switcher says "In use" and shows a house.

Maintenance on an empty building offers the usual checks
(`src/lib/building-checks.ts`): boiler service (1 y), combustion and
efficiency (2 y), air conditioning (1 y), chimney/flue (1 y), roof (1 y),
gutters (6 m), RCD test (6 m), electrical inspection (5 y), water heater
(1 y), windows and doors (1 y), smoke/CO alarms (6 m), extinguishers
(6 m). Ticked ones become ordinary intervals on parts created under the
starter systems (+ Safety). Stated as common practice, not any country's
rules. A service recorded on a building also lands in its log entries, a
diary for later.

Verified on the live database (rolled back, real property project):
refused before the building exists, opened once, refused twice and on a
boat; a yearly boiler service last done 2025-09-01 shows OVERDUE, recorded
today it becomes OK until 2027-10-11; the part is seen from the property
project. Browser test (mocked): open from the property, land on
Maintenance with the building nav, add 11 checks (15 parts under 6
systems, both boiler checks on one boiler), /app/logbook redirects home.
Not yet: meter readings for a building (electricity, water, gas) still
use the hours form's wording.

## 49. Aircraft and the tech log (migration 045)

Step A3, the third kind of asset.

- Project types AIRCRAFT_CHECK (a maintenance check or inspection; phases
  INDUCTION → SURVEY → REMEDIATION → FUNCTIONAL_TESTS → RETURN_TO_SERVICE →
  DELIVERED) and AIRCRAFT_REFURB (INDUCTION → STRUCTURAL → SYSTEMS →
  INTERIOR → FUNCTIONAL_TESTS → RETURN_TO_SERVICE → DELIVERED); disciplines
  AIRFRAME, POWERPLANT, AVIONICS (+ the shared ones and PAINT); documents
  CRS, AIRWORTHINESS_REVIEW (ARC), TECH_LOG; root causes CORROSION,
  FATIGUE. `project_asset_kind` maps both to AIRCRAFT.
- The aircraft is recorded with `action_set_project_asset` (registration,
  manufacturer, model, msn, engines, mtow_kg, ... and `hours_at_entry`,
  `landings_at_entry`: what the airframe had when its record started here).
  No class society; the 3D hull view is for boats only.
- The tech log: `action_open_tech_log(project)` opens "<name> · Tech log"
  (an OPERATIONS project; owner, owner's rep or captain). `aircraft_flights`
  holds each flight: date, departure/arrival, block off/on, takeoff/landing
  (optional), landings, PIC, remarks, client id (a retry records once).
  Checked: block on after off, at most 20 h, not in the future, takeoff and
  landing both or neither and inside the block.
- Total time = hours at entry + each standing flight's airborne time
  (block time when takeoff/landing are not given); landings likewise
  (`aircraft_totals`). After every flight the **Airframe** part (created
  if missing) gets an hours reading equal to the total time at that
  flight, so hour-based intervals on it ("100-hour inspection") come due
  through the same `service_due` as a boat's engine. A flight entered out
  of order, or voided, makes the server re-record the readings after it
  (`aircraft_rerecord_hours`): the old ones are voided with the reason,
  new ones recorded. A flight is never edited.
- App: `/app/tech-log` (times in UTC, a flight past midnight rolls to the
  next day; From pre-fills with the last arrival), nav Tech log →
  Maintenance → Project, Parts, NCRs, Finance, Documents...; plane icon
  and "Tech log" in the switcher; "The aircraft" card and "The tech log"
  card on the check project; aircraft starter systems (Airframe,
  Powerplant, Propellers, Landing gear, Flight controls, Fuel, Electrical,
  Avionics, Cabin, Emergency equipment). The agent records flights
  (`action_record_flight`) and reads them as FLIGHT objects.

Not yet: intervals in cycles (landings are counted, but `service_due`
works in hours and days), per-engine times (an engine change), and
offline flight entry.

Verified on the live database (rolled back): a check project starts at
INDUCTION with its ladder; the boat action is refused on an aircraft;
three flights entered out of order give 1,204.5 h / 904 landings with
readings 1201.5, 1202.5 (late entry), 1204.5 and the stale one voided;
voiding the late flight leaves 1,203.5 h with readings 1201.5, 1203.5; a
100-hour inspection last done at 1,150 h on 1 Oct shows 53.5 h used and
46.5 h left; block on before off and flights on a non-tech-log project
are refused. Browser test (mocked, browser in Rome time): aircraft
details, open the tech log, a 23:40–01:20 UTC flight sent as UTC across
midnight, totals, void with reason.

## 50. Boats only, for now (Nov 2026, PR #63)

The product is shown as boats only while buildings (043–044) and aircraft
(045) wait. Nothing was deleted: `src/lib/features.ts` decides which asset
kinds the client shows.

- `ProjectContext` filters the project list with `projectIsShown()`
  (`assetKindOf()`, so a PROPERTY project with no asset recorded counts as a
  building). A stored selection pointing at a hidden project falls back to
  the first boat project.
- `CreateProjectForm` offers only the types `projectTypeIsShown()` allows.
- The building/aircraft pages already redirect when the active project is a
  boat (`BoatOnly`, `TechLogPage`), so hiding the projects hides the pages.
- To show everything again: `VITE_SHOW_ALL_ASSET_KINDS=true` in Vercel, redeploy.
- Not hidden: the agent's system prompt still knows about buildings and
  aircraft (it only brings them up if asked); the database and Actions
  still accept them.

## 51. The landing page: the logbook is part of the ontology (Nov 2026)

The Digital Logbook was advertised as a separate product (digital-logbook.com)
from the Hero, About, Contact and Footer, and as its own section. Since
migration 032 it lives inside YAM, so:

- `DigitalLogbook.tsx` is now the "In service · the same record" block inside
  the Refit Intelligence section (`id="logbook"` kept), each feature tagged
  with the ontology type it is recorded as (LOG_DAY, CREW, REST_RECORD,
  READING, SERVICE_INTERVAL, ORB_ENTRY...).
- Hero and About link to `#logbook`; Contact and Footer to `/ontology`. The
  /ontology hero names log days, rest hours, readings and ORB entries.

## 52. The agent beside every page (Nov 2026, PRs #64–#65)

The agent used to live only at `/app/agent`. It is now present everywhere,
and all three surfaces share one module, `src/components/agent/`:

| File | What |
| --- | --- |
| `thread.ts` | Turn types, sessionStorage thread per project, `INVALIDATE_ON_CHANGE`, `prettyTool` |
| `useAgentThread.ts` | Ask / stop / clear; cache refresh after an Action. Used by the console and the dock |
| `AgentReply.tsx` | `LinkedText` (number chips, bold, bullets) and `CascadeChain` |
| `page-context.ts` | Per-route label, suggestions, and the record's type + id; `openAgent(prompt?)`; `routeForObject()` |
| `AgentDock.tsx` / `AgentDockPanel.tsx` | Floating *Ask YAM* (⌘J / Ctrl+J), non-modal sheet, lazy panel |
| `AgentBrief.tsx` | "Today's brief" on the dashboard and the logbook |
| `notes.ts` | `agent_notes` reads, live subscription, seen/unseen, the email opt-in |

- **Page context** travels as a bracketed note ahead of the question
  (`withContext()` in `agent-client.ts`), written for the model: "this" means
  the record whose type and id are named, read it with `get_object` first. The
  stored thread keeps only what the user typed, and the `agent` Edge Function
  did not change. The note is dropped rather than push a prompt past 2,000
  characters. Tests: `src/lib/agent-context.test.ts`.
- **One conversation:** the dock and the console read and write the same
  `yam.agent.turns.<projectId>`; the dock hides on `/app/agent`.
- **Records open inside the dock** (as in the console): tapping a number in a
  reply, in the "Recorded" chain or in a notice opens `ChatObjectPanel` under
  it, where the record can be read and acted on (status, decision, impact).
  Several can be open at once. The panel's "open the full record" button
  closes the dock first (`onOpenFull`), since on a phone the page would
  otherwise sit hidden behind it. Before this, a tap navigated to the page
  behind the dock and looked like it did nothing.
- **The brief** prefers today's BRIEF note from the morning run (§53); if
  there is none it asks the agent from this device, once a day per project
  (`yam.agent.brief.<project>.<date>`), with an in-flight map so remounts do
  not double-ask. Refresh asks again.

## 53. The agent speaks first (migration 046, `agent-watch`)

```
world_model_events ──trigger──▶ agent_watch_call() ──pg_net──▶ agent-watch ──▶ agent_notes ──realtime──▶ app
pg_cron 05:30 UTC ──────────────▶ agent_watch_call({mode:"morning"}) ──▶ briefs, payment notes, email
```

- **`agent_notes`**: kind NOTICE or BRIEF; audience ALL or MONEY (MONEY only
  where `payment_can_read()`); title, body, suggestion (a next question), the
  object it is about, `refs` (number → {type,id,label}) so the app links the
  numbers, `dedupe_key` (one per event / per project per day / per stage per
  day). Read-only to members; only the service role writes. In realtime.
- **Trigger** `agent_watch_after_event` fires on root events only
  (`cascade_from_event_id is null`): DEFECT_CREATED, DEFECT_RAISED,
  DEFECT_IMPACT_AMENDED, CHANGE_ORDER_CREATED, APPROVAL_REQUESTED,
  INSPECTION_COMPLETED unless PASS, WORK_PACKAGE_STATUS_CHANGED to ON_HOLD.
  It swallows its own errors: a note is never worth failing a write. pg_net
  sends after commit, so cascaded rows exist when the function reads.
- **`agent-watch`** (`supabase/functions/agent-watch`, `verify_jwt` off):
  checks `x-agent-watch` against the Vault secret (`agent_watch_secret()`,
  service role only; generated in the migration, never leaves the project),
  reads the record around the event with the service role, and makes one
  Claude call (Opus 5.5, structured JSON output, effort low for notices /
  medium for briefs, server-side refusal fallback `"default"`). It answers
  202 at once and finishes with `EdgeRuntime.waitUntil`.
- **Morning**: per project, a brief from open NCRs, pending approvals and
  change orders, packages late or due in 7 days, inspections in 7 days,
  certificates expiring in 60, open action items, service due, and the last
  24 h of events. A quiet project gets none. A MONEY variant only when
  payment stages are due in 7 days or overdue, plus a note per stage.
- **Email**: `project_members.agent_brief_email` (default **off**), set by the
  member with `set_agent_brief_email()` from the switch on the brief card.
  Sent through Resend (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`); money roles
  get the MONEY variant when there is one.
- **App**: a toast for each new notice with *Ask*, a count on *Ask YAM*, a
  *Noticed* list in the dock.

Operations:

```sql
-- Run one project's morning now, no email, and wait for the result
select public.agent_watch_call(jsonb_build_object('mode','morning','project_id','<uuid>','email',false,'wait',true));
-- Re-run a note for an event
select public.agent_watch_call(jsonb_build_object('mode','event','event_id','<uuid>','wait',true));
-- What came back (pg_net keeps responses briefly)
select status_code, content, error_msg from net._http_response order by created desc limit 5;
-- Pause the morning run / resume it
select cron.unschedule('agent-watch-morning');
select cron.schedule('agent-watch-morning', '30 5 * * *', $$select public.agent_watch_call('{"mode":"morning"}'::jsonb)$$);
-- Stop event notes without a migration
alter table public.world_model_events disable trigger agent_watch_after_event;
```

Verified live (17 Nov 2026): a note on NCR-2026-001 and Lucky Bird's brief
written through pg_net; a ping returns 200. Not verified: the email (nobody
opted in yet). pg_net was first created in `public` and moved to
`extensions` after the security advisor flagged it.

Cost: one short call per qualifying event and one or two per active project
per morning. Not yet: web push (needs a service worker; the app has none),
per-user briefs (the brief is per project and audience, not per person).

## 54. The 3D view, dressed (Nov 2026)

`VesselScene.tsx` only; placement in `vessel-model.ts` is unchanged.

- The drawn hull is built locally (`hullRing`): flare with a little
  tumblehome, a teal boot stripe at the waterline, antifouling below, its own
  deck, vertex-coloured physical material at 0.32 opacity so the parts stay
  visible. Sailing yachts get a fin keel with bulb, a spade rudder, mast,
  boom and stays (`Rig`).
- Studio light: hemisphere + key + fill, and an `Environment` made of
  `Lightformer`s (nothing is downloaded). A radial backdrop per theme, a sea
  disc at the waterline, an infinite floor grid under the keel and a
  one-frame `ContactShadows`.
- Spaces and connections are quieter until something is picked; parts are
  satin, `RoundedBox` at real size; the picked part gets a pulsing
  `SelectionHalo`; labels are glass pills.
- A slow turntable (`autoRotate`) until the first touch, and never while
  something is picked or the layout is being edited.
- Chunk: `VesselScene` 888 → 960 kB.

## 55. The public site, reworked (Nov 2026)

The landing read as a generated template: four grids of icon cards, a teal
gradient, counters, fade-ins everywhere and copy any brokerage could sign
("Comprehensive Yacht Management", "Seamless"). It is now a drawing office.

- **Design layer** `src/components/landing/landing.css`, scoped: `.landing`
  paints paper and ink, `.landing-vars` only brings the variables and classes
  (navbar and footer, which also sit on /ontology). One markup colour (the
  surveyor's red), Source Serif 4 for what we say, IBM Plex Mono for what we
  label, both self-hosted with @fontsource. Light and dark.
- **No pictures.** A first version drew hull lines in place of photographs;
  the owner found them ugly and they were removed. The hero is type only.
- **The ontology as a graph** (`landing/OntologyMap.tsx`, section `#graph`):
  18 object types in five groups (people, the project, the work, the asset,
  in service) joined by the link names stored in `ontology_links`. Hover or
  tap a type to light its links and list them in words; until someone does,
  it tours NCR, Part, Log entry, Project, Change order. Positions were found
  by clipping every link against every other node's box, so no edge runs
  under a node it does not belong to (re-check with any change of nodes or
  links). On a phone it scrolls sideways at a readable size.
- **Home** (`pages/Index.tsx`): Hero ("Your refit, on the record.", "Sardinia
  based · operating worldwide") → Experience strip (America's Cup, SailGP,
  Volvo Ocean Race, J-Class, Offshore sailing, superyacht regattas: names, no
  logos) → Method → The ontology graph → The record (an illustrated morning in
  a yard, the agent's brief, the logbook; labelled as an illustration) →
  References (J-Class, Offshore sailing: five Atlantic crossings and one
  Pacific through Point Nemo, Aragon 72, SY Sonny, a 115-footer, schooner
  Adix; scope only) → Why YAM (kinds of service compared, not named firms) →
  Behind YAM (a background, not a CV) → Contact → Footer. `/#section` links
  scroll on arrival. Perini Navi is no longer mentioned, on the page or in the
  JSON-LD.
- **Sardinia concierge** has its own page, `/sardinia` (in the sitemap).
- **/ontology graph fix**: types beyond the 14 hand-placed cells used to stack
  on two spots; they now fill rows of four below and the canvas grows.
- Removed: `Services.tsx`, `RefitIntelligence.tsx`, `landing/HullLines.tsx`,
  the counters and the personal credential cards.
- Not yet: /ontology still has the old gradient hero; an Italian version.

## 56. One design system for the site, /ontology and the app (Nov 2026)

The public site, /ontology and the app had three looks: paper and ink, a
navy-to-teal gradient, and the app's cool blue-grey with rounded cards. They
now share one set of tokens in `src/index.css`:

- **Neutrals**: paper (`--background 40 30% 97%`) and ink (`216 45% 13%`),
  inverted in dark mode (`216 32% 7%` / `40 22% 91%`). `--primary` is ink, so
  primary buttons are ink on paper (paper on ink in dark).
- **Accent**: the deep sea teal (`196 48% 34%`; `196 50% 60%` dark), the app's
  colour for what you act on and for the agent. The public pages add the
  surveyor's red for marks (`landing.css`, `--mark`).
- **Type**: Source Serif 4 for `h1`/`h2` everywhere (a base rule), IBM Plex
  Mono for `font-mono` (record numbers) and the public pages' labels; both
  self-hosted with @fontsource, imported once in `index.css`. Tailwind
  `font-serif` / `font-mono` map to them.
- **Radius**: `--radius 0.3rem`: drawn, not inflated.
- **Sidebar**: ink, with the sea teal for the current page.
- `/ontology` has the drafting-paper hero (no gradient) and the stats as
  labels; `/login` is a sheet on drafting paper in the same style.
- Removed CSS helpers nothing used any more: `hero-gradient`, `cta-gradient`,
  `wave-decoration`, `section-muted`, `card-elevated`, `feature-card`,
  `stat-card`, `icon-container`, `nav-link`.

Checked in a local harness (the real shadcn components and sidebar colours,
light and dark), and on /ontology and /login. The signed-in pages were not
seen with live data from the sandbox.

## 57. The owner's side may write the log (migration 047)

The owner's rep opened Lucky Bird's logbook and found every field disabled:
since migration 032 only CAPTAIN and CREW could run `action_record_log_day`
and `action_add_log_entry`, and the reason was one line under the form, below
the fold on a phone.

- Decided with the owner (17 Nov 2026): OWNER and OWNERS_REP may record log
  days and add log entries on any logbook. Entries stay signed with the
  writer's name and in `world_model_events`.
- Unchanged on purpose: hours of rest (`action_record_rest`, captain and
  crew), the Oil Record Book (`action_add_orb_entry`; signing it, the master
  only), striking out an entry (its author or the captain).
- The two Actions check only `require_permission` (no role logic of their
  own), so the change is rows in `action_permissions`.
- The day editor now says why it is read only, at the top of the card.
- Verified on the live database as the owner's rep, in a rolled-back
  transaction: logging 17 Nov succeeded and was signed by name; nothing was
  left behind.


## 58. Trust fixes and the freeze (20 Nov 2026, PR #72, migration 048)

Live usage on 20 Nov: 4 accounts, 1 active in 30 days, no contact inquiries in
60 days. The work moved from widening the product to putting it in front of
people. See ROADMAP "Focus and freeze".

- **Documents store their path (048).** `documents.storage_path` replaces the
  one-year signed URL in `file_url`. `documentUrl()` (src/lib/db.ts) signs a
  10-minute URL when a file is opened; `DocumentOpenLink` opens the tab first
  and points it at the URL once signed (otherwise Safari blocks it as a
  pop-up). `action_register_document` takes `p_storage_path`, refuses signed
  links, and checks the path is in the project's folder (also a CHECK
  constraint). `extract-parts` (v2) downloads by path through the caller's JWT.
  The four existing rows were converted; old signed URLs stay valid until they
  expire, because a signed URL cannot be revoked.
- **Failed queries show an error.** `<QueryError>` + `firstFailedQuery()`
  (src/lib/query-error.ts) on list and detail pages, dashboard, schedule and
  parts import. Logbook, finance and model pages still use their own states.
- **CI** (`.github/workflows/ci.yml`): typecheck, lint, vitest, build, then
  `deno check` / `deno test` on the Edge Functions with
  `--node-modules-dir=none` (the root package.json otherwise makes Deno look in
  ./node_modules). `revolut` is skipped: frozen, with type-only Uint8Array
  errors under TS 5.7.
- **Freeze.** Buildings and aircraft stay hidden (§50). The Revolut Connect
  card is hidden unless `VITE_SHOW_REVOLUT_API=true` or a connection exists.

## 59. The public demo: every visitor gets their own boat (migration 049)

`yam.limited/demo` → "Open the demo" → the visitor is in the app as the owner's
rep on **S/Y Tessera**, a fictional 32 m sloop five weeks into a refit, with
12 work packages, 7 inspections, 5 NCRs, 5 change orders, 4 approvals (two
waiting), dependencies, parts, messages and two agent notes. Dates are relative
to the day of the visit, so the demo is always "live". Everything is fictional
(names, yard, companies use example.com and "(fictional)").

How it works:

- `demo-session` Edge Function (public, verify_jwt off): purges up to 5
  expired sandboxes (Storage files, `demo_purge`, the auth user), creates a
  user `visitor-<16 hex>@demo.yam.limited` with `app_metadata.yam_demo = true`
  (only the service role can set it), calls `demo_create_sandbox`, and returns
  a `generateLink` magic-link token hash. `src/pages/Demo.tsx` exchanges it
  with `verifyOtp({ type: 'magiclink' })`. No email is ever sent.
- The page waits for a click, and robots.txt disallows `/demo`: crawlers that
  run JavaScript would otherwise create a sandbox per visit.
- The visitor has full OWNERS_REP rights on their own sandbox, so the real
  cascade runs (verified: raising a HIGH NCR with a cost created CO + approval).
- Guards (`is_demo_user()` reads the JWT): `require_permission` refuses invites,
  role changes, new projects, logbook, vessel/asset changes, 3D uploads, finance
  and payment release for demo users; `action_create_project` and
  `action_open_*` got `assert_not_demo()` as their first line.
- Cost: `demo_take_agent_turn()` (called by the agent function, v21) allows 15
  turns per visitor and 400 a day in total; `demo_create_sandbox` allows 60 new
  sandboxes an hour; seeding sets `yam.demo_seed` so agent-watch does not fire;
  the 05:30 morning brief now runs per project and skips sandboxes.
- In the app: `AuthUser.isDemo`, a `DemoBanner` above the top bar, no "new
  project" in the switcher, and an "ended, start a new one" screen once purged.

Verified on the live database: seed (1 visible project, 12 WPs, 23 events),
visitor reads through RLS, invite and create-project refused, live cascade,
purge leaves no rows; the deployed function returned a token that
`/auth/v1/verify` turned into a session with `yam_demo: true`; the agent
answered on the demo boat and returned 429 at the cap. Test data removed.

Known limits:

- A demo visitor can still upload a file into their sandbox folder (the
  Storage insert policy is member-based and cannot be changed from SQL). It is
  removed with the sandbox. To block it, add `and not public.is_demo_user()` to
  the `auth_upload` policy in the dashboard (Storage → Policies).
- Expired sandboxes are purged when the next visitor arrives, not on a timer.

## 60. Simulate before you approve (Dec 2026)

An owner deciding a change order sees the project either way before they
decide. `simulateDecision()` in `supabase/functions/agent/schedule.ts` (the one
engine; the app re-exports it) runs `computeSchedule` twice: once with the
change order's days counted as approved, once without it. Every other change
order is left as the plan already counts it, so the difference is this
decision alone. It returns:

- the forecast finish either way, the delta, days past `planned_delivery`, and
  whether the change order's work package is on the critical path;
- the packages whose forecast end moves (with days and critical flag);
- payment stages (ACTIVE agreements) whose WORK_PACKAGE_COMPLETE conditions
  can only be met later, flagged when approving makes them miss their due date;
- the contingency left if every approved change order and this one are paid
  from it (`budget_contingency − approved so far − this`). That is an
  assumption, stated on screen.

A change order not linked to a work package (no NCR, or an NCR with no
package) is reported as "not placed on the plan", never guessed.
`describeDecision()` turns the result into sentences.

Where it shows:

- `/app/approvals`: an "If approved:" line on each pending card and the full
  "What this decision does" panel in the approve/reject dialog
  (`src/components/approvals/DecisionImpact.tsx`, hook `useDecisionImpact` in
  `use-schedule.ts`). Payment stages only for people who may decide.
- Agent tool `simulate_decision` (change order number, UUID or approval
  number). Runs as the user, so payment stages only reach those who may read
  payments. The schedule card is drawn under the reply.
- agent-watch: notes on CHANGE_ORDER_CREATED and APPROVAL_REQUESTED quote the
  simulation (no payment stages: those notes go to everyone).

Verified: Deno tests (critical package moves finish, successors and a stage;
float absorbs a non-critical change; unplaced change order). On the live
"5-Year Survey 2026" data the engine reports contingency correctly and no
movement (the project is long past delivery, so every open package is
already forecast at today). Browser check against a mocked backend:
finish 15 → 24 Mar (+9 d, 4 d late), two critical packages moved, the
"Hull and paint complete" stage made late, contingency −€8,000.

## 61. The agent watches, and brings a fix (migration 050)

The agent used to speak only when an event looked worth a note. Now it
watches for three things that go wrong quietly, and each note can carry a
fix that was simulated before it was written. A person applies it.

**Late parts.** `part_orders` (project, part, the work package that needs
it, supplier, reference, ordered / expected / received, cancel with reason).
Actions `action_record_part_order` and `action_update_part_order` (null
keeps a field; a receipt cannot be in the future; same roles as parts).
Events PART_ORDERED, PART_ORDER_UPDATED, PART_RECEIVED, PART_ORDER_CANCELLED
on the PART. A part arriving on day D is fitted from D + 1, so it is late
when D + 1 is after the package's *forecast* start. Work already under way
is left out. UI: an **Orders** tab on each part (record, Received, Date,
Cancel, and a red line when it is late). The agent reads orders in
`get_parts` with `part_id`.

**New revisions.** `action_register_document_revision`: same doc_number,
Rev.N+1 (or `p_revision`), the old row SUPERSEDED and kept, `supersedes_id`
on the new one. `unique(project_id, doc_number)` became
`unique(project_id, doc_number, revision)` plus one current row per number.
Event DOCUMENT_REVISED. UI: "New rev." on each current row in Documents.
The note lists what the old revision was linked to and the parts recorded
from it (`part_references` / `part_links` still point at the old row).

**Slips.** Each morning, after the brief, `watchSchedule()` runs on every
project with work packages: late parts, critical packages that have not
started, and the forecast finish against `planned_delivery`. One NOTICE per
project, deduped on a signature of what was found (the finish counts by the
week), so a project that stays late is not told so every day.

**Fixes.** `agent_notes.proposals`:
`[{kind:'action', action, params, label, effect} | {kind:'link', href, label}]`.
Today the only Action offered is `action_reschedule_work_package`: start the
package the day after the part arrives, same duration, with the effect on
the finish computed by the engine (`replanAfter` in
`supabase/functions/agent/watch.ts`). The app runs only Actions on its own
allow-list (`NoteProposals.tsx`), links only inside `/app/`, and shows
"Applied" once the record holds the proposed dates. The Action checks the
person's permission as usual.

The trigger fires on DOCUMENT_REVISED, on PART_ORDERED with an expected date
and a work package, and on PART_ORDER_UPDATED when the expected date moved.
agent-watch decides whether a part is late before it calls Claude, so an
on-time order costs nothing.

Verified: Deno tests for the watcher (late part with fix and finish effect;
on-time, received, cancelled, spare and started orders ignored; overdue
delivery; signature stable; quiet plan empty). On the live database, in a
rolled-back transaction: record, refuse expected-before-ordered, move the
date, unchanged on repeat, refuse a future receipt, receive, refuse a
cancel without reason, revise to Rev.1 (old SUPERSEDED), refuse revising a
superseded row, named Rev.B, the five events, crew refused. Browser check
against a mocked backend: the Orders tab flags "1 d after WP-PAINT-001 can
start"; the dock shows the note's fix, and Apply sends
`action_reschedule_work_package` with the proposed dates.

Not yet: "Applied" is worked out from the dates and not stored on the note;
a re-import of a revised drawing as a diff (ROADMAP §9); web push.

## 62. Buildings are back (Dec 2026)

Buildings are shown again for the first house project, Villa Aquila (asset
kind BUILDING, with the PROPERTY project "H&C Estate 1" and the OPERATIONS
project "Villa Aquila · In use"). Aircraft stay hidden.

- `src/lib/features.ts`: `ENABLED_ASSET_KINDS` is VESSEL and BUILDING by
  default; `VITE_SHOW_ALL_ASSET_KINDS=true` adds AIRCRAFT. No env change is
  needed in Vercel for buildings.
- `CreateProjectForm` offers PROPERTY again; the project list shows building
  projects. Nothing in the database changed (section 50 hid them client-side
  only).
- The simulation (§60) and the schedule watch (§61) do not depend on the
  asset kind, so they work on a building project as they do on a refit.

## 63. The demo works for more than one visitor (migration 051)

- **Bug:** `demo_create_sandbox` (migration 049) gave every sandbox vessel the
  same `hull_id` `'DEMO-32-0001'`. `hull_id` is unique, so the second visitor's
  sandbox failed with a duplicate key and `demo-session` returned 503 until the
  first sandbox expired (24 h). In practice the demo worked once a day.
- **Fix (migration 051, applied live):** the hull id is derived from the
  vessel's uuid (`'DEMO-' || first 8 hex chars`). The migration patches the
  function body in place and refuses to run unless the old literal occurs
  exactly once. Verified: two sandboxes coexist; purge still works.
- **Client:** the server refuses 16 actions for demo users (`require_permission`
  and `assert_not_demo`, migration 049), but the app still showed their buttons,
  so a visitor clicked and got an error. `src/lib/demo.ts` holds the same list
  (`DEMO_BLOCKED_ACTIONS`); `usePermissions().can()` now returns false for them
  when `user.isDemo`. Pages with role-only gates (ProjectOverview logbook /
  tech-log / in-use, Payments "ask for release") check `demoBlocks()` too, and
  Finance shows an explanatory card in the demo instead of an empty ledger.
- **Keep in step:** a new demo-blocked action needs adding in both places.

## 64. The home page leads with the software (Dec 2026)

A web designer read the site and could not tell what it sells: a film before
any words, a headline about style ("Your refit, on the record."), trade
shorthand, and five offers side by side (project management, engineering,
CFD, the software, a holiday concierge). The owner chose the software as the
lead, for yacht owners and yacht managers; investors get their own material,
not the home page.

- **Hero** (`Hero.tsx`): "Digital twin software for yachts · For owners,
  managers and captains" / "Your yacht, down to the bolt." (it names the
  part the demonstration clicks) / one paragraph / Try
  the live demo, Book a walkthrough.
- **The demonstration** (`landing/TwinDemo.tsx`): drawn in SVG and HTML, not a
  video. The boat opens into its spaces and parts, a cursor clicks the keel
  bolts and their card comes up, then opens DWG-104 with the bolts marked.
  Boat, part, NCR, CO and WP are the live demo's (migration 049, S/Y
  Tessera), and so are the panel's counts (11 parts, 5 spaces, 12 work
  packages, 4 open findings), the ten part markers and the five space names:
  change the seed and this file together. The drawing is the demo's own
  since migration 052 (see §65); the stage still says "Illustration". Plays only on screen; the three captions under it are
  buttons that jump and hold; reduced motion shows the part card, still.
- **The boat drawing** is a general arrangement in profile. Shell, rudder,
  keel fin and engine pod are the owner's NB-60 design (university thesis, GA
  drawing 5 of 9), scaled to the demo boat (transom x 70, stem x 920, bulb at
  the seed's 4.2 m draft); no lifelines; rig cropped by the frame. The
  interior is laid out for that hull around the demo's five spaces. Line
  weights in `W`. The keel bolts are drawn as on DWG-104 since migration 054
  (§65): bolt 1 at FR 16, then four pairs 350 mm apart, each pair as two
  close lines (seen side-on).
- **Order** (`pages/Index.tsx`): Hero → The twin (`landing/Twin.tsx`, what it
  holds; only what the app does today) → Why YAM (against maintenance
  software and spreadsheets) → Services (refit management, engineering, CFD:
  "Built by people who run refits") → Method → Experience strip → References
  → Behind YAM → Contact.
- **Navigation:** The twin, Why YAM, Services, About; the button is "Try the
  demo". The concierge is linked from the footer only.
- Removed: the intro film (`IntroVideo.tsx`, `public/media/yam-intro-*`,
  10.9 MB). Title, meta description, JSON-LD and `llms.txt` describe the twin.

## 65. The demo boat has the keel drawing (migration 052)

The hero opens DWG-104 on the keel bolts; until now the live demo had no
documents, so a visitor could not do the same.

- **The file:** `public/demo-files/DWG-104-keel-attachment-revD.pdf`, an A3
  sheet drawn by `scripts/make-demo-drawing.py` (reportlab, reproducible
  bytes): plan, sections A-A and B-B, detail C, Table 2, bolt schedule (since 054),
  revisions B-D, title block. It says "fictional demo vessel, not for
  construction" and carries no class society's approval.
- **Why a static file:** one copy serves every sandbox. Storage would need a
  copy per sandbox under its project folder (migration 023's policy), and
  Storage policies cannot be changed from SQL. The row uses
  `documents.file_url`, which the app opens as it is (migration 048).
  `robots.txt` already disallows `/demo*`.
- **Migration 052** patches `demo_create_sandbox` in place, as 051 did:
  DWG-104 rev C (superseded, no file) and rev D (approved, the PDF,
  superseding C); `part_references` for the keel bolts and the keel with the
  boxes the script prints. It also moves NCR-2026-001 from frame 18 to frame
  17 (bolt #4, one bolt per floor from FR 14). Sandboxes made before it keep
  frame 18 and no drawing until they expire (24 h).
- **Keep in step:** if the sheet's layout changes, re-run the script and put
  the printed boxes and the file size in a new migration; the hero's drawing
  (`TwinDemo.tsx`) mirrors the sheet's number, scale, sheet and revisions.
- **Migration 053 (NB-60 keel):** the sheet was redrawn for the hero's NB-60
  fin, at 1:10: nine bolts on the centreline at 200 mm pitch through a
  1850 x 400 mm keel-head flange; bolts 1, 4, 7 through the floors at FR 16,
  17, 18, the rest through the keel bearer. Bolt #4 is still at FR 17, so the
  NCR is unchanged. The part's location is now "Keel sump, frames 16-18".
  053 patches the seed (location, file size 7742, boxes, grid refs, notes)
  and updates the sandboxes that existed. Order of rollout: merge (so the
  site serves the new PDF), then apply 053.
- **Migration 054 (detailed sheet):** DWG-104 now reads like a real keel
  sheet, in an own design (a third-party keel drawing the owner showed was
  used only as a reference for the kind of detail; nothing of it is copied
  or committed). Cast top plate 1750 x 390 x 80 with bosses R65; nine M42 x 3
  bolts tapped 100 deep: bolt 1 on the CL at FR 16, pairs 2/3 to 8/9 130 mm
  either side of it at 350 mm pitch (even numbers to port; 4/5 at FR 17,
  8/9 at FR 18 through the floor caps, 2/3 and 6/7 through the bearers;
  lengths 570 and 470). Views: plan on the plate, section A-A on the port
  bolt row, section B-B at FR 17, detail C (bolt head, 1:4); levels from the
  DWL, Table 2, bolt schedule, general notes. The document title is now
  "Keel attachment: top plate, bolts and floors". 054 patches the seed
  (title, file size 48662, boxes A2-B5 and B1-C5, notes) and existing
  sandboxes. The hero's drawing step mirrors the same views.

## 66. The agent finishes long lists and files dropped photos (Dec 2026, agent v23)

- **Why:** a boat-visit list of ~30 notes on Lucky Bird ran into the Edge
  Function's 150 s wall clock twice. The platform killed the run mid-turn,
  the stream closed without a result, and the console said only "the
  connection closed". About 19 work packages and 7 parts had been recorded.
- **Time budget (`supabase/functions/agent/index.ts`):** the loop keeps to
  `TIME_BUDGET_MS` 125 s. It starts no model turn with under 20 s left and
  aborts a running turn at the budget (a cut turn has run no tools, so
  nothing is lost). It then answers "Recorded so far (N): …" with
  `incomplete: true`. The prompt tells the model to write about ten records
  per turn for long lists. Prompt and history limit: 6000 characters.
- **Auto-continue (`useAgentThread`):** on `incomplete` the console sends
  `CONTINUE_PROMPT`, up to `MAX_CONTINUES` 4 times, and only while each round
  records something. The last round sends `lastRound`.
- **Attachments:** files and photos can be dropped, pasted or picked
  (paperclip) in the console and the dock (`components/agent/Attachments.tsx`).
  Accepted: the bucket's types (JPEG, PNG, WebP, PDF, Word, Excel, text). HEIC
  is refused with a hint. At most 10 files per message.
  - `lib/agent-attachments.ts` uploads each file to
    `<project>/agent-inbox/<ts>_<name>` before sending. If one upload fails,
    the files already uploaded are removed. Photos also get a JPEG preview
    (long edge 1568 px), which is what the model sees.
  - The server keeps only paths in the project's inbox. Photos go to the
    model as images; PDFs (8 MB max, 3 per message) are downloaded as the
    caller and sent as documents.
  - The model files each file with `action_register_document`. The
    dispatcher accepts a `p_storage_path` only if it came with this message,
    files each path once, and takes size and MIME type from the upload.
  - When a request ends with no continuation coming, anything still unfiled
    is filed against the project (PHOTO/OTHER), and its name is returned in
    `unsorted`. The result also carries `filed`; the next round re-sends only
    the files not yet filed.
  - Demo users get no attachment UI, and the server refuses attachments from
    them (sandboxes are purged from SQL, which cannot clear Storage).
- **Known gap:** if the user presses Stop after the upload, the files stay
  in `agent-inbox/` unregistered.

## 67. The decision record (migration 055, Dec 2026)

The audit log says what changed. It did not keep the proposal next to the
decision, so "the owner rejects reschedules that move a critical package
more than a week" could not be read from it. That pairing (what was put to a
person, what it would cost or move, what they decided, how fast and why) is
the structured operational history the twin learns from (ROADMAP principle:
data gravity is the moat).

- **`decisions`** (append-only: `authenticated` may only SELECT, under
  `is_project_member`; rows are written by definer functions only). Columns:
  project, vessel (so the record can travel with the boat), `kind`
  (`OWNER_APPROVAL` | `AGENT_PROPOSAL`), subject (type, id, number), the
  proposal (`proposed_by_agent`, `proposed_by_name`, `proposed_at`,
  `proposal` jsonb, `cost_amount`, `schedule_days`), the decision
  (`outcome` ACCEPTED/REJECTED, `decided_by`, name, role, `decided_via`
  app/agent, `decided_at`, `reason`) and what ran (`executed_action`,
  `executed_params`, `result_event_id`). One decision per approval and per
  note fix (partial unique indexes).
- **Approvals** are recorded by a trigger on `APPROVAL_DECISION` events
  (`decisions_after_event` → `record_approval_decision`), so every path is
  caught: approval queue, change-order page, agent. The proposal carries the
  approval's title, tier, deadline and its change order (cost, schedule days,
  trigger, NCR). The 13 approval decisions already in the database were
  backfilled.
- **Agent fixes:** `action_apply_agent_proposal(note, index, reason?)` reads
  the fix from the note itself, never from the caller, checks it is on the
  allow-list (`agent_proposal_allowed`, same list as `NoteProposals.tsx`),
  runs it with the caller's own permissions and records ACCEPTED in the same
  transaction. `action_dismiss_agent_proposal` records REJECTED with an
  optional reason, and needs the same permission as applying. A fix is
  decided once. `schedule_days` comes from the fix's `schedule_days` when the
  writer gives it, else from its effect text ("(+3 days)", "finish stays").
  Both Actions are in `ontology_actions` with `is_agent_usable = false`: a
  fix is a person's call.
- **`world_model_events.via`**: `agent` when the request carried
  `x-yam-via: agent` (the agent Edge Function's client sets it, v24), `app`
  for a signed-in person, null for system jobs. Set by column default
  (`request_via()`), so no Action changed. Self-declared: it labels the
  caller's own writes and grants nothing.
- **UI:** a fix on a note shows Apply and Dismiss (Dismiss asks "Why not?",
  optional); once decided it shows "Applied · name" or "Dismissed · name"
  from the record. Fixes applied before 055 are still shown as applied when
  the work package holds the proposed dates.
- **Agent:** `get_decisions` (kind, outcome, limit) reads the record; the
  prompt tells it to check it before proposing something like a change
  already turned down.
- `demo_purge` deletes a visitor's decisions first.

Verified on the live database: the backfill (13 of 13); in a rolled-back
transaction as a demo owner's rep: an approval rejected through the agent
header recorded REJECTED with `decided_via` agent, role, reason, cost and an
event with `via` agent; apply moved the package 3 days and recorded ACCEPTED
with `schedule_days` 3 and the result event; a second apply, an index with no
fix and an Action off the allow-list were refused; dismiss recorded REJECTED
with its reason; direct UPDATE/DELETE on `decisions` refused; a non-member
sees none. `demo_purge` still purges a sandbox with decisions. App:
typecheck, lint, 66 unit tests, build. Agent: `deno check`. Not browser-tested
against a backend (the sandbox cannot reach Supabase).

Not yet: a decision on an NCR disposition or a release request; decisions
read across projects of the same vessel (today project-scoped, like the rest
of the refit record); the record shown as a page.

## 68. Offline and the sale handover: what is true today (audit, 19 Dec 2026)

Read from the code and the live database, not from the docs.

**Offline**
- **Writes that wait for signal:** only the logbook family goes through
  `sendOrQueue` (`src/lib/query-hooks.ts`): log days, log entries, hours of
  rest, readings, services, Oil Record Book entries. Every refit write (NCR,
  inspection, work package, change order, approval, document, part, message,
  agent fix) calls Supabase directly and fails without signal.
- **Reads:** the React Query cache is saved to IndexedDB per user
  (`query-persist.tsx`) and restored on start, kept 14 days. The client uses
  the default `gcTime` (5 min) for most queries, so a query no screen has
  used for five minutes is dropped from the cache, and the next save
  overwrites the kept copy without it. In practice the device keeps roughly
  what was opened in the last few minutes online, not the boat's record.
- **Files:** documents and drawings open through a signed URL made on demand
  (10 min, `db.ts`), so none open offline. The 3D model file is a query with
  `gcTime` 30 min and is kept only if it was viewed recently.
- **App shell:** the service worker precaches `index.html` and icons only.
  Route chunks under `/assets/` are cached the first time they load, so a
  page never opened online does not open offline.
- **Agent:** an Edge Function; nothing offline.
- So "works offline" holds for the crew's log at sea. It does not hold for
  the refit record or the twin.

**Handing the twin over at a sale**
- **No owner of the boat.** `vessels` has no owner or members. Every read is
  `is_project_member(project_id)`; a vessel is readable through any project
  on it.
- **The refit record is project-only.** Work packages, NCRs, change orders,
  approvals, inspections, documents, messages, events and now decisions
  carry `project_id` only. Vessel-level records (parts, spaces, connections,
  crew, certificates, logbook, readings, services, finance) carry
  `vessel_id`, but logbook and finance reads still check the project.
- **No way to put a new project on an existing boat.**
  `action_create_project` takes no vessel, and `action_set_project_vessel`
  creates a new vessel when the project has none. Two vessels in the live
  database have two projects each; they were linked by seed SQL, not by the
  app.
- **No transfer, export or handover function** exists (searched the
  database's functions).
- **What a sale looks like today:** invite the buyer to the existing
  projects. They then see everything, including the seller's finance ledger,
  payment agreements and messages; nothing separates what passes with the
  boat from what stays with the seller. The seller keeps access until
  removed (`action_remove_member` needs a reason and refuses to remove the
  last member).

What would make the twin the boat's (not built): an owner of the vessel; a
link from a new project to an existing vessel; a handover Action that marks
what transfers (the twin, parts, maintenance, history, decisions) and what
stays private (finance, messages), ends the seller's access and records the
transfer as an event; an export of the record as files.

## 69. The refit outbox (migration 056, 19 Dec 2026)

Closes the first gap in §68. The three refit writes made walking the boat go
through the device's outbox, as the logbook's do (migration 038):

| Write | Outbox kind | Action | Date kept from the device |
|---|---|---|---|
| Raise an NCR | `ncr` | `action_raise_defect` | `p_discovered_date` (new) |
| Move or close an NCR | `ncr_status` | `action_update_defect_status` | `p_closed_date` |
| Record an inspection result | `inspection_result` | `action_record_inspection_result` | `p_actual_date` |

**Once, however many times it arrives.** Each of the three takes
`p_client_id`. The first call does the work and stores its answer in
`client_writes` (client id, Action, actor, project, answer); a repeat returns
that answer and writes nothing, so one NCR found is one NCR, one closure one
event and one thread message. `client_write_replay()` locks the id for the
transaction, so two copies arriving together run in turn. An id reused for
another Action or by another person is refused. The table is generic: any
Action becomes safe to resend with `client_write_replay` at the top and
`client_write_record` at the end. The logbook keeps its own per-table
`client_id` columns (036, 038).

**How the functions changed.** A function cannot gain a parameter in place
and the tooling does not run DROP, so each old function was renamed
`*_core` (logic unchanged, execute revoked) and a new Action of the old name
wraps it. Agents and the app call the Actions as before; the manifest lists
`p_discovered_date` for `action_raise_defect`.

**On the device.** `useCreateDefectWithCascade`, `useUpdateDefectStatus` and
`useRecordInspectionResult` call `sendOrQueue` and return the server's answer
or `Queued`. The NCR form shows "NCR kept on this device" (no number until it
is sent; any change order and approval are raised then, by the server); the
status and inspection screens say it was kept. The outbox at the top of every
page lists kept writes; one the server refuses on arrival (the NCR was closed
by someone else meanwhile) stays there with the reason.

**Every other write.** `supabase.ts` wraps fetch so a request that never
reached the server fails as "No signal: the server could not be reached.
Nothing was saved or loaded…" instead of "TypeError: Failed to fetch", and
mutations run with `networkMode: 'always'`, so a write without signal fails
at once rather than spinning in memory until the app is closed.

**Reads.** Queries keep `gcTime` 14 days, the same as the saved cache, so the
device keeps what was read rather than the last five minutes of it.

**Still not offline (true on 19 Dec):** photos (an NCR has no photo
attachment yet); documents and drawings (signed URLs made on demand); route
chunks never loaded online; pre-loading a project's record so the device
holds what nobody opened; the agent.

Tested on the live database in a rolled-back transaction: the same NCR sent
twice gives one NCR and one event with the device's date; a status change and
a closure sent twice give two events and one message; an inspection result
sent twice gives one event; an id reused for another Action, or by another
person, is refused; a future date is refused; a call without an id still
works; `client_writes` and the `*_core` functions are closed to
`authenticated`. Not tested in a browser.

## 70. NCR photos, taken without signal (migration 057, 19 Dec 2026)

An NCR is a claim about the boat; the photo is what it is argued from. Until
now an NCR could not carry one.

**Server.** `defect_photos` (NCR, storage path, caption, taken at, size, who
added it, removed at/by/why); members read it, only the Actions write it.
Files go to the existing `project-documents` bucket under
`<project>/ncr-photos/<photo client id>.<ext>`; its policies (migration 023)
already let a member upload into their project's folder, so no Storage
policy changed. The bucket has no update or delete policy: a file, once
uploaded, stays.

- `action_attach_defect_photo(p_storage_path, p_defect_id | p_defect_client_id,
  p_caption, p_taken_at, p_client_id)`: checks the path is in the NCR's
  project folder and the file is uploaded and an image, inserts the row and
  a `DEFECT_PHOTO_ADDED` event on the NCR. An NCR raised on the device and
  not yet sent is named by its client id: the server finds the NCR its own
  answer to that write created (`client_writes`, §69). Same once-only rule.
  Allowed to everyone who may raise an NCR.
- `action_remove_defect_photo(p_photo_id, p_reason)`: marks it removed with
  the reason and a `DEFECT_PHOTO_REMOVED` event; the row and file stay.
  Allowed to whoever added it and to the roles that move an NCR's status.

**Device.** `photo.ts` redraws each photo at most 2048 px as a JPEG (also
turning a HEIC into a JPEG where the browser reads HEIC; elsewhere it says
how to fix the camera setting). The outbox database gains a `blobs` store
(version 2); the file is kept there first, under the photo's client id, and
removed with the outbox item. Outbox kind `ncr_photo`: its sender uploads
the file (an "already exists" answer means an earlier send got through) and
calls the Action. Photos of an NCR still on the device always wait in the
outbox behind it (oldest first), so the NCR lands first.

**Screens.** The Raise NCR form takes photos (camera or library); they are
sent with the NCR or kept behind it. The NCR page has a Photos card: the
server's photos (links valid an hour), the ones still on this device marked
"On this device", Add photos, and remove with a reason.

**Not yet.** Photos already on the server are not kept for offline viewing
(their links expire); captions are only set by code, not in the form; the
agent does not read photos; discarding a kept NCR leaves its kept photos to
be refused on send.

Tested on the live database in a rolled-back transaction: a photo attached
twice with one id gives one row and one event; a photo for an NCR not yet
sent is refused until that NCR arrives, then lands on it; a path in another
project or a file not uploaded is refused; removing needs a reason, works
once and logs one event; direct inserts are refused; a non-member sees none.
Shrinking checked in headless Chromium (4000x3000 to 2048x1536 JPEG, an
unreadable HEIC refused with the fix). Not tested on a phone.

## 71. Signing in from the iPhone home screen (19 Dec 2026)

**The problem.** An app saved to the iPhone home screen keeps its own
storage, apart from Safari's. A link in an email always opens in Safari, so
the magic link signed in Safari and never the home-screen app: the owner
could not get into the installed app at all.

**The fix.** The sign-in email also carries a one-time code. After "Email me
a sign-in code", the login page shows a code field; `verifyCode()`
(`AuthContext`) calls `supabase.auth.verifyOtp({ email, token, type: 'email' })`,
which signs in whatever app or browser the code is typed into. In the
home-screen app the page says to use the code, because the link opens
Safari. The link still works in a browser.

**Needs the email templates to include the code** (Supabase dashboard →
Authentication → Email Templates): `{{ .Token }}` in **Magic Link** (existing
users) and **Confirm signup** (first sign-in of a new address). The templates
live in the dashboard, not in this repository, and the sandbox cannot reach
the Management API to change them.


## 72. Password sign-in (19 Dec 2026)

**Why.** The code from §71 needs `{{ .Token }}` in the email templates, and
Supabase only lets the templates be edited once custom SMTP is set up. Until
then the home-screen app had no way in.

**What.** A password is optional and set by the person themselves:
- `setPassword()` (`AuthContext`) calls `supabase.auth.updateUser({ password })`;
  refused for the demo account and under 8 characters.
- `SetPasswordDialog` (`src/components/auth/`) opens from **Set password** in
  the sidebar and **Password** in the mobile menu.
- `loginWithPassword()` calls `signInWithPassword`; a wrong pair reads
  "That email and password do not match".
- The login page has two modes, link and password. The home-screen app opens
  on password, with a hint: sign in once in Safari or on a computer with the
  link, then choose Set password.

**Needs** the Email provider's password sign-in enabled (the Supabase default).
The better long-term fix is still custom SMTP plus `{{ .Token }}`, which
makes the code from §71 work and lifts the built-in email rate limit.
