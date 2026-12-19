# YAM — what to build next

Written after the 6 Oct 2026 audit (branch `claude/lucid-ptolemy-kj9j7a`).
Ordered by impact over effort. Most items are a day or less.

## Nov 2026 — where things stand

Done 17 Nov (PRs #63–#65, `YAM-KNOWLEDGE.md` §50–54): boats only in the UI
(flag), the logbook shown as part of the ontology on the landing page, the
agent on every page with page context, the daily brief, agent notes on
events and the morning run (migration 046), the 3D view dressed, one agent
module for console and dock.

Next, in order:

1. **Landing page rework** — less generic, more proof (see the review of 17 Nov).
2. **Web push** for agent notes — needs a service worker and VAPID keys;
   phones only get it once the app is installed.
3. **Turn on the morning email** for yourself and check one arrives
   (confirms `RESEND_API_KEY` and the sender domain).
4. Per-person briefs (today they are per project and audience).

## Dec 2026 — from the Airsup comparison

Done 7 Dec: **simulate before you approve** (PR #80, YAM-KNOWLEDGE §60): the
approval queue, the agent and agent-watch show the finish, the packages that
move, the payment stages and the contingency either way. **The agent watches
and brings a fix** (migration 050, §61): late parts against the forecast,
new document revisions, a morning schedule watch; fixes on notes with Apply.

Next: a priced offer on the landing page; more fixes on notes (link two
packages SS instead of FS, chase a supplier as an action item); the revised
drawing re-read as a diff.

Done 19 Dec: **the decision record** (migration 055, YAM-KNOWLEDGE §67):
every approval decision and every agent fix applied or dismissed is kept with
its proposal, cost and schedule effect, who decided, through what, and why;
the agent reads it (`get_decisions`). **Audit** of offline and of a sale
handover (§68): offline holds for the logbook only; the twin cannot yet be
handed to a buyer. Candidates, in order: a refit outbox (NCRs, inspections,
photos) and keeping the twin on the device; vessel ownership plus a handover
Action.

Done 19 Dec: **the refit outbox** (migration 056, YAM-KNOWLEDGE §69): raising
an NCR, moving or closing one and recording an inspection result are kept on
the device without signal and sent when it returns, each once; every other
write says "No signal" instead of hanging; what was read stays on the device
14 days, not 5 minutes. Still not offline: photos (NCRs have no photo
attachment yet), documents, pages never opened online. Next on this line:
NCR photos kept on the device, then pre-loading a project's record when the
device is online.

Done 19 Dec: **NCR photos, offline** (migration 057, YAM-KNOWLEDGE §70):
photos on an NCR, taken with the NCR or added later, shrunk on the phone,
kept on the device without signal and sent behind their NCR; removable with
a reason, never deleted. Next on this line: pre-loading a project's record
(and its photos) while online, so the device holds what nobody opened.

Done 19 Dec: **sign-in from the iPhone home screen** (YAM-KNOWLEDGE §71-72):
the emailed code (needs custom SMTP to edit the templates) and an optional
password, set from the menu after one link sign-in in Safari.

## Focus and freeze (20 Nov 2026)

Live usage on 20 Nov: 4 accounts, 1 active in 30 days, no contact inquiries
in 60 days. The work now is getting the boat product in front of people, not
widening it.

**Frozen** (built, kept in the database, hidden or not extended; no new work
until a paying user asks for it):

- Aircraft (045) — hidden by `VITE_SHOW_ALL_ASSET_KINDS`. Buildings (043–044) shown again since Dec 2026 (Villa Aquila).
- Revolut Business API (041) — the Connect card is hidden unless
  `VITE_SHOW_REVOLUT_API=true` or an account is already connected; CSV import stays.
- Licensed escrow partner (PARTNER_ESCROW), aircraft cycles, building meters.
- 3D extras: weight-estimate import, point clouds.

**Focus:** refit owner's-rep work on one boat, end to end, plus the public demo.
Done 20 Nov: documents by path, signed on demand (048); an error with a retry
on every list and detail page; CI on pull requests; **`/demo`**, a private
fictional refit per visitor (049, YAM-KNOWLEDGE §59).

Next: send the demo link to 10 owner's reps and captains a week; add PostHog
funnels (landing → /demo → first NCR → contact); block demo uploads in the
Storage policy (dashboard).

## 0. Do now (no code)

| | What | Why | Effort |
|---|---|---|---|
| 0.1 | ~~Merge and deploy~~ | Done — PR #33, production build READY | — |
| 0.3 | Re-run the Lucky Bird job list in the agent | It should file ~10 work packages in one parallel turn, with live progress | 2 min |

## Digital twin track (agreed order, Oct 2026)

1. ~~Schedule data and Actions~~ — migration 026: baselines, FS/SS dependencies with lag,
   reschedule / link / unlink / baseline Actions, all in the audit log.
2. ~~Schedule page~~ — `/app/schedule`: forecast bars with plan ghost and baseline, critical path,
   change-order delay, markers for inspections, owner gates and NCRs; drag to reschedule with Undo.
3. ~~Agent scheduling~~ — `get_schedule` tool on the same engine as the chart
   (`supabase/functions/agent/schedule.ts`), and a live mini-Gantt under replies that touch the plan.
4. ~~Parts model~~ — migration 027 and `/app/parts`: a tree of systems and components that belongs
   to the vessel (or the property project), with make, model, serial and location; links from work
   packages, NCRs, inspections, change orders and documents; the part's record across every
   project; chips on work packages and NCRs; Gantt grouped by system; agent `get_parts` and part
   Actions.
5. ~~Import from documents~~ — migration 028, `extract-parts` and `/app/parts/import`: upload the manual
   and the drawings; Claude maps the set (what each page is, systems, spaces), reads it a few pages at a
   time, and proposes parts, spaces, connections and where each part is drawn. A person reviews, edits
   and applies it in one transaction. Parts gain a space, a drawing tag, a safety-critical flag and
   connections; the drawing viewer opens a sheet on the part; the agent traces what depends on what.
6. ~~YAManagement~~ — `/app/model`: the boat in 3D (hull from LOA/beam/draft, spaces and parts placed
   from their names, connections coloured by kind, colour by system or by open NCR / work), and the
   object graph with live counts and the records behind each type.
7. ~~Stored positions~~ — migration 030: drag a space or part in the 3D view (Edit layout) and it
   is saved in the model frame; "Back to the guess" clears it.
7a. ~~Real size, and her own model~~ — migration 031: parts are boxes at their measured size
   (`parts.model_size`, typed in cm or dragged with Resize), else a typical size read from the name
   (engine, battery, breaker…); a "markers" layer keeps the old dots. The boat's own GLB/STL/OBJ
   (≤ 50 MB) loads in place of the drawn hull (`vessels.model_file`), with units guessed from the LOA,
   quarter turns, offsets and a saved alignment (`vessels.model_transform`).
   **Next for the model — the yacht ontology:** (1) a weight estimate import: each item's mass and
   LCG/VCG/TCG become its position (and the space it sits in), so the estimate, not the name, places
   things; (2) the owner's manual and the estimate as sources the agent reads and cites; (3) a scan
   or point cloud (Potree / 3D Tiles) registered to the same frame by three picked points.
7b. **The logbook inside YAM** (migration 032 onward, plan in the "Digital Logbook Integration
   Plan" doc): ~~phase 1~~ operations project per vessel, crew, daily log, attendance, entries;
   ~~phase 2~~ hours of rest (crew member and captain only, migration 033), defect entry → NCR
   (034), agent reads the log; phase 3: ~~readings → service intervals (036), the agent writing
   log entries~~, ~~yard days → refit, crew certificates and sea time (037)~~, ~~offline (038)~~; ~~electronic Oil Record Book, Part I (039)~~; ~~the financials in the ontology, F1: ledger + Revolut CSV import (040)~~; ~~F2 the Revolut Business API connection (041; test on the Revolut sandbox first)~~; ~~F3 refit payments released against the model (042; money stays in the owner's account)~~; next: a licensed escrow partner so PARTNER_ESCROW can hold funds, and the weight estimate import (waiting on the file). Then the same model for buildings and aircraft: ~~A1 the asset is a boat, a building or an aircraft (043)~~; ~~A2 a building in use (044)~~; ~~A3 aircraft and the tech log (045)~~; next: intervals in cycles and per-engine times for aircraft, meter readings for buildings. **Direction:** the full life of the
   vessel (newbuild → operations → refits → sale → retirement), and later the boat's electronics
   (PLC, B&G, AIS, comms) streaming into the same record as an online black box.
8. ~~Schedule you can trust~~ — drops land where they are let go (planForDrop), work under way
   ends on its planned end, optimistic moves with consequences, and a month Calendar of the same
   record.
9. **Next on this track.** Procedures from manuals (start engine, pump out) as checklists linked to
   parts; re-import a newer revision as a diff against what is recorded; messages and photos on a part;
   service intervals; a property asset record so a building's parts outlive its project too.

## 1. Next — reliability (1–2 weeks)

1. **Batch Action for job lists.** `action_create_work_packages(p_items jsonb)`: one transaction, so a
   list is filed whole or not at all. Today the agent issues one call per item; a failure halfway
   leaves half a list.
2. **Preview before the agent writes in bulk.** For three or more writes, return a proposed list
   ("10 work packages, these disciplines") with Confirm/Edit, then commit. A wrong guess at
   discipline is cheaper to fix before it is in the audit log.
3. ~~**Error states on every page.**~~ Done 20 Nov: `<QueryError>` with retry on list and detail pages. *Earlier:* a page that crashes now shows a retry screen inside the shell instead of a blank app (`ErrorBoundary`). Still open: a failed *query* shows "Loading…" or "Project not found".
   Add one shared `<QueryError retry>` and use it on all list and detail pages.
4. ~~**Documents: store the path, sign on demand.**~~ Done 20 Nov (migration 048). `file_url` holds a one-year signed URL. It is a
   bearer link that bypasses membership checks, and every document breaks a year after upload.
5. ~~**CI on pull requests.**~~ Done 20 Nov (`.github/workflows/ci.yml`: typecheck, lint, tests, build, Edge Function checks). Still open: the agent harness. typecheck + lint + build + the agent harness from this audit (mock
   Supabase + mock Anthropic + Playwright). The repo has no tests at all; the only workflow is the
   GitHub Pages deploy being retired.
6. **Retire GitHub Pages.** Remove `deploy.yml`, `CNAME`, `public/404.html` and the `?redirect=`
   script once `curl -sI https://yam.limited` shows `x-vercel-id`.

## 2. Then — product (2–6 weeks)

1. **Jobs inside a work package.** The Lucky Bird list mixes real packages ("new loop system for
   Genua") with ten-minute tasks ("remove old windex"). A checklist of jobs under a package fits that
   better than ten separate packages. Needs one table, one Action and a checklist UI.
2. *Half done (Nov 2026, migration 046):* the agent writes its own notes (`agent_notes`, `agent-watch`): a notice when an NCR, change order, approval, failed inspection or package on hold is recorded, a morning brief per project at 05:30 UTC, payment stages coming due, and the brief by email to members who switch it on (dashboard). Still open: web push, and the action-item digest below.
   **Notifications for action items.** "Nothing emails them" — the sidebar badge is the only
   reminder. Send a daily digest email of open items plus an instant email on mention (Supabase
   Edge Function + Resend, or a pg_cron job).
3. **Capture from the boat.** *Half done:* the app is laid out for phones and installs to the home
   screen (manifest, no service worker yet). Still open: camera → NCR with photo in two taps, queue offline and
   sync on reconnect. Most findings start as a photo on a phone.
4. **Agent memory per project.** Store conversations server-side (per project, per user) instead of
   `sessionStorage`, so a thread survives a closed tab and a teammate can see what was asked.
5. **Cost & latency telemetry for the agent.** Log turns, tokens, cache hits and duration per request
   to a table. Needed before choosing a model or effort level on evidence.

## 3. Later

- **Model choice.** The agent runs `claude-opus-5`. Opus 5.5 costs less ($4/$20 vs $5/$25 per MTok)
  but defaults to `medium` effort and always thinks. Decide after the telemetry in 2.5, using an eval
  of ~20 real prompts.
- **Translate page prose.** Navigation and enums are translated; page text is English only.
- **Owner portal.** A read-only, approvals-first view for owners who should never see the yard's
  working detail.
- **Exports.** Weekly owner report (PDF) built from events and approvals; change-order register as XLSX.

## What this audit fixed (for reference)

- Agent stuck on "Reading the world model…": auth-lock deadlock in `AuthContext`. Requests never left
  the browser.
- Agent: streamed progress, Stop button, bounded waits, per-project threads, a correct cascade
  drawing. The function (v6 at the time; v9 now) takes enums from the project's vocabulary, gives `uuid[]` an
  array schema, drops nulls so SQL defaults apply, caches its prompt and files lists in parallel.
- Realtime never delivered anything (the publication was empty). Fixed in migration 021.
- Security: `mention_context` was callable by anyone; anon EXECUTE was revoked on definer functions;
  storage is scoped to project members (023, applied).
- Dates: deadlines no longer show OVERDUE from 02:00 on their own day; "today" is local.
- Login no longer pre-fills a personal email. Sign-out clears cached data.
