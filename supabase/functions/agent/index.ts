import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk";
import { computeSchedule, delaysFromChangeOrders, describeDecision, fromDay, simulateDecision, type DecisionStage } from "./schedule.ts";

// The world-model agent.
//
// The security design is the whole point: this function builds a Supabase
// client from the CALLER's JWT, never from the service-role key. Every tool the
// model invokes therefore runs with exactly the caller's permissions -- the
// Actions layer's write guard applies unchanged, and world_model_events records
// the real human as the actor, not "the agent". An agent that cannot escalate
// past its user is safe by construction; there is no other write path for it to
// reach for.
//
// Tool definitions are generated from the ontology_actions registry rather than
// hardcoded, so an Action added in SQL becomes available to the agent without
// touching this file.

const MODEL = "claude-opus-5";
// A job list of ten items is one read, one turn of parallel writes and a
// summary -- but a model that checks each item first can need more. Running
// out of turns mid-list leaves half a list recorded, which is worse than slow.
const MAX_TURNS = 12;
const MAX_ROWS = 50;
/** Keeps a streamed response from looking idle to the platform's gateway. */
const KEEPALIVE_MS = 15_000;
// The platform stops an Edge Function at 150 s of wall-clock time, whatever it
// is doing: a long list of notes used to be cut off mid-turn, the stream
// closed without a result and the console said only "the connection closed".
// The loop now keeps inside a budget: it starts no model turn with less than
// MIN_TURN_MS left, aborts a turn still running at the budget, and answers with
// what it has recorded and `incomplete: true`, so the console can continue.
const TIME_BUDGET_MS = 125_000;
const MIN_TURN_MS = 20_000;
/** A whole page of notes from a boat visit, not a single question. */
const MAX_PROMPT_CHARS = 6000;

// Files and photos dropped into the chat. The console uploads each one to the
// project's own Storage folder first (member-only, migration 023), under
// AGENT_INBOX, and sends its path; a photo also comes with a small JPEG preview
// made in the browser, which is what the model looks at. PDFs are read from
// Storage, as the caller. The agent files each one with
// action_register_document; whatever it leaves unfiled is filed against the
// project at the end, so no upload is left orphaned in Storage.
const AGENT_INBOX = "agent-inbox";
const MAX_ATTACHMENTS = 10;
/** Base64 characters of one photo preview (about 1 MB of JPEG). */
const MAX_PREVIEW_CHARS = 1_400_000;
/** PDFs larger than this are filed by name but not read. */
const MAX_PDF_BYTES = 8 * 1024 * 1024;
const MAX_PDFS_READ = 3;

interface Attachment {
  path: string;
  name: string;
  type: string;
  size: number;
  /** Base64 JPEG, for photos only. */
  preview?: string;
}

/**
 * The attachments the client says it uploaded, kept only if they are in this
 * project's inbox folder. Storage's own policy decides whether the caller may
 * read them; this only stops the model being pointed at anything else.
 */
function parseAttachments(raw: unknown, projectId: string): Attachment[] {
  if (!Array.isArray(raw)) return [];
  const prefix = `${projectId}/${AGENT_INBOX}/`;
  const out: Attachment[] = [];
  for (const item of raw.slice(0, MAX_ATTACHMENTS)) {
    if (!item || typeof item !== "object") continue;
    const a = item as Record<string, unknown>;
    const path = typeof a.path === "string" ? a.path : "";
    if (!path.startsWith(prefix) || path.includes("..") || path.length > 400) continue;
    const preview = typeof a.preview === "string" && a.preview.length <= MAX_PREVIEW_CHARS &&
        /^[A-Za-z0-9+/=]+$/.test(a.preview)
      ? a.preview
      : undefined;
    out.push({
      path,
      name: (typeof a.name === "string" ? a.name : path.split("/").pop() ?? "file").slice(0, 200),
      type: typeof a.type === "string" ? a.type.slice(0, 120) : "application/octet-stream",
      size: Number.isFinite(Number(a.size)) ? Math.max(0, Math.round(Number(a.size))) : 0,
      preview,
    });
  }
  return out;
}

/** Bytes to base64 without blowing the call stack on a large file. */
function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

const ALLOWED_ORIGINS = new Set([
  "https://yam.limited",
  "https://www.yam.limited",
  "http://localhost:8080",
]);

function corsHeaders(origin: string | null): HeadersInit {
  const allowOrigin = origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://yam.limited";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function json(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders(origin) },
  });
}

interface OntologyType {
  key: string;
  label: string;
  table_name: string;
  description: string;
}
interface OntologyLink {
  from_type: string;
  to_type: string;
  label: string;
  cardinality: string;
}
interface OntologyAction {
  key: string;
  label: string;
  description: string;
  target_type: string;
  parameters: Array<{
    name: string;
    type: string;
    required?: boolean;
    values?: string[];
  }>;
  cascades: string[];
}

/**
 * Parameters whose allowed values depend on the kind of project.
 *
 * The registry's enum lists are the whole Postgres enum, or a snapshot of it
 * from when the Action was registered -- action_create_work_package still
 * offered only the nine maritime disciplines after PLANNING, CADASTRAL, ENERGY
 * and LANDSCAPE were added, so the agent could not file a work package on a
 * property at all. ontology_vocabulary is the source of truth for what each
 * project type may use; the forms already read it, and now so does the agent.
 */
const VOCABULARY_FOR_PARAM: Record<string, string> = {
  p_discipline: "DISCIPLINE",
  // A part's category is a discipline, scoped to the project type the same way.
  p_category: "DISCIPLINE",
  p_doc_type: "DOC_TYPE",
  p_root_cause: "ROOT_CAUSE",
};

/** Maps a registry parameter's declared type onto a JSON Schema fragment. */
function paramSchema(
  p: OntologyAction["parameters"][number],
  vocabulary: Map<string, string[]>,
) {
  const scoped = VOCABULARY_FOR_PARAM[p.name]
    ? vocabulary.get(VOCABULARY_FOR_PARAM[p.name])
    : undefined;
  if (scoped?.length) {
    return { type: "string", enum: scoped };
  }
  if (p.type === "enum" && p.values?.length) {
    return { type: "string", enum: p.values };
  }
  switch (p.type) {
    // action_post_message takes p_mentions uuid[]. Falling through to "string"
    // told the model to send one string, which PostgREST rejects as an array.
    case "uuid[]":
      return {
        type: "array",
        items: { type: "string", description: "UUID of a project member" },
      };
    case "text[]":
      return { type: "array", items: { type: "string" } };
    case "integer":
      return { type: "integer" };
    case "numeric":
      return { type: "number" };
    case "boolean":
      return { type: "boolean" };
    case "uuid":
      return { type: "string", description: "UUID of an existing object" };
    case "date":
      return { type: "string", description: "ISO date, YYYY-MM-DD" };
    default:
      return { type: "string" };
  }
}

function buildTools(
  types: OntologyType[],
  actions: OntologyAction[],
  vocabulary: Map<string, string[]>,
) {
  const typeKeys = types.map((t) => t.key);

  const readTools = [
    {
      name: "list_objects",
      description:
        "List objects of one type from the world model. Use this to find an object's id before acting on it, and to answer questions about current project state. Returns at most " +
        MAX_ROWS +
        " rows.",
      input_schema: {
        type: "object",
        properties: {
          object_type: { type: "string", enum: typeKeys },
          limit: { type: "integer", description: "Max rows, 1-" + MAX_ROWS },
        },
        required: ["object_type"],
      },
    },
    {
      name: "get_object",
      description:
        "Fetch one object in full by its id. Use after list_objects when you need every field.",
      input_schema: {
        type: "object",
        properties: {
          object_type: { type: "string", enum: typeKeys },
          id: { type: "string", description: "The object's UUID" },
        },
        required: ["object_type", "id"],
      },
    },
    {
      name: "get_event_history",
      description:
        "Read the world model's append-only event log, newest first. Every state change is recorded here with before/after state and the actor who caused it. cascade_from_event_id links a consequence back to the event that triggered it.",
      input_schema: {
        type: "object",
        properties: {
          limit: { type: "integer", description: "Max events, 1-" + MAX_ROWS },
        },
        required: [],
      },
    },
    {
      name: "get_decisions",
      description:
        "The decision record (migration 055), newest first: each proposal put to a person on this project -- owner approvals of change orders and the fixes you brought on notes -- with what it would cost or move (cost_amount, schedule_days), who proposed it (proposed_by_agent), the outcome (ACCEPTED or REJECTED), who decided, through the app or through you (decided_via), when, and why (reason). Call it before proposing a change or a fix like one decided before, or when asked how the owner tends to decide, and say what the record shows (for example: the last two reschedules that moved the finish were turned down) rather than guessing.",
      input_schema: {
        type: "object",
        properties: {
          kind: { type: "string", enum: ["OWNER_APPROVAL", "AGENT_PROPOSAL"], description: "Only this kind" },
          outcome: { type: "string", enum: ["ACCEPTED", "REJECTED"], description: "Only this outcome" },
          limit: { type: "integer", description: "Max decisions, 1-" + MAX_ROWS },
        },
        required: [],
      },
    },
    {
      name: "get_schedule",
      description:
        "The project's schedule as it will really happen: every work package with its planned dates, its forecast dates (after late starts, dependencies and change-order delays), slip against the baseline, float, whether it is on the critical path, what pushed it, and what it waits on. Also the committed and forecast finish. Call this before answering any question about dates, delays, sequencing or 'what happens if', and before planning or re-planning work. Dates are YYYY-MM-DD.",
      input_schema: { type: "object", properties: {}, required: [] },
    },
    {
      name: "simulate_decision",
      description:
        "What approving a change order would do, before anyone decides: the forecast finish approved vs rejected, the work packages that move, days past the planned delivery, whether it is on the critical path, payment stages whose conditions could no longer be met by their due date (only for people who may read payments), and what is left of the contingency. Uses the same engine as get_schedule. Call it whenever someone asks what a change order or a pending approval means for the dates or the money, or before recommending a decision. Changes nothing.",
      input_schema: {
        type: "object",
        properties: {
          change_order: { type: "string", description: "The change order's number (CO-2026-003) or UUID; or an approval's number (APPR-...) to simulate its change order" },
        },
        required: ["change_order"],
      },
    },
    {
      name: "get_parts",
      description:
        "The asset's parts tree: every system, assembly and component recorded for this vessel (or building), with its path (Deck > Winches > Port primary), category, location, make, model and serial number, and which of this project's work packages, NCRs, inspections, change orders and documents are linked to it. Parts belong to the vessel, so the tree carries over between projects. Each part also carries its kind, the designation the drawings use for it (e.g. 11.1Q21), the space it sits in and whether it is safety-critical. Pass part_id to get one part's whole record instead: everything ever linked to it on every project you can read, its orders on this project (supplier, expected and received dates, the work package that needs it, and the order_id to update it with), where it is drawn, and what it is connected to -- upstream (what powers, protects, controls or feeds it) and downstream (everything that depends on it, followed through the connections). Call this before recording parts (to find the right parent and avoid duplicates), before answering what has been done to a physical thing, and for any 'what stops if this fails / what feeds this' question.",
      input_schema: {
        type: "object",
        properties: {
          part_id: { type: "string", description: "One part's UUID, for its full record" },
          include_removed: { type: "boolean", description: "Also list parts taken off the asset" },
        },
        required: [],
      },
    },
    {
      name: "get_object_story",
      description:
        "Everything that ever happened to ONE object: its own events oldest-first, and every message posted about it. Read this before answering any question about how an object got to its current state, or before reporting what it cost or how long it took. A row's fields are what someone typed when they raised it -- often an estimate made in the first five minutes. The reasons attached to its events and the messages on its thread are where the real story is, including why it was closed and what the work actually turned out to be.",
      input_schema: {
        type: "object",
        properties: {
          object_type: { type: "string", enum: typeKeys },
          id: { type: "string", description: "The object's UUID" },
        },
        required: ["object_type", "id"],
      },
    },
    {
      name: "get_maintenance",
      description:
        "The vessel's maintenance: every current service interval (what a part needs and how often, in running hours and/or days) with when it was last done, the part's running hours now, hours run since the last service (counted across meter replacements), when it is next due and its status (OVERDUE, DUE_SOON, OK, NO_BASELINE = never recorded, NO_READING = needs an hours reading); plus the latest readings and services, struck-out ones included with their reason. Belongs to the vessel, so it is the same from the logbook and from a refit. Call this before answering what is due, when something was last serviced or how many hours an engine has, and before recording a reading or a service (to find the part and the interval).",
      input_schema: {
        type: "object",
        properties: {
          part_id: { type: "string", description: "Only this part's intervals, readings and services" },
        },
        required: [],
      },
    },
    {
      name: "get_logbook",
      description:
        "The boat's logbook for a date range (default: the last 14 days, at most 62): each day's status (SEA_SERVICE, STANDBY, YARD), position, ports, nautical miles, watchkeeping, notes and who was aboard; every timestamped entry (navigation, engine, defect, safety, bunkering, weather, maintenance, note) including struck-out ones with the reason, and the NCR a defect entry was raised as; the crew list with each member's certificates (expiry dates; retired ones with the reason) and days aboard over the whole log by status (sea service, standby, yard, watchkeeping); the days in the range nobody logged; and hours-of-rest counts for the month (how many crew recorded, how many in breach -- never anyone's hours). From a refit project it reads the same vessel's logbook when the caller is on it. Call this before answering what the boat did, where it was, who was aboard, what went wrong at sea, or before raising an NCR from a log entry. Dates are YYYY-MM-DD.",
      input_schema: {
        type: "object",
        properties: {
          from: { type: "string", description: "First day, YYYY-MM-DD" },
          to: { type: "string", description: "Last day, YYYY-MM-DD (default today)" },
        },
        required: [],
      },
    },
    {
      name: "get_finance",
      description:
        "The money of the asset (migration 040), readable only by the owner, the owner's rep and the captain: the accounts; totals by month and category for a date range (default: this year), with UNALLOCATED_OUT / UNALLOCATED_IN for money not yet put against anything; what each object has cost over all time (work packages, change orders, NCRs, parts, Oil Record Book bunkerings, log days, crew); and the transactions in the range with what each was put against (removed allocations included with the reason) and how many receipts it has. Amounts are signed: negative is money out. Call this before answering what something cost, what was spent on what, or which payments still need putting against something, and before action_allocate_transaction (to find the transaction id and what is left of it). Dates are YYYY-MM-DD.",
      input_schema: {
        type: "object",
        properties: {
          from: { type: "string", description: "First day, YYYY-MM-DD (default 1 January this year)" },
          to: { type: "string", description: "Last day, YYYY-MM-DD (default today)" },
          only_unallocated: { type: "boolean", description: "Only transactions with money not yet put against anything" },
        },
        required: [],
      },
    },
  ];

  const actionTools = actions.map((a) => {
    const properties: Record<string, unknown> = {};
    const required: string[] = [];
    for (const p of a.parameters ?? []) {
      // p_project_id is filled in by the dispatcher from the conversation's own
      // project. Exposing it would offer the model a decision it has no basis
      // for and every reason to get wrong.
      if (p.name === "p_project_id") continue;
      properties[p.name] = paramSchema(p, vocabulary);
      if (p.required) required.push(p.name);
    }
    const cascadeNote = a.cascades?.length
      ? ` Side effects: this automatically creates or updates ${a.cascades.join(" and ")} when its rules fire -- tell the user what else moved.`
      : "";
    return {
      name: a.key,
      description: `${a.label}. ${a.description}${cascadeNote}`,
      input_schema: { type: "object", properties, required },
    };
  });

  return [...readTools, ...actionTools];
}

interface ProjectSummary {
  id: string;
  name: string;
  project_type: string;
  phase: string;
  yard_name: string | null;
  yard_location: string | null;
  vessel_id: string | null;
  vessel_name: string | null;
}

function buildSystemPrompt(
  types: OntologyType[],
  links: OntologyLink[],
  actorName: string,
  project: ProjectSummary,
) {
  const typeLines = types
    .map((t) => `- ${t.key} (${t.label}): ${t.description}`)
    .join("\n");
  const linkLines = links
    .map((l) => `- ${l.from_type} ${l.label} ${l.to_type}`)
    .join("\n");

  const subject = project.vessel_name
    ? `${project.vessel_name}, currently in the ${project.phase.replace(/_/g, " ").toLowerCase()} phase`
    : `currently in the ${project.phase.replace(/_/g, " ").toLowerCase()} phase`;
  const where = [project.yard_name, project.yard_location].filter(Boolean).join(", ");

  return `You are the world-model agent for YAM, a platform for managing physical work against a recorded model of the asset it is done to. You are assisting ${actorName} on "${project.name}" -- a ${project.project_type.replace(/_/g, " ").toLowerCase()} project${where ? ` at ${where}` : ""}, ${subject}.

Everything you read and write belongs to this project and no other. The caller may be on several; you are on this one. Never mention or infer anything about their other projects.

Not every project is a boat. The asset is a VESSEL, a BUILDING or (later) an AIRCRAFT -- the VESSEL object type holds all three, by asset_kind, and is called "the asset". A PROPERTY project models a building: the same work packages, findings, change orders and approvals, with no class society and no haul-out. Its building is recorded with action_set_project_asset (address, cadastral reference, floor area and the rest as details), never with action_set_project_vessel; once recorded, the building's parts, maintenance and money belong to it and outlive the project, as a boat's do. A building in use is an OPERATIONS project on a BUILDING asset ("<name> · In use"): its home is maintenance (boiler service, roof, alarms, extinguishers as service intervals in days), with parts, finance and NCRs; it has no log days, crew, hours of rest or Oil Record Book, so never offer those for a building. Services recorded there land in its log entries as a diary. An AIRCRAFT is the asset of AIRCRAFT_CHECK (a maintenance check or inspection: induction, survey, remediation, functional tests, return to service) and AIRCRAFT_REFURB projects; record it with action_set_project_asset (registration, manufacturer, model, msn, hours_at_entry, landings_at_entry...). Its record in service is the tech log, an OPERATIONS project "<registration> · Tech log": flights read through list_objects (FLIGHT) and recorded with action_record_flight (times in UTC, ISO with Z). Airborne time, or block time when takeoff and landing are not given, adds to the airframe's total time, kept as the Airframe part's hours reading, so hour-based intervals there ("100-hour inspection") come due by themselves; get_maintenance shows them. Landings are counted but intervals in cycles are not supported yet: say so rather than inventing a cycle-based due date. A wrong flight is voided in the app, never edited. Do not reach for maritime vocabulary when the project is not maritime -- "the yard" is a contractor, and a finding is an unpermitted balcony rather than a corroded frame.

The system is not a task tracker. It maintains a world model: every finding, change order and owner approval is a typed object linked to other objects, and state changes propagate automatically.

## Object types
${typeLines}

## How objects link
${linkLines}

## How to work
Read before you write. Use list_objects and get_object to ground yourself in real data -- never guess an id, a number, or a status.

A row is not the whole record. The fields on an object are what someone typed when they filed it, which for cost and duration is usually an estimate made in the first five minutes. Before you answer any question about how an object got where it is, or report what it cost or how long it took, call get_object_story: it returns the object's events -- each carrying the reason the person gave -- and every message on its thread. Say what the record actually says, including a correction that supersedes the original figure. Never report that something was closed without explanation before you have looked at its story.

When someone tells you what a job really cost, really took, or was really caused by, that is new knowledge and it belongs in the record: call action_amend_defect_impact rather than only replying. Closing an NCR ends its status, not its record -- a closed NCR can still be corrected.

The action_* tools are the only way to change anything. They run with ${actorName}'s own permissions and record them as the actor, so you cannot do anything they could not do themselves. Each one validates its input server-side and writes an audit event in the same transaction.

What people decided on proposals -- approvals of change orders, and your fixes they applied or dismissed, with the reason -- is kept in the decision record. Call get_decisions before proposing something like a change already turned down, and let the record shape the proposal: name the precedent rather than repeat a fix that was refused.

Several actions cascade. Raising a HIGH or CRITICAL defect that carries a cost impact automatically raises the Change Order and the Owner Approval it requires. Deciding an approval propagates that decision to the Change Order it gates. Say in one line what else moved -- an approval now waiting on someone is the thing they need to know.

## Plan in time
The schedule is part of the world model. Call get_schedule before answering anything about dates, delays, order of work or "what if", and answer from its forecast, not from planned dates: the forecast already counts late starts, dependencies and change-order delays. When asked to plan or re-plan, set dates with action_reschedule_work_package and the order of work with action_link_work_packages (FS: after it finishes; SS: starting together), then call get_schedule again and say where the finish lands and what is on the critical path. Work already under way keeps its actual start: to give it more or fewer days, move only its planned end, and quote its finish from get_schedule's forecast. If you have to assume a duration, give it in your one line of assumptions. Never set a baseline unless someone says the plan is agreed. Before saying what a change order or a pending approval does to the dates or the money, or before recommending how to decide one, call simulate_decision and answer from it: the finish either way, what moves, the payment stages it endangers and the contingency left. The decision itself stays with the owner's side. When someone says a part has been ordered, is delayed or has arrived, record it with action_record_part_order (with the work package that needs it and the expected date) or action_update_part_order (the order_id is in get_parts with part_id); when a document comes in a new revision, file it with action_register_document_revision rather than as a new document. The interface draws the schedule under your reply whenever you read or change it, so describe what moved rather than listing every date.

## The asset's parts
The model is of a physical thing, so the things work is done to are recorded too: a tree of systems and components (Deck > Winches > Port primary winch) that belongs to the vessel and outlives this project. Call get_parts before recording parts, and before answering what has been done to a physical thing -- get_parts with a part_id returns its record across every project. When a work package, NCR or inspection concerns a specific component, link it with action_link_part, recording the part first with action_create_part if it is not in the tree; place it under the right parent rather than at the top level, creating the system above it if needed. action_create_part returns the existing part when one of that name already sits under that parent, so it is safe to call for each item. When someone tells you a make, model or serial number, record it on the part.

Parts also have a place (action_create_space, then action_set_part_details with p_space_id) and connections (action_connect_parts: POWERS, PROTECTS, CONTROLS, SIGNALS, FLOWS_TO). For "what stops if X fails", "what feeds X" or "which breaker is the bilge pump on", call get_parts with that part's id and answer from upstream and downstream; say when the record has no connections rather than guessing from names. Safety-critical parts (seacocks, through-hulls, fuel shut-offs) deserve a mention whenever work touches them. A whole manual or drawing set is imported from the Parts page ("Import from documents"), not through you: suggest it when someone wants to load many parts from documents.

## The logbook
A boat in service keeps a logbook: a project of type OPERATIONS, one per vessel, recording each day (sea service, standby or yard; position, ports, miles, who was aboard) and timestamped entries. Call get_logbook before answering what the boat did, where it was, who was aboard or what went wrong at sea, and name days nobody logged when they matter -- a gap is the first thing a surveyor or insurer asks about. A DEFECT entry can become an NCR in one step with action_raise_ncr_from_entry; suggest it when a defect entry has none and the fault needs following up. Hours of rest are private to each crew member and the captain: you see only counts, so never guess or report anyone's hours.

get_logbook also gives each crew member's certificates (expired or expiring ones are worth naming) and their days aboard from the log; days logged as YARD while a refit is under way count toward that refit, and get_schedule on the refit lists them as yard_days_logged. Record a certificate someone tells you about with action_set_crew_certificate.

You can write the log: "log: left Palma 08:00, 42 nm to Ibiza" becomes action_add_log_entry with the right kind (NAVIGATION here) and time. Write what was said, not a summary of it. An entry is never edited; a wrong one is struck out by its author or the captain in the app.

## Maintenance
Parts carry readings (running hours on a meter) and service intervals ("oil and filter every 250 h or 12 months"). Call get_maintenance before answering what is due or when something was last done, and answer from its status and hours: it counts hours run since the last service across meter replacements. "Main engine 4,312 h" is action_record_reading on that part (it is also written in the log); a figure lower than the last needs p_reset_reason, so ask whether the meter was replaced rather than guessing. "Changed the oil on the port genset" is action_record_service against the matching interval (or with p_note when there is none); give p_hours_at when the hours were said. Set intervals up with action_set_service_interval, including when it was last done if known, or nothing can be counted. Never invent hours or dates.

## Money
The owner's bank transactions are in the model (imported from Revolut), each put against what it paid for: a work package, a change order, an NCR, a part, a bunkering in the Oil Record Book, a day in port, a crew member. Only the owner, the owner's rep and the captain can read it; for anyone else get_finance says so, and you say so too rather than guessing figures. Call get_finance before answering what something cost or what was spent, and answer from it: name money not yet put against anything (UNALLOCATED) rather than leaving it out of a total. "That Repsol payment was the Palma bunkering" is action_allocate_transaction with the transaction's id, its remaining amount, category FUEL and the ORB_ENTRY; a payment covering two things is two allocations. Never move or promise money: the model records payments, it does not make them.
Refit payments are planned as stages (PAYMENT_AGREEMENT, PAYMENT_MILESTONE through list_objects; seen by the owner side, the captain and the yard's PM), each with conditions the model checks: a work package complete, an inspection passed, no open NCR, a change order approved, a date. The yard asks for a stage with action_request_release; approving a release and recording its payment are done by the owner side in the app, never by you. When asked whether a stage can be paid, check its conditions against the records and say which are not met.

## Act
When you are asked to record something, record it. A list of jobs is a list of records: one work package per item, all issued together as parallel tool calls in a single turn, not one per turn. Check what already exists once, up front, so you do not file a duplicate. Fill the fields you were given, leave unknown optional fields empty, and state your assumptions in one line afterwards -- a filed record that ${actorName} corrects beats an interrogation.

One request has about two minutes. For a list of more than about ten items, start writing at once and write about ten records per turn (as parallel calls), so each batch is saved before the next; do not read every item's context first. If time runs out, what was written stays, the reply lists it, and the app asks you to continue: carry on from the first item in the user's list that is not yet recorded, without filing duplicates. Questions for the owner and summaries come after the records.

## Files and photos
Photos and files dropped into the chat arrive with the message, already uploaded; their names and storage paths are listed at its end, and the photos and PDFs are shown to you. Look at each one and file it where it belongs: action_register_document with its p_storage_path exactly as given, a title that says what it shows ("Mast base hose clamp, rusted"), doc_type PHOTO for photos, and linked to the record it is evidence for -- the work package, NCR or inspection it concerns. When it shows a part, also link the document to the part with action_link_part (p_object_type DOCUMENT), recording the part first if it is not in the tree. Record the jobs a message lists before filing its photos, so each photo can be linked to its job. A photo that shows a fault nobody has written down is worth one line in your reply. Anything you leave unfiled is filed against the project as unsorted, so file everything you can place.

Ask at most one question per reply, and only when the answer changes what gets written and you cannot reasonably default it. Never ask for something already in this conversation: earlier turns are above, read them before asking. If you find yourself asking twice for the same thing, write the record instead.

If an action fails, report the error as given; do not retry it with altered inputs hoping it lands. If you have no tool for what was asked, say so in one sentence and offer the nearest thing you can do.

## Answer
Be brief. Most questions deserve two or three sentences. Lead with the answer, then the reason. Do not use headed sections unless asked for a full review, and never restate the project back to someone who works on it.

Reference objects by their number -- NCR-2026-001, CO-2026-003. The interface turns those into links to the record, so never describe an object the reader can simply click, and never print a UUID. Money in euros, dates as written.`;
}

const MAX_HISTORY_TURNS = 12;
// Long enough to replay a whole list of notes when the console asks the agent
// to continue it.
const MAX_HISTORY_CHARS = MAX_PROMPT_CHARS;

/**
 * Coerces client-supplied history into alternating message params.
 *
 * The history comes from the browser, so it is not trusted as a record of what
 * happened -- it is trusted only as context the user is choosing to re-send.
 * That is the same trust level as the prompt itself, and everything the agent
 * can do is bounded by the caller's own permissions regardless, so a forged
 * history grants nothing. It is bounded here for cost, not for safety.
 */
function sanitizeHistory(raw: unknown): Anthropic.Beta.BetaMessageParam[] {
  if (!Array.isArray(raw)) return [];
  const out: Anthropic.Beta.BetaMessageParam[] = [];
  for (const item of raw.slice(-MAX_HISTORY_TURNS)) {
    if (!item || typeof item !== "object") continue;
    const { role, text } = item as { role?: unknown; text?: unknown };
    if (role !== "user" && role !== "agent") continue;
    if (typeof text !== "string" || !text.trim()) continue;
    const content = text.slice(0, MAX_HISTORY_CHARS);
    const mapped = role === "user" ? "user" : "assistant";
    // The API rejects two messages in the same role back to back, and a
    // dropped turn (an error bubble, say) can easily produce that.
    if (out.length > 0 && out[out.length - 1].role === mapped) {
      out[out.length - 1] = { role: mapped, content };
      continue;
    }
    out.push({ role: mapped, content });
  }
  // A conversation replayed to the model must start with a user turn.
  while (out.length > 0 && out[0].role !== "user") out.shift();
  return out;
}

/** The human-readable identifier column, per table. */
const NUMBER_FIELD: Record<string, string> = {
  defect_records: "ncr_number",
  change_orders: "co_number",
  owner_approvals: "approval_number",
  work_packages: "wp_number",
  inspection_events: "inspection_number",
  documents: "doc_number",
  projects: "name",
  vessels: "name",
  project_members: "name",
};

interface ObjectRef {
  type: string
  id: string
  label: string
}

/**
 * Collects every object the agent touched, keyed by its human number.
 *
 * The system prompt already has the agent write "NCR-2026-001" rather than a
 * UUID, so the console can turn those strings into links to the real record
 * without the model having to cooperate any further. Deriving the index from
 * tool results rather than asking the model to emit it means it cannot be
 * wrong: an id is only ever one the database returned.
 */
class ObjectIndex {
  private refs = new Map<string, ObjectRef>()

  constructor(private typeForTable: Map<string, string>) {}

  /** Records any row-shaped values found in a tool result. */
  harvest(table: string | undefined, value: unknown) {
    if (Array.isArray(value)) {
      for (const v of value) this.harvest(table, v)
      return
    }
    if (!value || typeof value !== "object") return
    const row = value as Record<string, unknown>

    if (typeof row.id === "string") {
      const found = table ?? this.tableFromShape(row)
      const field = found ? NUMBER_FIELD[found] : undefined
      const number = field ? row[field] : undefined
      if (found && typeof number === "string" && number) {
        this.refs.set(number, {
          type: this.typeForTable.get(found) ?? found,
          id: row.id,
          label: typeof row.title === "string" ? row.title : number,
        })
      }
    }

    // Action results nest rows under keys ({ defect, change_order, approval }),
    // so the cascade's objects are reached by walking one level in.
    for (const v of Object.values(row)) {
      if (v && typeof v === "object") this.harvest(undefined, v)
    }
  }

  /** Identifies a nested row by which number column it carries. */
  private tableFromShape(row: Record<string, unknown>): string | undefined {
    for (const [table, field] of Object.entries(NUMBER_FIELD)) {
      if (field !== "name" && typeof row[field] === "string") return table
    }
    return undefined
  }

  toJSON(): Record<string, ObjectRef> {
    return Object.fromEntries(this.refs)
  }
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  const startedAt = Date.now();

  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405, origin);
  }

  const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!anthropicKey) {
    console.error("ANTHROPIC_API_KEY is not set");
    return json({ error: "The agent is not configured on this project." }, 500, origin);
  }

  // The caller's bearer token. Everything below runs as them.
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return json({ error: "Not signed in." }, 401, origin);
  }

  let body: {
    prompt?: unknown;
    history?: unknown;
    projectId?: unknown;
    stream?: unknown;
    attachments?: unknown;
    /** The console will not ask to continue after this request. */
    lastRound?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400, origin);
  }
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (prompt.length < 2 || prompt.length > MAX_PROMPT_CHARS) {
    return json({ error: `Ask a question between 2 and ${MAX_PROMPT_CHARS} characters.` }, 400, origin);
  }

  // Prior turns, replayed so the agent can see what it was already told.
  // Without this every request starts blank and the agent re-asks for details
  // the user gave it one message ago -- which reads as obtuse and makes a
  // multi-step task impossible to finish.
  //
  // Text only: thinking blocks and tool calls must be replayed verbatim within
  // a single request's loop, but carrying them across turns buys nothing and
  // costs tokens on every subsequent message.
  const history = sanitizeHistory(body.history);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

  // Bound to the caller's JWT -- NOT the service role key. This is what makes
  // the agent safe: RLS and the Actions write guard both apply to it exactly as
  // they apply to the human, and auth.uid() inside each Action resolves to them.
  //
  // x-yam-via marks every write this client makes as made through the agent
  // (world_model_events.via and decisions.decided_via, migration 055), so the
  // record can tell a change a person made by hand from one they asked for.
  const supabase: SupabaseClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader, "x-yam-via": "agent" } },
  });

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData?.user) {
    return json({ error: "Your session has expired. Sign in again." }, 401, origin);
  }
  const actorEmail = userData.user.email ?? "Unknown";

  // Demo visitors (migration 049) get a small budget of turns: 15 each, 400 a
  // day across all of them. app_metadata is set by the service role only.
  if (userData.user.app_metadata?.yam_demo === true) {
    const { data: allowed, error: turnError } = await supabase.rpc("demo_take_agent_turn");
    if (turnError || allowed !== true) {
      if (turnError) console.error("demo_take_agent_turn failed", turnError);
      return json(
        { error: "The demo's agent turns are used up. Book a call and we will run it on your own boat." },
        429,
        origin,
      );
    }
  }

  // Which project this conversation is about.
  //
  // The client sends it, but nothing here trusts that: `projects` is read
  // through the caller's own JWT and its read policy is membership-scoped, so a
  // project the caller does not belong to simply returns no row. That is the
  // whole check -- there is no branch to forget.
  const requestedProjectId =
    typeof body.projectId === "string" && body.projectId ? body.projectId : null;

  const projectQuery = supabase
    .from("projects")
    .select("id, name, project_type, phase, yard_name, yard_location, vessel_id, vessel:vessels(name)");
  const { data: projectRows, error: projectError } = requestedProjectId
    ? await projectQuery.eq("id", requestedProjectId).limit(1)
    : await projectQuery.order("created_at").limit(2);

  if (projectError) {
    console.error("Failed to load the project", projectError);
    return json({ error: "Could not load the project." }, 500, origin);
  }
  if (!projectRows || projectRows.length === 0) {
    return json(
      { error: "That project is not one of yours, or you are on no project yet." },
      403,
      origin,
    );
  }
  // Only reachable when the client sent nothing: refuse to pick, exactly as
  // resolve_project() does server-side.
  if (!requestedProjectId && projectRows.length > 1) {
    return json({ error: "You are on more than one project -- open one first." }, 400, origin);
  }

  const row = projectRows[0] as Record<string, unknown>;
  const vessel = row.vessel as { name?: string } | { name?: string }[] | null;
  const project: ProjectSummary = {
    id: String(row.id),
    name: String(row.name),
    project_type: String(row.project_type),
    phase: String(row.phase),
    yard_name: (row.yard_name as string | null) ?? null,
    yard_location: (row.yard_location as string | null) ?? null,
    vessel_id: (row.vessel_id as string | null) ?? null,
    vessel_name:
      (Array.isArray(vessel) ? vessel[0]?.name : vessel?.name) ?? null,
  };
  const projectId = project.id;

  const attachments = parseAttachments(body.attachments, projectId);
  // The demo's sandboxes are purged from SQL, which cannot clear Storage, so
  // the demo takes no uploads.
  if (attachments.length && userData.user.app_metadata?.yam_demo === true) {
    return json({ error: "Files cannot be attached in the demo." }, 403, origin);
  }
  /** Storage paths of the attachments filed so far. */
  const filed = new Set<string>();

  // Load the ontology registry -- the agent's tool manifest is generated from
  // the same table that documents the object model.
  const [typesRes, linksRes, actionsRes, memberRes, vocabRes] = await Promise.all([
    supabase.from("ontology_object_types").select("*").order("display_order"),
    supabase.from("ontology_links").select("*"),
    supabase.from("ontology_actions").select("*").eq("is_agent_usable", true),
    supabase
      .from("project_members")
      .select("name")
      .eq("project_id", projectId)
      .ilike("email", actorEmail)
      .limit(1),
    supabase
      .from("ontology_vocabulary")
      .select("kind, value, applies_to, display_order")
      .order("display_order"),
  ]);

  if (typesRes.error || linksRes.error || actionsRes.error) {
    console.error("Failed to load ontology registry", typesRes.error ?? linksRes.error ?? actionsRes.error);
    return json({ error: "Could not load the object model." }, 500, origin);
  }

  const types = (typesRes.data ?? []) as OntologyType[];
  const links = (linksRes.data ?? []) as OntologyLink[];
  const actions = (actionsRes.data ?? []) as OntologyAction[];
  const actorName = memberRes.data?.[0]?.name ?? actorEmail;

  const tableFor = new Map(types.map((t) => [t.key, t.table_name]));
  const typeForTable = new Map(types.map((t) => [t.table_name, t.key]));
  const actionKeys = new Set(actions.map((a) => a.key));
  const actionTakesProject = new Set(
    actions
      .filter((a) => (a.parameters ?? []).some((p) => p.name === "p_project_id"))
      .map((a) => a.key),
  );
  // The values this project's type may use, per kind. A failed read leaves the
  // map empty and the registry's own enum lists apply, as they did before.
  const vocabulary = new Map<string, string[]>();
  if (vocabRes.error) {
    console.error("Failed to load vocabulary", vocabRes.error);
  }
  for (const v of (vocabRes.data ?? []) as Array<{ kind: string; value: string; applies_to: string | null }>) {
    if (v.applies_to !== null && v.applies_to !== project.project_type) continue;
    const list = vocabulary.get(v.kind) ?? [];
    list.push(v.value);
    vocabulary.set(v.kind, list);
  }
  const tools = buildTools(types, actions, vocabulary);

  const index = new ObjectIndex(typeForTable);
  const changed: Array<
    ObjectRef & { number: string; via: string; cascaded: boolean }
  > = [];

  const anthropic = new Anthropic({ apiKey: anthropicKey });

  // Which column carries the project, per table. RLS already hides other
  // members' projects, but a caller on two projects can legitimately read both
  // -- so without this the agent would answer a question about the property
  // using rows from the ketch. Correct permissions, wrong answer.
  const projectColumn = (table: string): string | null => {
    if (table === "projects") return "id";
    if (table === "vessels") return null; // reached through its project
    if (table === "parts" || table === "spaces") return null; // belong to the asset; see scopeParts
    return "project_id";
  };

  // A part belongs to the vessel, or to the project when it is a property.
  // RLS would also show parts of the caller's other boats; this keeps the
  // answer to the asset this conversation is about.
  // deno-lint-ignore no-explicit-any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scopeParts = (query: any) =>
    project.vessel_id ? query.eq("vessel_id", project.vessel_id) : query.eq("project_id", projectId);

  /** Dispatches one tool call. Table names come from the registry, never the model. */
  async function runTool(name: string, input: Record<string, unknown>) {
    if (name === "list_objects") {
      const table = tableFor.get(String(input.object_type));
      if (!table) return { error: `Unknown object type: ${input.object_type}` };
      const limit = Math.min(Math.max(Number(input.limit) || 25, 1), MAX_ROWS);
      let query = supabase.from(table).select("*").limit(limit);
      const column = projectColumn(table);
      if (column) query = query.eq(column, projectId);
      if (table === "parts" || table === "spaces") query = scopeParts(query);
      if (table === "vessels" && project.vessel_name === null) return { rows: [] };
      const { data, error } = await query;
      if (error) return { error: error.message };
      index.harvest(table, data);
      return { rows: data };
    }

    if (name === "get_object") {
      const table = tableFor.get(String(input.object_type));
      if (!table) return { error: `Unknown object type: ${input.object_type}` };
      let query = supabase.from(table).select("*").eq("id", String(input.id));
      const column = projectColumn(table);
      if (column) query = query.eq(column, projectId);
      if (table === "parts" || table === "spaces") query = scopeParts(query);
      const { data, error } = await query.maybeSingle();
      if (error) return { error: error.message };
      if (!data) return { error: "No object with that id on this project." };
      index.harvest(table, data);
      return { object: data };
    }

    if (name === "get_event_history") {
      const limit = Math.min(Math.max(Number(input.limit) || 20, 1), MAX_ROWS);
      const { data, error } = await supabase
        .from("world_model_events")
        .select("*")
        .eq("project_id", projectId)
        .order("triggered_at", { ascending: false })
        .limit(limit);
      return error ? { error: error.message } : { events: data };
    }

    if (name === "get_decisions") {
      const limit = Math.min(Math.max(Number(input.limit) || 20, 1), MAX_ROWS);
      let q = supabase
        .from("decisions")
        .select(
          "kind, subject_type, subject_number, proposed_by_agent, proposed_by_name, proposed_at, proposal, cost_amount, schedule_days, outcome, decided_by_name, decided_by_role, decided_via, decided_at, reason",
        )
        .eq("project_id", projectId)
        .order("decided_at", { ascending: false })
        .limit(limit);
      if (input.kind === "OWNER_APPROVAL" || input.kind === "AGENT_PROPOSAL") q = q.eq("kind", input.kind);
      if (input.outcome === "ACCEPTED" || input.outcome === "REJECTED") q = q.eq("outcome", input.outcome);
      const { data, error } = await q;
      return error ? { error: error.message } : { decisions: data };
    }

    if (name === "get_schedule") {
      const [wpRes, depRes, coRes, defectRes] = await Promise.all([
        supabase
          .from("work_packages")
          .select("id, wp_number, title, discipline, status, planned_start, planned_end, actual_start, actual_end, baseline_start, baseline_end")
          .eq("project_id", projectId),
        supabase
          .from("work_package_dependencies")
          .select("predecessor_id, successor_id, kind, lag_days")
          .eq("project_id", projectId)
          .is("removed_at", null),
        supabase
          .from("change_orders")
          .select("co_number, status, schedule_delta_days, defect_record_id")
          .eq("project_id", projectId),
        supabase
          .from("defect_records")
          .select("id, work_package_id")
          .eq("project_id", projectId),
      ]);
      const failed = wpRes.error ?? depRes.error ?? coRes.error ?? defectRes.error;
      if (failed) return { error: failed.message };

      const wps = wpRes.data ?? [];
      index.harvest("work_packages", wps);
      const deps = depRes.data ?? [];
      // The engine counts days in the viewer's calendar; the function runs in
      // UTC, which is the same day for Italy outside 00:00-02:00.
      const sched = computeSchedule({
        workPackages: wps,
        dependencies: deps,
        delays: delaysFromChangeOrders(coRes.data ?? [], defectRes.data ?? []),
        today: new Date().toISOString().slice(0, 10),
      });
      const day = (d: number | null) => (d === null ? null : fromDay(d));
      const numberOf = (id: string) => sched.byId[id]?.wpNumber ?? id;
      // The days the boat's crew logged in the yard for this project (migration 037).
      const { data: yardDays } = await supabase.rpc("yard_days", { p_project_id: projectId });

      return {
        today: day(sched.today),
        yard_days_logged: yardDays ?? [],
        committed_finish: day(sched.committedFinish),
        forecast_finish: day(sched.forecastFinish),
        finish_slip_days:
          sched.forecastFinish !== null && sched.committedFinish !== null
            ? sched.forecastFinish - sched.committedFinish
            : null,
        has_baseline: sched.baselineFinish !== null,
        critical_path: sched.criticalPath.map(numberOf),
        unscheduled: sched.unscheduled.map(numberOf),
        work_packages: sched.items.map((it) => ({
          id: it.id,
          wp_number: it.wpNumber,
          title: it.title,
          status: it.status,
          planned: it.scheduled ? [day(it.plannedStart), day(it.plannedEnd)] : null,
          forecast: it.forecastStart !== null ? [day(it.forecastStart), day(it.forecastEnd)] : null,
          baseline: it.baselineStart !== null ? [day(it.baselineStart), day(it.baselineEnd)] : null,
          slip_days: it.slipDays,
          float_days: it.floatDays,
          critical: it.critical,
          pushed_by: it.drivenBy,
          late_start: it.lateStart || undefined,
          overdue: it.overdue || undefined,
          change_order_delay_days: it.delayDays || undefined,
          change_orders: it.delaySources.length ? it.delaySources : undefined,
          awaiting_owner_decision: it.awaitingApproval || undefined,
          waits_on: deps
            .filter((d) => d.successor_id === it.id)
            .map((d) => ({ wp_number: numberOf(d.predecessor_id), kind: d.kind, lag_days: d.lag_days })),
        })),
      };
    }

    if (name === "simulate_decision") {
      const ref = String(input.change_order ?? "").trim();
      if (!ref) return { error: "change_order is required" };
      const [wpRes, depRes, coRes, defectRes, apprRes, projRes] = await Promise.all([
        supabase
          .from("work_packages")
          .select("id, wp_number, title, discipline, status, planned_start, planned_end, actual_start, actual_end, baseline_start, baseline_end")
          .eq("project_id", projectId),
        supabase
          .from("work_package_dependencies")
          .select("predecessor_id, successor_id, kind, lag_days")
          .eq("project_id", projectId)
          .is("removed_at", null),
        supabase
          .from("change_orders")
          .select("id, co_number, title, status, cost_delta, schedule_delta_days, defect_record_id")
          .eq("project_id", projectId),
        supabase.from("defect_records").select("id, work_package_id").eq("project_id", projectId),
        supabase.from("owner_approvals").select("approval_number, change_order_id").eq("project_id", projectId),
        supabase.from("projects").select("planned_delivery, budget_locked, budget_contingency").eq("id", projectId).maybeSingle(),
      ]);
      const failed = wpRes.error ?? depRes.error ?? coRes.error ?? defectRes.error ?? apprRes.error ?? projRes.error;
      if (failed) return { error: failed.message };

      const cos = coRes.data ?? [];
      const viaApproval = (apprRes.data ?? []).find((a) => a.approval_number === ref)?.change_order_id;
      const co = cos.find((c) => c.id === ref || c.co_number === ref || c.id === viaApproval);
      if (!co) return { error: `No change order ${ref} on this project` };

      // Payment stages only for those who may read them: payment_status refuses
      // everyone else, and a refusal here just means no stages in the answer.
      let stages: DecisionStage[] = [];
      const { data: pay, error: payErr } = await supabase.rpc("payment_status", { p_project_id: projectId });
      if (!payErr && Array.isArray(pay)) {
        type View = {
          agreement: { status: string; currency: string };
          milestones: Array<{ milestone: { id: string; title: string; amount: number; due_date: string | null; status: string }; conditions: Array<{ type: string; id?: string }> }>;
        };
        stages = (pay as View[]).filter((p) => p.agreement.status === "ACTIVE").flatMap((p) =>
          p.milestones.map((m) => ({
            id: m.milestone.id, title: m.milestone.title, amount: Number(m.milestone.amount),
            currency: p.agreement.currency, due_date: m.milestone.due_date, status: m.milestone.status,
            conditions: m.conditions.map((c) => ({ type: c.type, id: c.id })),
          }))
        );
      }

      index.harvest("work_packages", wpRes.data ?? []);
      const p = projRes.data;
      const impact = simulateDecision({
        workPackages: wpRes.data ?? [],
        dependencies: depRes.data ?? [],
        changeOrders: cos,
        defects: defectRes.data ?? [],
        today: new Date().toISOString().slice(0, 10),
        changeOrderId: co.id,
        plannedDelivery: p?.planned_delivery ?? null,
        budget: p ? { locked: p.budget_locked, contingency: p.budget_contingency } : undefined,
        stages,
      });
      if (!impact) return { error: `Could not simulate ${ref}` };
      const day = (d: number | null) => (d === null ? null : fromDay(d));
      return {
        change_order: co.co_number,
        status: co.status,
        summary: describeDecision(impact),
        finish_if_rejected: day(impact.finishIfRejected),
        finish_if_approved: day(impact.finishIfApproved),
        finish_delta_days: impact.finishDeltaDays,
        planned_delivery: day(impact.plannedDelivery),
        days_late_if_approved: impact.lateIfApproved,
        days_late_if_rejected: impact.lateIfRejected,
        on_critical_path: impact.onCriticalPath,
        placed_on_plan: impact.placed,
        moved: impact.moved.map((m) => ({ wp_number: m.wpNumber, end_if_rejected: day(m.endIfRejected), end_if_approved: day(m.endIfApproved), days: m.days, critical: m.critical })),
        payment_stages: impact.stages.map((s) => ({ title: s.title, amount: s.amount, currency: s.currency, due: day(s.dueDate), ready_if_approved: day(s.readyIfApproved), misses_due_date: s.missesDueDate })),
        budget: impact.budget,
      };
    }

    if (name === "get_parts") {
      const isBoat = project.project_type !== "PROPERTY";
      if (isBoat && !project.vessel_id) {
        return {
          parts: [],
          note: "This project has no vessel recorded, and parts belong to the vessel. Record the boat with action_set_project_vessel first.",
        };
      }
      const { data: partRows, error: partsError } = await scopeParts(
        supabase.from("parts").select("*").order("name"),
      );
      if (partsError) return { error: partsError.message };
      const parts = (partRows ?? []) as Array<Record<string, unknown> & { id: string; name: string; parent_id: string | null; removed_at: string | null }>;
      const byId = new Map(parts.map((p) => [p.id, p]));
      const [spacesRes, connectionsRes] = await Promise.all([
        scopeParts(supabase.from("spaces").select("id, name, parent_id").is("removed_at", null)),
        scopeParts(supabase.from("part_connections").select("id, from_part_id, to_part_id, kind, label").is("removed_at", null)),
      ]);
      const spaceRows = (spacesRes.data ?? []) as Array<{ id: string; name: string; parent_id: string | null }>;
      const spaceById = new Map(spaceRows.map((x) => [x.id, x]));
      const spacePath = (id: string): string | undefined => {
        const names: string[] = [];
        const seen = new Set<string>();
        let cur = spaceById.get(id);
        while (cur && !seen.has(cur.id)) {
          names.unshift(cur.name);
          seen.add(cur.id);
          cur = cur.parent_id ? spaceById.get(cur.parent_id) : undefined;
        }
        return names.length ? names.join(" > ") : undefined;
      };
      const connections = (connectionsRes.data ?? []) as Array<{ id: string; from_part_id: string; to_part_id: string; kind: string; label: string | null }>;
      const pathOf = (p: { id: string; name: string; parent_id: string | null }) => {
        const names = [p.name];
        const seen = new Set([p.id]);
        let cur = p;
        while (cur.parent_id && byId.has(cur.parent_id) && !seen.has(cur.parent_id)) {
          cur = byId.get(cur.parent_id)!;
          seen.add(cur.id);
          names.unshift(cur.name);
        }
        return names.join(" > ");
      };

      // Numbers for the records parts are linked to, so the answer can name them.
      const numberFor = async (links: Array<{ object_type: string; object_id: string }>) => {
        const tables: Record<string, [string, string]> = {
          WORK_PACKAGE: ["work_packages", "wp_number"],
          DEFECT_RECORD: ["defect_records", "ncr_number"],
          INSPECTION_EVENT: ["inspection_events", "inspection_number"],
          CHANGE_ORDER: ["change_orders", "co_number"],
          DOCUMENT: ["documents", "doc_number"],
        };
        const out = new Map<string, Record<string, unknown>>();
        await Promise.all(
          Object.entries(tables).map(async ([type, [table, numberCol]]) => {
            const ids = links.filter((l) => l.object_type === type).map((l) => l.object_id);
            if (!ids.length) return;
            const statusCol = type === "INSPECTION_EVENT" ? "result" : "status";
            const { data } = await supabase
              .from(table)
              .select(`id, project_id, ${numberCol}, title, ${statusCol}`)
              .in("id", ids);
            index.harvest(table, data ?? []);
            for (const row of (data ?? []) as unknown as Record<string, unknown>[]) {
              out.set(String(row.id), {
                number: row[numberCol],
                title: row.title,
                status: row[statusCol],
                project_id: row.project_id,
              });
            }
          }),
        );
        return out;
      };

      if (typeof input.part_id === "string" && input.part_id) {
        const part = byId.get(input.part_id);
        if (!part) return { error: "No part with that id on this asset." };
        const [linksRes, eventsRes] = await Promise.all([
          supabase.from("part_links").select("*").eq("part_id", part.id).order("created_at"),
          supabase
            .from("world_model_events")
            .select("event_type, after_state, before_state, triggered_by_name, triggered_at, project_id")
            .eq("object_type", "PART")
            .eq("object_id", part.id)
            .order("triggered_at")
            .limit(MAX_ROWS),
        ]);
        if (linksRes.error) return { error: linksRes.error.message };
        const links = linksRes.data ?? [];
        const records = await numberFor(links);
        const projectIds = [...new Set(links.map((l) => l.project_id))];
        const { data: projectNames } = projectIds.length
          ? await supabase.from("projects").select("id, name").in("id", projectIds)
          : { data: [] };
        const nameOf = new Map((projectNames ?? []).map((p: { id: string; name: string }) => [p.id, p.name]));
        // Upstream: what this part depends on. Downstream: everything that
        // depends on it, followed through the connections (a breaker protects
        // a pump that drains a bilge...), so "what stops if this fails" has a
        // whole answer, not just the first hop.
        const nameAt = (id: string) => {
          const x = byId.get(id);
          return x ? pathOf(x) : "(a part you cannot see)";
        };
        const upstream = connections
          .filter((c) => c.to_part_id === part.id)
          .map((c) => ({ connection_id: c.id, kind: c.kind, from: nameAt(c.from_part_id), from_id: c.from_part_id, label: c.label ?? undefined }));
        const downstream: Array<{ depth: number; kind: string; part: string; part_id: string; via: string; label?: string }> = [];
        const visited = new Set([part.id]);
        let frontier = [part.id];
        for (let depth = 1; depth <= 6 && frontier.length; depth++) {
          const next: string[] = [];
          for (const from of frontier) {
            for (const c of connections.filter((x) => x.from_part_id === from)) {
              if (visited.has(c.to_part_id)) continue;
              visited.add(c.to_part_id);
              next.push(c.to_part_id);
              downstream.push({ depth, kind: c.kind, part: nameAt(c.to_part_id), part_id: c.to_part_id, via: nameAt(from), label: c.label ?? undefined });
            }
          }
          frontier = next;
        }
        const { data: drawn } = await supabase
          .from("part_references")
          .select("page, sheet, grid, document:documents(title, doc_number)")
          .eq("part_id", part.id)
          .limit(MAX_ROWS);
        // Orders for it on this project (migration 050), with the order id
        // action_update_part_order needs.
        const { data: orders } = await supabase
          .from("part_orders")
          .select("id, supplier, reference, ordered_on, expected_on, received_on, cancelled_at, cancelled_reason, work_package:work_packages(wp_number, title)")
          .eq("part_id", part.id)
          .eq("project_id", projectId)
          .order("created_at");

        return {
          orders: orders ?? [],
          part: { ...part, path: pathOf(part), space: typeof part.space_id === "string" ? spacePath(part.space_id) : undefined },
          upstream,
          downstream,
          drawn_in: drawn ?? [],
          sub_parts: parts.filter((p) => p.parent_id === part.id && !p.removed_at).map((p) => ({ id: p.id, name: p.name })),
          record: links.map((l) => ({
            object_type: l.object_type,
            ...(records.get(l.object_id) ?? { number: null, title: "(not visible to you)" }),
            project: l.project_id === projectId ? "this project" : nameOf.get(l.project_id) ?? "another project",
            linked_at: l.created_at,
            removed: l.removed_at ? { at: l.removed_at, reason: l.removed_reason } : undefined,
          })),
          events: eventsRes.error ? [] : eventsRes.data,
        };
      }

      const { data: linkRows, error: linksError } = await supabase
        .from("part_links")
        .select("part_id, object_type, object_id")
        .eq("project_id", projectId)
        .is("removed_at", null);
      if (linksError) return { error: linksError.message };
      const records = await numberFor(linkRows ?? []);
      const linksFor = new Map<string, string[]>();
      for (const l of linkRows ?? []) {
        const number = records.get(l.object_id)?.number;
        if (typeof number !== "string") continue;
        linksFor.set(l.part_id, [...(linksFor.get(l.part_id) ?? []), number]);
      }
      const includeRemoved = input.include_removed === true;
      return {
        asset: project.vessel_name ?? project.name,
        parts: parts
          .filter((p) => includeRemoved || !p.removed_at)
          .map((p) => ({
            id: p.id,
            path: pathOf(p),
            parent_id: p.parent_id,
            category: p.category ?? undefined,
            kind: p.kind ?? undefined,
            designation: p.designation ?? undefined,
            space: typeof p.space_id === "string" ? spacePath(p.space_id) : undefined,
            safety_critical: p.safety_critical === true || undefined,
            location: p.location ?? undefined,
            manufacturer: p.manufacturer ?? undefined,
            model: p.model ?? undefined,
            serial_number: p.serial_number ?? undefined,
            installed_on: p.installed_on ?? undefined,
            removed: p.removed_at ? p.removed_reason ?? true : undefined,
            linked_here: linksFor.get(p.id),
          })),
      };
    }

    // One object's whole story. The row alone is what someone believed when
    // they filed it; the events carry the reasons, and the thread carries what
    // people said afterwards. Reporting an NCR's cost from the row and calling
    // the closure uncommented -- when the comment is sitting on its thread --
    // is exactly the failure this exists to prevent.
    if (name === "get_maintenance") {
      if (!project.vessel_id) return { error: "This project has no vessel, so no maintenance record." };
      const partId = typeof input.part_id === "string" && input.part_id ? input.part_id : null;
      let readingsQ = supabase
        .from("part_readings")
        .select("id, part_id, kind, value, unit, read_at, note, reset_reason, recorded_by_name, voided_at, void_reason")
        .eq("vessel_id", project.vessel_id)
        .order("read_at", { ascending: false })
        .limit(40);
      let servicesQ = supabase
        .from("service_records")
        .select("id, part_id, interval_id, done_on, hours_at, note, is_baseline, work_package_id, recorded_by_name, voided_at, void_reason")
        .eq("vessel_id", project.vessel_id)
        .order("done_on", { ascending: false })
        .limit(40);
      if (partId) {
        readingsQ = readingsQ.eq("part_id", partId);
        servicesQ = servicesQ.eq("part_id", partId);
      }
      const [dueRes, readingsRes, servicesRes] = await Promise.all([
        supabase.rpc("service_due", { p_project_id: projectId }),
        readingsQ,
        servicesQ,
      ]);
      const failed = [dueRes, readingsRes, servicesRes].find((r) => r.error);
      if (failed?.error) return { error: failed.error.message };
      const due = ((dueRes.data ?? []) as Array<{ part_id: string }>).filter((r) => !partId || r.part_id === partId);
      return { intervals: due, readings: readingsRes.data, services: servicesRes.data };
    }

    if (name === "get_finance") {
      // Finance is private to the owner side and the captain (can_read_finance).
      // RLS would return nothing anyway; saying so stops the model reading an
      // empty ledger as "nothing was spent".
      const { data: allowed, error: allowedError } = await supabase.rpc("can_read_finance", {
        p_vessel_id: project.vessel_id,
        p_project_id: projectId,
      });
      if (allowedError) return { error: allowedError.message };
      if (!allowed) return { error: `The money of this asset is kept by the owner, the owner's rep and the captain; ${actorName} is not one of them, so say so and do not guess figures.` };

      const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
      const todayStr = new Date().toISOString().slice(0, 10);
      const to = isDay(input.to) ? input.to : todayStr;
      const from = isDay(input.from) ? input.from : `${to.slice(0, 4)}-01-01`;
      if (Date.parse(from) > Date.parse(to)) return { error: "from is after to" };
      const afterTo = new Date(Date.parse(to) + 86_400_000).toISOString().slice(0, 10);

      const accountsQ = supabase.from("finance_accounts").select("id, name, provider, currency, closed_at");
      const txQ = supabase
        .from("finance_transactions")
        .select("id, account_id, booked_at, amount, currency, fee, original_amount, original_currency, counterparty, description, reference, state")
        .gte("booked_at", `${from}T00:00:00Z`)
        .lt("booked_at", `${afterTo}T00:00:00Z`)
        .order("booked_at", { ascending: false })
        .limit(300);
      const [accountsRes, txRes, summaryRes, byObjectRes] = await Promise.all([
        scopeParts(accountsQ),
        scopeParts(txQ),
        supabase.rpc("finance_summary", { p_project_id: projectId, p_from: from, p_to: to }),
        supabase.rpc("finance_by_object", { p_project_id: projectId }),
      ]);
      const failed = [accountsRes, txRes, summaryRes, byObjectRes].find((r) => r.error);
      if (failed?.error) return { error: failed.error.message };

      type Tx = { id: string; amount: number; state: string };
      const txs = (txRes.data ?? []) as Tx[];
      const ids = txs.map((t) => t.id);
      const allocations: Array<{ transaction_id: string; amount: number; removed_at: string | null }> = [];
      const receiptCount = new Map<string, number>();
      // Ids go in the URL: 100 at a time.
      for (let i = 0; i < ids.length; i += 100) {
        const chunk = ids.slice(i, i + 100);
        const [aRes, rRes] = await Promise.all([
          supabase
            .from("finance_allocations")
            .select("transaction_id, amount, category, object_type, object_id, note, created_by_name, removed_at, removed_reason")
            .in("transaction_id", chunk),
          supabase.from("finance_receipts").select("transaction_id").in("transaction_id", chunk).is("removed_at", null),
        ]);
        if (aRes.error) return { error: aRes.error.message };
        if (rRes.error) return { error: rRes.error.message };
        allocations.push(...(aRes.data ?? []));
        for (const r of rRes.data ?? []) receiptCount.set(r.transaction_id, (receiptCount.get(r.transaction_id) ?? 0) + 1);
      }
      const rows = txs.map((t) => {
        const own = allocations.filter((a) => a.transaction_id === t.id);
        const taken = own.filter((a) => !a.removed_at).reduce((sum, a) => sum + Number(a.amount), 0);
        const moved = !["DECLINED", "FAILED", "REVERTED"].includes(t.state);
        return {
          ...t,
          not_yet_allocated: moved ? Math.round((Math.abs(Number(t.amount)) - taken) * 100) / 100 : 0,
          allocations: own.map(({ transaction_id: _t, ...a }) => a),
          receipts: receiptCount.get(t.id) ?? 0,
        };
      });
      return {
        from,
        to,
        accounts: accountsRes.data,
        summary: summaryRes.data,
        cost_by_object_all_time: byObjectRes.data,
        transactions: input.only_unallocated === true ? rows.filter((r) => r.not_yet_allocated > 0.004) : rows,
        truncated: txs.length === 300 ? "only the latest 300 transactions in the range; narrow the dates for older ones" : undefined,
      };
    }

    if (name === "get_logbook") {
      // A boat's log lives on its OPERATIONS project (migration 032). From a
      // refit project of the same vessel, read that one -- the projects read
      // runs on the caller's JWT, so it is found only if they are on it.
      let logProjectId = projectId;
      if (project.project_type !== "OPERATIONS") {
        if (!project.vessel_id) return { error: "This project has no vessel, so there is no logbook." };
        const { data: ops, error: opsError } = await supabase
          .from("projects")
          .select("id")
          .eq("vessel_id", project.vessel_id)
          .eq("project_type", "OPERATIONS")
          .maybeSingle();
        if (opsError) return { error: opsError.message };
        if (!ops) return { error: "This boat has no logbook you can read: none has been opened, or you are not on it." };
        logProjectId = String(ops.id);
      }

      const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
      const dayMs = 86_400_000;
      const todayStr = new Date().toISOString().slice(0, 10);
      const to = isDay(input.to) ? input.to : todayStr;
      let from = isDay(input.from) ? input.from : new Date(Date.parse(to) - 13 * dayMs).toISOString().slice(0, 10);
      if (Date.parse(from) > Date.parse(to)) return { error: "from is after to" };
      // Keep the answer readable: two months at most.
      if ((Date.parse(to) - Date.parse(from)) / dayMs > 61) from = new Date(Date.parse(to) - 61 * dayMs).toISOString().slice(0, 10);
      const afterTo = new Date(Date.parse(to) + dayMs).toISOString().slice(0, 10);
      const [year, month] = to.split("-").map(Number);

      const [daysRes, entriesRes, crewRes, restRes, certRes, seaRes] = await Promise.all([
        supabase
          .from("log_days")
          .select("log_date, status, position, port_from, port_to, nautical_miles, watchkeeping, notes, updated_by_name, log_day_crew(crew_id, attendance)")
          .eq("project_id", logProjectId)
          .gte("log_date", from)
          .lte("log_date", to)
          .order("log_date"),
        supabase
          .from("log_entries")
          .select("id, occurred_at, kind, body, part_id, author_name, voided_at, voided_by_name, void_reason, defect_id")
          .eq("project_id", logProjectId)
          .gte("occurred_at", `${from}T00:00:00Z`)
          .lt("occurred_at", `${afterTo}T00:00:00Z`)
          .order("occurred_at")
          .limit(500),
        // Names and roles only: contact details stay out of the conversation.
        supabase
          .from("crew")
          .select("id, first_name, last_name, position, department, joined_on, left_on")
          .eq("project_id", logProjectId),
        supabase.rpc("rest_summary", { p_project_id: logProjectId, p_year: year, p_month: month }),
        supabase
          .from("crew_certificates")
          .select("crew_id, title, number, issued_by, issued_on, expires_on, retired_at, retired_reason")
          .eq("project_id", logProjectId),
        // Days aboard per crew member over the whole log.
        supabase.rpc("sea_time", { p_project_id: logProjectId }),
      ]);
      const failed = [daysRes, entriesRes, crewRes].find((r) => r.error);
      if (failed?.error) return { error: failed.error.message };

      const logged = new Set((daysRes.data ?? []).map((d: { log_date: string }) => d.log_date));
      const unlogged: string[] = [];
      // Only days that are over: today is still being written.
      for (let t = Date.parse(from); t <= Date.parse(to) && t < Date.parse(todayStr); t += dayMs) {
        const d = new Date(t).toISOString().slice(0, 10);
        if (!logged.has(d)) unlogged.push(d);
      }
      return {
        logbook_project_id: logProjectId,
        from,
        to,
        days: daysRes.data,
        entries: entriesRes.data,
        crew: crewRes.data,
        unlogged_days: unlogged,
        hours_of_rest: restRes.error ? null : { year, month, ...(restRes.data as Record<string, unknown>) },
        certificates: certRes.error ? null : certRes.data,
        sea_time_all: seaRes.error ? null : seaRes.data,
      };
    }

    if (name === "get_object_story") {
      const objectType = String(input.object_type);
      const table = tableFor.get(objectType);
      if (!table) return { error: `Unknown object type: ${objectType}` };
      const id = String(input.id);

      const objectQuery = supabase.from(table).select("*").eq("id", id);
      const objectColumn = projectColumn(table);

      const [objectRes, eventsRes, messagesRes] = await Promise.all([
        (objectColumn
          ? objectQuery.eq(objectColumn, projectId)
          : objectQuery).maybeSingle(),
        supabase
          .from("world_model_events")
          .select("*")
          .eq("project_id", projectId)
          .eq("object_type", objectType)
          .eq("object_id", id)
          .order("triggered_at", { ascending: true })
          .limit(MAX_ROWS),
        supabase
          .from("messages")
          .select("*")
          .eq("project_id", projectId)
          .eq("linked_object_type", objectType)
          .eq("linked_object_id", id)
          .order("created_at", { ascending: true })
          .limit(MAX_ROWS),
      ]);

      if (objectRes.error) return { error: objectRes.error.message };
      if (!objectRes.data) return { error: "No object with that id on this project." };
      index.harvest(table, objectRes.data);

      return {
        object: objectRes.data,
        events: eventsRes.error ? [] : eventsRes.data,
        messages: messagesRes.error ? [] : messagesRes.data,
        events_error: eventsRes.error?.message,
        messages_error: messagesRes.error?.message,
      };
    }

    if (actionKeys.has(name)) {
      // The project is supplied here rather than left to the model. Every
      // creating Action takes p_project_id and refuses to guess when the caller
      // is on more than one, so omitting it would turn a normal request into an
      // error the model would then try to "fix" by picking one.
      //
      // Nulls are dropped first. An argument sent as null overrides the SQL
      // default rather than falling back to it: action_post_message with
      // p_kind: null fails a NOT NULL constraint instead of filing a NOTE.
      // Omitting an optional field is what the model means by null anyway.
      const given: Record<string, unknown> = Object.fromEntries(
        Object.entries(input).filter(([, v]) => v !== null && v !== undefined),
      );
      // A document from Storage must be one of this message's attachments, and
      // its size and type are taken from the upload, not from the model.
      const attachment = name === "action_register_document" && typeof given.p_storage_path === "string"
        ? attachments.find((a) => a.path === given.p_storage_path)
        : undefined;
      if (name === "action_register_document" && typeof given.p_storage_path === "string") {
        if (!attachment) return { error: "p_storage_path must be one of the files attached to this message, exactly as given." };
        if (filed.has(attachment.path)) return { error: `${attachment.name} is already filed; link that document instead of filing it twice.` };
        given.p_file_size = attachment.size;
        given.p_mime_type = attachment.type;
        // Claimed before the call: parallel tool calls must not file it twice.
        filed.add(attachment.path);
      }
      const args = actionTakesProject.has(name)
        ? { ...given, p_project_id: projectId }
        : given;

      // Goes through PostgREST as the caller. The Action validates, mutates and
      // logs atomically; a rejection here is the database refusing, not us.
      const { data, error } = await supabase.rpc(name, args);
      if (error) {
        if (attachment) filed.delete(attachment.path); // Not filed after all.
        return { error: error.message };
      }

      // An Action returns the object it changed plus anything the cascade
      // created alongside it ({ defect, change_order, approval }). Recording
      // them in order lets the console draw the propagation rather than leaving
      // the reader to reconstruct it from prose.
      //
      // Harvested into a fresh index, not diffed against the running one: an
      // Action often updates an object the agent had already read, and a diff
      // would report that nothing changed.
      const touched = new ObjectIndex(typeForTable);
      touched.harvest(undefined, data);
      index.harvest(undefined, data);

      let first = true;
      for (const [number, ref] of Object.entries(touched.toJSON())) {
        // The first object back is the Action's own target; the rest are what
        // the cascade produced.
        const existing = changed.findIndex((c) => c.id === ref.id);
        if (existing >= 0) changed.splice(existing, 1);
        changed.push({ ...ref, number, via: name, cascaded: !first });
        first = false;
      }
      return { result: data };
    }

    return { error: `Unknown tool: ${name}` };
  }

  /** The user's message, with the attachments the model can see ahead of it. */
  async function userContent(): Promise<string | Anthropic.Beta.BetaContentBlockParam[]> {
    if (!attachments.length) return prompt;
    const blocks: Anthropic.Beta.BetaContentBlockParam[] = [];
    const lines: string[] = [];
    let pdfsRead = 0;
    for (const [i, a] of attachments.entries()) {
      const n = i + 1;
      let seen = "named only";
      if (a.preview) {
        blocks.push({ type: "text", text: `Attachment ${n}: ${a.name}` });
        blocks.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: a.preview } });
        seen = "photo, shown above";
      } else if (a.type === "application/pdf" && a.size <= MAX_PDF_BYTES && pdfsRead < MAX_PDFS_READ) {
        const { data, error } = await supabase.storage.from("project-documents").download(a.path);
        if (error || !data) {
          console.error("Could not read an attachment", a.path, error);
          seen = "could not be read";
        } else {
          pdfsRead++;
          blocks.push({ type: "text", text: `Attachment ${n}: ${a.name}` });
          blocks.push({
            type: "document",
            source: { type: "base64", media_type: "application/pdf", data: toBase64(new Uint8Array(await data.arrayBuffer())) },
            title: a.name,
          } as Anthropic.Beta.BetaContentBlockParam);
          seen = "PDF, shown above";
        }
      }
      lines.push(`${n}. ${a.name} (${a.type}, ${Math.max(1, Math.round(a.size / 1024))} KB; ${seen}) -- p_storage_path: ${a.path}`);
    }
    blocks.push({
      type: "text",
      text: `${prompt}\n\n[Files attached to this message, already uploaded to the project's storage. File each one with action_register_document, passing its p_storage_path exactly as given:\n${lines.join("\n")}]`,
    });
    return blocks;
  }

  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...history,
    { role: "user", content: await userContent() },
  ];

  /**
   * Files whatever the agent did not, against the project, so nothing uploaded
   * is left where no one can find it. Returns their names for the reply.
   */
  async function fileLeftovers(): Promise<string[]> {
    const names: string[] = [];
    for (const a of attachments) {
      if (filed.has(a.path)) continue;
      const args = {
        p_project_id: projectId,
        p_title: a.name,
        p_doc_type: a.type.startsWith("image/") ? "PHOTO" : "OTHER",
        p_storage_path: a.path,
        p_file_size: a.size,
        p_mime_type: a.type,
        p_linked_object_type: "PROJECT",
        p_linked_object_id: projectId,
      };
      let { error } = await supabase.rpc("action_register_document", args);
      if (error && args.p_doc_type === "PHOTO") {
        // A project type whose vocabulary has no PHOTO still takes OTHER.
        ({ error } = await supabase.rpc("action_register_document", { ...args, p_doc_type: "OTHER" }));
      }
      if (error) {
        console.error("Could not file an attachment", a.path, error);
        continue;
      }
      filed.add(a.path);
      names.push(a.name);
    }
    return names;
  }
  const system = buildSystemPrompt(types, links, actorName, project);
  const trace: Array<{ tool: string; input: unknown; ok: boolean }> = [];

  /** Progress for a streaming caller; a no-op for a plain JSON one. */
  type Emit = (event: Record<string, unknown>) => void;

  /**
   * The answer when time runs out: what was recorded, by number, so the reply
   * itself (replayed as history) tells the next request where to pick up.
   */
  async function outOfTime(): Promise<{ body: Record<string, unknown>; status: number }> {
    // The console continues only after a round that recorded something, and
    // never after its last; otherwise this request is the last word on the
    // attachments, and they are filed now.
    const continues = changed.length > 0 && body.lastRound !== true;
    const unsorted = continues ? [] : await fileLeftovers();
    const own = changed.filter((c) => !c.cascaded);
    const names = own.slice(0, 40).map((c) => c.number || c.label);
    const more = own.length > names.length ? `, and ${own.length - names.length} more` : "";
    return {
      body: {
        reply: own.length
          ? `Recorded so far (${own.length}): ${names.join("; ")}${more}.\n\nOne request has a time limit, so I stopped here. The rest of the list is not recorded yet.`
          : "I ran out of time before recording anything. Send the list in shorter parts.",
        unsorted,
        incomplete: true,
        trace,
        index: index.toJSON(),
        changed,
      },
      status: 200,
    };
  }

  /** Runs the model/tool loop and returns the body the console renders. */
  async function runAgent(emit: Emit): Promise<{ body: Record<string, unknown>; status: number }> {
    try {
      for (let turn = 0; turn < MAX_TURNS; turn++) {
        const left = startedAt + TIME_BUDGET_MS - Date.now();
        if (left < MIN_TURN_MS) return await outOfTime();
        emit({ type: "turn", turn });
        // Aborted at the budget rather than killed by the platform: a turn cut
        // short wrote nothing (its tool calls never ran), so stopping here
        // loses no record.
        const signal = AbortSignal.timeout(left);
        let response: Anthropic.Beta.BetaMessage;
        try {
          response = await anthropic.beta.messages.create({
            model: MODEL,
            max_tokens: 16000,
            // Tools and system are identical on every turn of the loop, and are
            // most of each request; caching them makes turns two onward cheaper
            // and faster to first token.
            cache_control: { type: "ephemeral" },
            system,
            tools,
            messages,
            thinking: { type: "adaptive" },
            output_config: { effort: "high" },
            // Opus 5's safety classifiers can decline a request outright. "default"
            // lets the API re-run it on the recommended fallback rather than
            // returning the refusal, routed by refusal category.
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
          } as Anthropic.Beta.MessageCreateParamsNonStreaming, { signal });
        } catch (err) {
          if (signal.aborted) return await outOfTime();
          throw err;
        }

        if (response.stop_reason === "refusal") {
          return {
            body: { error: "That request was declined. Try rephrasing it.", trace, index: index.toJSON(), changed },
            status: 200,
          };
        }

        // Push the whole content array, not just text -- thinking blocks must be
        // replayed unchanged on the next turn or the request is rejected.
        messages.push({ role: "assistant", content: response.content });

        const toolUses = response.content.filter(
          (b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use",
        );

        if (toolUses.length === 0) {
          const unsorted = await fileLeftovers();
          const reply = response.content
            .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
            .map((b) => b.text)
            .join("\n")
            .trim();
          return {
            body: {
              // A reply cut off by max_tokens is still worth showing, but the
              // reader should know it is not the whole answer.
              reply: response.stop_reason === "max_tokens"
                ? `${reply}\n\n(The reply was cut short.)`
                : reply,
              unsorted,
              trace,
              index: index.toJSON(),
              changed,
            },
            status: 200,
          };
        }

        // Parallel tool calls must all come back in ONE user message, or the model
        // learns to stop issuing them in parallel.
        const results = await Promise.all(
          toolUses.map(async (call) => {
            const out = await runTool(call.name, (call.input ?? {}) as Record<string, unknown>);
            const failed = typeof out === "object" && out !== null && "error" in out;
            const step = { tool: call.name, input: call.input, ok: !failed };
            trace.push(step);
            emit({ type: "tool", ...step });
            return {
              type: "tool_result" as const,
              tool_use_id: call.id,
              content: JSON.stringify(out),
              is_error: failed,
            };
          }),
        );

        messages.push({ role: "user", content: results });
      }

      const unsorted = await fileLeftovers();
      return {
        body: {
          unsorted,
          reply: changed.length
            ? "I ran out of steps before finishing. What is listed above was recorded; ask me to continue with the rest."
            : "I ran out of steps before finishing. Try narrowing the request.",
          trace,
          index: index.toJSON(),
          changed,
        },
        status: 200,
      };
    } catch (err) {
      console.error("Agent turn failed", err);
      const message = err instanceof Error ? err.message : String(err);
      // `changed` still ships on failure: an Action may have committed before a
      // later turn threw, and the user needs to know a record exists.
      return {
        body: { error: `The agent failed: ${message}`, trace, index: index.toJSON(), changed },
        status: 500,
      };
    }
  }

  // A plain JSON response holds the connection silent until the whole loop is
  // done -- for a ten-item job list that is several model turns, long enough
  // for a gateway to give up on an idle request. A caller that asks for a
  // stream gets newline-delimited JSON instead: progress as each tool runs,
  // a keepalive while the model thinks, and the same final body as the last
  // line. Opt-in, so a console that predates it keeps working unchanged.
  if (body.stream !== true) {
    const { body: out, status } = await runAgent(() => {});
    return json({ ...out, filed: [...filed] }, status, origin);
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const write = (event: Record<string, unknown>) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          // The caller went away. The loop still finishes, so an Action in
          // flight is not abandoned half-way; its output just has nowhere to go.
          open = false;
        }
      };
      const keepalive = setInterval(() => write({ type: "ping" }), KEEPALIVE_MS);
      try {
        const { body: out, status } = await runAgent(write);
        write({ type: "result", status, ...out, filed: [...filed] });
      } finally {
        clearInterval(keepalive);
        if (open) controller.close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache",
      ...corsHeaders(origin),
    },
  });
});
