import { supabase } from './supabase'
import type { Database, Json } from './database.types'
import type {
  Vessel,
  WorkPackageDependency,
  Part,
  PartLink,
  Space,
  PartConnection,
  PartReference,
  PartImport,
  Project,
  WorkPackage,
  InspectionEvent,
  DefectRecord,
  ChangeOrder,
  OwnerApproval,
  Document,
  ProjectMember,
  WorldModelEvent,
  Discipline,
  WorkPackageStatus,
  UserRole,
  Message,
  MessageKind,
  MessageSource,
  ObjectType,
  ActionItem,
  Crew,
  LogDay,
  LogDayCrew,
  LogEntry,
  LogStatus,
  AttendanceStatus,
  LogEntryKind,
  RestRecord,
  PartReading,
  ServiceInterval,
  ServiceRecord,
  ServiceDue,
  ReadingKind,
  CrewCertificate,
  SeaTime,
  YardDay,
  OrbEntry,
  FinanceAccount,
  FinanceTransaction,
  FinanceAllocation,
  FinanceImport,
  FinanceReceipt,
  FinanceConnection,
  FinanceSummaryRow,
  FinanceByObject,
} from './types'
import type { RestSchedule } from './rest-hours'

/** A project row carrying just enough of its vessel to name it. */
export type ProjectWithVessel = Project & { vessel: { name: string; asset_kind: string } | null }

// ─── Reads ────────────────────────────────────────────────────────────────────
//
// Every read takes the project explicitly. It used to be a module constant
// (`PROJECT_ID`) referenced by eleven queries, which made a second project
// impossible to add without touching all of them and made "which project is
// this?" a question with no answer at the type level. Row-level security
// enforces membership regardless; passing the id is what decides *which* of the
// caller's projects they are looking at.

/**
 * Every project the caller belongs to. RLS does the filtering.
 *
 * The vessel's name comes along because it is usually the name people actually
 * use: this project is called "5-Year Survey 2026" and everyone on it calls it
 * "Project ZERO", which is the ketch. A switcher that showed only the project
 * name would be correct and unrecognisable.
 */
export async function fetchMyProjects(): Promise<ProjectWithVessel[]> {
  const { data, error } = await supabase
    .from('projects')
    .select('*, vessel:vessels(name, asset_kind)')
    .order('created_at')
  if (error) throw error
  return (data ?? []) as ProjectWithVessel[]
}

/** A project's vessel, or null — a property project has none. */
export async function fetchVessel(vesselId: string | null): Promise<Vessel | null> {
  if (!vesselId) return null
  const { data, error } = await supabase
    .from('vessels')
    .select('*')
    .eq('id', vesselId)
    .maybeSingle()
  if (error) throw error
  return data
}

export async function fetchProject(
  projectId: string,
): Promise<Project & { vessel: Vessel | null }> {
  const { data, error } = await supabase
    .from('projects')
    .select('*, vessel:vessels(*)')
    .eq('id', projectId)
    .single()
  if (error) throw error
  return data
}

export async function fetchWorkPackages(projectId: string): Promise<WorkPackage[]> {
  const { data, error } = await supabase
    .from('work_packages')
    .select('*')
    .eq('project_id', projectId)
    .order('wp_number')
  if (error) throw error
  return data ?? []
}

/** Live dependencies only; removed links stay in the table as history. */
export async function fetchDependencies(projectId: string): Promise<WorkPackageDependency[]> {
  const { data, error } = await supabase
    .from('work_package_dependencies')
    .select('*')
    .eq('project_id', projectId)
    .is('removed_at', null)
  if (error) throw error
  return data ?? []
}

// ─── Scheduling ───────────────────────────────────────────────────────────────
//
// Migration 026. Every move on the Gantt is one of these Actions, so dragging
// a bar leaves the same kind of record as anything else: who, when, the dates
// before and after, and why.

export async function rescheduleWorkPackage(
  workPackageId: string,
  plannedStart: string | null,
  plannedEnd: string | null,
  reason?: string | null,
): Promise<WorkPackage> {
  const { data, error } = await supabase.rpc('action_reschedule_work_package', {
    p_work_package_id: workPackageId,
    p_planned_start: plannedStart ?? undefined,
    p_planned_end: plannedEnd ?? undefined,
    p_reason: reason ?? undefined,
  })
  const result = unwrap(data, error, 'Reschedule') as unknown as { work_package: WorkPackage }
  return result.work_package
}

export async function linkWorkPackages(
  predecessorId: string,
  successorId: string,
  kind: 'FS' | 'SS' = 'FS',
  lagDays = 0,
): Promise<WorkPackageDependency> {
  const { data, error } = await supabase.rpc('action_link_work_packages', {
    p_predecessor_id: predecessorId,
    p_successor_id: successorId,
    p_kind: kind,
    p_lag_days: lagDays,
  })
  const result = unwrap(data, error, 'Link work packages') as unknown as {
    dependency: WorkPackageDependency
  }
  return result.dependency
}

export async function unlinkWorkPackages(
  predecessorId: string,
  successorId: string,
  reason?: string | null,
): Promise<void> {
  const { error } = await supabase.rpc('action_unlink_work_packages', {
    p_predecessor_id: predecessorId,
    p_successor_id: successorId,
    p_reason: reason ?? undefined,
  })
  if (error) throw new Error(error.message)
}

export async function setScheduleBaseline(projectId: string, reason?: string | null): Promise<number> {
  const { data, error } = await supabase.rpc('action_set_schedule_baseline', {
    p_project_id: projectId,
    p_reason: reason ?? undefined,
  })
  const result = unwrap(data, error, 'Set baseline') as unknown as { baselined: number }
  return result.baselined
}

// ─── Parts ────────────────────────────────────────────────────────────────────
//
// Migration 027. A part belongs to the vessel (or, on a property project, to
// the project), so the same tree comes back on every project about that boat.
// Removed parts are returned too: they are history, and the page decides
// whether to show them.

/** The kinds of record a part can be linked to. */
export type PartLinkTarget = 'WORK_PACKAGE' | 'DEFECT_RECORD' | 'INSPECTION_EVENT' | 'CHANGE_ORDER' | 'DOCUMENT'

export async function fetchParts(projectId: string, vesselId: string | null): Promise<Part[]> {
  const query = supabase.from('parts').select('*').order('name')
  const { data, error } = vesselId
    ? await query.eq('vessel_id', vesselId)
    : await query.eq('project_id', projectId)
  if (error) throw error
  return data ?? []
}

/** Live links from this project's records to parts. */
export async function fetchPartLinks(projectId: string): Promise<PartLink[]> {
  const { data, error } = await supabase
    .from('part_links')
    .select('*')
    .eq('project_id', projectId)
    .is('removed_at', null)
  if (error) throw error
  return data ?? []
}

/** One record a part was linked to, on any project the caller can read. */
export interface PartHistoryEntry {
  link: PartLink
  objectType: PartLinkTarget
  number: string | null
  title: string | null
  status: string | null
  date: string | null
  projectId: string
  projectName: string | null
}

/**
 * Everything ever linked to a part, across every project on the asset that the
 * caller is a member of. RLS hides links on projects they are not on, so the
 * same call is safe for anyone; it simply shows them less.
 */
export async function fetchPartHistory(partId: string): Promise<PartHistoryEntry[]> {
  const { data: links, error } = await supabase
    .from('part_links')
    .select('*')
    .eq('part_id', partId)
    .order('created_at', { ascending: false })
  if (error) throw error
  if (!links?.length) return []

  const idsOf = (t: PartLinkTarget) => links.filter((l) => l.object_type === t).map((l) => l.object_id)
  const projectIds = [...new Set(links.map((l) => l.project_id))]
  const none = Promise.resolve({ data: [] as Record<string, unknown>[], error: null })
  const pick = (t: PartLinkTarget, table: string, columns: string) =>
    idsOf(t).length ? supabase.from(table as 'work_packages').select(columns).in('id', idsOf(t)) : none

  const [wps, defects, inspections, cos, docs, projects] = await Promise.all([
    pick('WORK_PACKAGE', 'work_packages', 'id, wp_number, title, status, planned_start'),
    pick('DEFECT_RECORD', 'defect_records', 'id, ncr_number, title, status, discovered_date'),
    pick('INSPECTION_EVENT', 'inspection_events', 'id, inspection_number, title, result, scheduled_date'),
    pick('CHANGE_ORDER', 'change_orders', 'id, co_number, title, status, created_at'),
    pick('DOCUMENT', 'documents', 'id, doc_number, title, status, uploaded_date'),
    supabase.from('projects').select('id, name').in('id', projectIds),
  ])
  for (const r of [wps, defects, inspections, cos, docs, projects]) if (r.error) throw r.error

  const rows = new Map<string, Record<string, unknown>>()
  for (const r of [wps, defects, inspections, cos, docs]) {
    for (const row of (r.data ?? []) as unknown as Record<string, unknown>[]) rows.set(String(row.id), row)
  }
  const projectName = new Map(
    ((projects.data ?? []) as { id: string; name: string }[]).map((p) => [p.id, p.name]),
  )
  const str = (v: unknown) => (v === null || v === undefined ? null : String(v))

  return links.map((link) => {
    const row = rows.get(link.object_id) ?? {}
    return {
      link,
      objectType: link.object_type as PartLinkTarget,
      number: str(row.wp_number ?? row.ncr_number ?? row.inspection_number ?? row.co_number ?? row.doc_number),
      title: str(row.title),
      status: str(row.status ?? row.result),
      date: str(row.planned_start ?? row.discovered_date ?? row.scheduled_date ?? row.uploaded_date ?? row.created_at),
      projectId: link.project_id,
      projectName: projectName.get(link.project_id) ?? null,
    }
  })
}

export interface PartInput {
  name?: string | null
  category?: string | null
  parentId?: string | null
  location?: string | null
  manufacturer?: string | null
  model?: string | null
  serialNumber?: string | null
  installedOn?: string | null
  notes?: string | null
}

export async function createPart(
  projectId: string,
  input: PartInput,
): Promise<{ part: Part; existing: boolean }> {
  const { data, error } = await supabase.rpc('action_create_part', {
    p_project_id: projectId,
    p_name: input.name ?? undefined,
    p_category: input.category ?? undefined,
    p_parent_id: input.parentId ?? undefined,
    p_location: input.location ?? undefined,
    p_manufacturer: input.manufacturer ?? undefined,
    p_model: input.model ?? undefined,
    p_serial_number: input.serialNumber ?? undefined,
    p_installed_on: input.installedOn ?? undefined,
    p_notes: input.notes ?? undefined,
  })
  return unwrap(data, error, 'Record part') as unknown as { part: Part; existing: boolean }
}

/** Omitted fields keep their value; fields named in `clear` are emptied. */
export async function updatePart(
  projectId: string,
  partId: string,
  input: PartInput,
  clear: string[] = [],
  reason?: string | null,
): Promise<Part> {
  const { data, error } = await supabase.rpc('action_update_part', {
    p_part_id: partId,
    p_project_id: projectId,
    p_name: input.name ?? undefined,
    p_category: input.category ?? undefined,
    p_parent_id: input.parentId ?? undefined,
    p_location: input.location ?? undefined,
    p_manufacturer: input.manufacturer ?? undefined,
    p_model: input.model ?? undefined,
    p_serial_number: input.serialNumber ?? undefined,
    p_installed_on: input.installedOn ?? undefined,
    p_notes: input.notes ?? undefined,
    p_clear: clear.length ? clear : undefined,
    p_reason: reason ?? undefined,
  })
  return (unwrap(data, error, 'Update part') as unknown as { part: Part }).part
}

export async function removePart(projectId: string, partId: string, reason: string): Promise<Part> {
  const { data, error } = await supabase.rpc('action_remove_part', {
    p_part_id: partId,
    p_reason: reason,
    p_project_id: projectId,
  })
  return (unwrap(data, error, 'Remove part') as unknown as { part: Part }).part
}

export async function linkPart(partId: string, objectType: PartLinkTarget, objectId: string): Promise<PartLink> {
  const { data, error } = await supabase.rpc('action_link_part', {
    p_part_id: partId,
    p_object_type: objectType,
    p_object_id: objectId,
  })
  return (unwrap(data, error, 'Link part') as unknown as { link: PartLink }).link
}

export async function unlinkPart(
  partId: string,
  objectType: PartLinkTarget,
  objectId: string,
  reason?: string | null,
): Promise<void> {
  const { error } = await supabase.rpc('action_unlink_part', {
    p_part_id: partId,
    p_object_type: objectType,
    p_object_id: objectId,
    p_reason: reason ?? undefined,
  })
  if (error) throw new Error(error.message)
}

// ─── Spaces, connections, drawings, imports ──────────────────────────────────
//
// Migration 028. Spaces and connections belong to the asset like parts do;
// references belong to the document's project; imports are drafts until applied.

export async function fetchSpaces(projectId: string, vesselId: string | null): Promise<Space[]> {
  const query = supabase.from('spaces').select('*').order('name')
  const { data, error } = vesselId
    ? await query.eq('vessel_id', vesselId)
    : await query.eq('project_id', projectId)
  if (error) throw error
  return data ?? []
}

/** Live connections between the asset's parts. */
export async function fetchPartConnections(projectId: string, vesselId: string | null): Promise<PartConnection[]> {
  const query = supabase.from('part_connections').select('*').is('removed_at', null)
  const { data, error } = vesselId
    ? await query.eq('vessel_id', vesselId)
    : await query.eq('project_id', projectId)
  if (error) throw error
  return data ?? []
}

/** Where a part is drawn, with the document it is drawn in. */
export type PartReferenceWithDocument = PartReference & {
  document: { id: string; title: string; doc_number: string; file_url: string | null; storage_path: string | null } | null
}

export async function fetchPartReferences(partId: string): Promise<PartReferenceWithDocument[]> {
  const { data, error } = await supabase
    .from('part_references')
    .select('*, document:documents(id, title, doc_number, file_url, storage_path)')
    .eq('part_id', partId)
    .order('page')
  if (error) throw error
  return (data ?? []) as unknown as PartReferenceWithDocument[]
}

export async function fetchPartImports(projectId: string): Promise<PartImport[]> {
  const { data, error } = await supabase
    .from('part_imports')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data ?? []
}

export async function fetchPartImport(id: string): Promise<PartImport | null> {
  const { data, error } = await supabase.from('part_imports').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  return data
}

export async function savePartImport(
  projectId: string,
  proposal: unknown,
  documentIds: string[] | null,
  importId: string | null,
): Promise<{ id: string }> {
  const { data, error } = await supabase.rpc('action_save_part_import', {
    p_project_id: projectId,
    p_proposal: proposal as never,
    p_document_ids: documentIds ?? undefined,
    p_import_id: importId ?? undefined,
  })
  return (unwrap(data, error, 'Save import') as unknown as { import: { id: string } }).import
}

export interface ImportSummary {
  spaces_created: number
  spaces_reused: number
  parts_created: number
  parts_reused: number
  connections: number
  references: number
  skipped: unknown[]
}

export async function applyPartImport(projectId: string, importId: string, proposal: unknown): Promise<ImportSummary> {
  const { data, error } = await supabase.rpc('action_apply_part_import', {
    p_import_id: importId,
    p_proposal: proposal as never,
    p_project_id: projectId,
  })
  return (unwrap(data, error, 'Apply import') as unknown as { result: ImportSummary }).result
}

export async function discardPartImport(projectId: string, importId: string): Promise<void> {
  const { error } = await supabase.rpc('action_discard_part_import', {
    p_import_id: importId,
    p_project_id: projectId,
  })
  if (error) throw new Error(error.message)
}

export async function createSpace(projectId: string, name: string, parentId: string | null): Promise<Space> {
  const { data, error } = await supabase.rpc('action_create_space', {
    p_project_id: projectId,
    p_name: name,
    p_parent_id: parentId ?? undefined,
  })
  return (unwrap(data, error, 'Record space') as unknown as { space: Space }).space
}

export interface PartDetailsInput {
  kind?: string | null
  designation?: string | null
  spaceId?: string | null
  safetyCritical?: boolean | null
}

export async function setPartDetails(
  projectId: string,
  partId: string,
  input: PartDetailsInput,
  clear: string[] = [],
): Promise<Part> {
  const { data, error } = await supabase.rpc('action_set_part_details', {
    p_part_id: partId,
    p_project_id: projectId,
    p_kind: input.kind ?? undefined,
    p_designation: input.designation ?? undefined,
    p_space_id: input.spaceId ?? undefined,
    p_safety_critical: input.safetyCritical ?? undefined,
    p_clear: clear.length ? clear : undefined,
  })
  return (unwrap(data, error, 'Set part details') as unknown as { part: Part }).part
}

/** A box on the 3D model, metres: centre and size (vessel-model.ts frame). */
export interface ModelBox {
  x: number
  y: number
  z: number
  sx: number
  sy: number
  sz: number
}

/** Puts a space where it really is on the model; null hands it back to the guess. */
export async function placeSpace(projectId: string, spaceId: string, box: ModelBox | null): Promise<Space> {
  const { data, error } = await supabase.rpc('action_place_space', {
    p_space_id: spaceId,
    p_project_id: projectId,
    p_box: (box ?? undefined) as unknown as Json,
    p_clear: box === null,
  })
  return (unwrap(data, error, 'Place space') as unknown as { space: Space }).space
}

/** Puts a part where it really is on the model; null hands it back to the guess. */
export async function placePart(
  projectId: string,
  partId: string,
  position: { x: number; y: number; z: number } | null,
): Promise<Part> {
  const { data, error } = await supabase.rpc('action_place_part', {
    p_part_id: partId,
    p_project_id: projectId,
    p_position: (position ?? undefined) as unknown as Json,
    p_clear: position === null,
  })
  return (unwrap(data, error, 'Place part') as unknown as { part: Part }).part
}

/** Gives a part its measured size in metres; null hands it back to the typical size. */
export async function sizePart(
  projectId: string,
  partId: string,
  size: { sx: number; sy: number; sz: number } | null,
): Promise<Part> {
  const { data, error } = await supabase.rpc('action_size_part', {
    p_part_id: partId,
    p_project_id: projectId,
    p_size: (size ?? undefined) as unknown as Json,
  })
  return (unwrap(data, error, 'Size part') as unknown as { part: Part }).part
}

// ─── The boat's own 3D file ───────────────────────────────────────────────────
//
// Added in migration 031. The file goes to Storage under the project's
// VESSEL_MODEL folder (member-only, never overwritten or deleted, migration
// 023), then an Action records it on the vessel so the change is in the log.

/** The largest file Storage accepts on this project (the bucket's limit). */
export const MODEL_FILE_LIMIT = 50 * 1024 * 1024

const MODEL_CONTENT_TYPES = { glb: 'model/gltf-binary', stl: 'model/stl', obj: 'model/obj' } as const
export type ModelFileFormat = keyof typeof MODEL_CONTENT_TYPES

/** The format from the file name, or null for anything the viewer cannot read. */
export function modelFormatOf(fileName: string): ModelFileFormat | null {
  const ext = fileName.toLowerCase().split('.').pop() ?? ''
  return ext in MODEL_CONTENT_TYPES ? (ext as ModelFileFormat) : null
}

export async function uploadVesselModel(projectId: string, file: File): Promise<Vessel> {
  const format = modelFormatOf(file.name)
  if (!format) throw new Error('Use a GLB, STL or OBJ file (export GLB from Rhino, Blender or most CAD tools)')
  if (file.size > MODEL_FILE_LIMIT) {
    throw new Error(`The file is ${(file.size / 1048576).toFixed(0)} MB; the limit is 50 MB. Export a lighter GLB (Draco compression or fewer polygons).`)
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const path = `${projectId}/VESSEL_MODEL/${Date.now()}_${safeName}`
  // Browsers give .glb and .stl no type at all, and the bucket only takes
  // listed types. Sent as bytes: for a File, supabase-js posts a multipart
  // form whose part carries the File's own (empty) type and ignores contentType.
  const { error: storageError } = await supabase.storage
    .from('project-documents')
    .upload(path, await file.arrayBuffer(), { upsert: false, contentType: MODEL_CONTENT_TYPES[format] })
  if (storageError) throw new Error(`Storage upload failed: ${storageError.message}`)

  const { data, error } = await supabase.rpc('action_set_vessel_model', {
    p_project_id: projectId,
    p_path: path,
    p_name: file.name,
    p_format: format,
    p_bytes: file.size,
  })
  return (unwrap(data, error, 'Set vessel model') as unknown as { vessel: Vessel }).vessel
}

/** Saves how the file sits on the model frame, or (null) removes the file and goes back to the drawn hull. */
export async function setVesselModelTransform(
  projectId: string,
  transform: { scale: number; rx: number; ry: number; rz: number; x: number; y: number; z: number } | null,
): Promise<Vessel> {
  const { data, error } = await supabase.rpc('action_set_vessel_model', {
    p_project_id: projectId,
    p_transform: (transform ?? undefined) as unknown as Json,
    p_clear: transform === null,
  })
  return (unwrap(data, error, 'Set vessel model') as unknown as { vessel: Vessel }).vessel
}

/** The file's bytes, read through Storage's member-only policy. */
export async function downloadVesselModel(path: string): Promise<ArrayBuffer> {
  const { data, error } = await supabase.storage.from('project-documents').download(path)
  if (error || !data) throw new Error(`Could not load the 3D model: ${error?.message ?? 'no data'}`)
  return data.arrayBuffer()
}

export async function connectParts(
  projectId: string,
  fromId: string,
  toId: string,
  kind: string,
  label?: string | null,
): Promise<PartConnection> {
  const { data, error } = await supabase.rpc('action_connect_parts', {
    p_from_part_id: fromId,
    p_to_part_id: toId,
    p_kind: kind,
    p_label: label ?? undefined,
    p_project_id: projectId,
  })
  return (unwrap(data, error, 'Connect parts') as unknown as { connection: PartConnection }).connection
}

export async function disconnectParts(projectId: string, connectionId: string, reason?: string | null): Promise<void> {
  const { error } = await supabase.rpc('action_disconnect_parts', {
    p_connection_id: connectionId,
    p_reason: reason ?? undefined,
    p_project_id: projectId,
  })
  if (error) throw new Error(error.message)
}

export async function fetchWorkPackage(id: string): Promise<WorkPackage> {
  const { data, error } = await supabase
    .from('work_packages')
    .select('*')
    .eq('id', id)
    .single()
  if (error) throw error
  return data
}

export async function fetchInspections(projectId: string): Promise<InspectionEvent[]> {
  const { data, error } = await supabase
    .from('inspection_events')
    .select('*')
    .eq('project_id', projectId)
    .order('scheduled_date')
  if (error) throw error
  return data ?? []
}

export async function fetchDefects(projectId: string): Promise<DefectRecord[]> {
  const { data, error } = await supabase
    .from('defect_records')
    .select('*')
    .eq('project_id', projectId)
    .order('discovered_date', { ascending: false })
  if (error) throw error
  return data ?? []
}

export async function fetchDefect(id: string): Promise<DefectRecord> {
  const { data, error } = await supabase
    .from('defect_records')
    .select('*')
    .eq('id', id)
    .single()
  if (error) throw error
  return data
}

export async function fetchChangeOrders(projectId: string): Promise<ChangeOrder[]> {
  const { data, error } = await supabase
    .from('change_orders')
    .select('*')
    .eq('project_id', projectId)
    .order('raised_date', { ascending: false })
  if (error) throw error
  return data ?? []
}

export async function fetchChangeOrder(id: string): Promise<ChangeOrder> {
  const { data, error } = await supabase
    .from('change_orders')
    .select('*')
    .eq('id', id)
    .single()
  if (error) throw error
  return data
}

export async function fetchApprovals(projectId: string): Promise<OwnerApproval[]> {
  const { data, error } = await supabase
    .from('owner_approvals')
    .select('*')
    .eq('project_id', projectId)
    .order('requested_date', { ascending: false })
  if (error) throw error
  return data ?? []
}

export async function fetchDocuments(projectId: string): Promise<Document[]> {
  const { data, error } = await supabase
    .from('documents')
    .select('*')
    .eq('project_id', projectId)
    .order('uploaded_date', { ascending: false })
  if (error) throw error
  return data ?? []
}

/**
 * The whole team, including people who were invited and never turned up, and
 * people who have left.
 *
 * Leavers are deliberately returned rather than filtered out here: their rows
 * are what keep an author on everything they wrote, and hiding them from the
 * team page would make the record look like they were never there.
 */
export async function fetchTeam(projectId: string): Promise<ProjectMember[]> {
  const { data, error } = await supabase
    .from('project_members')
    .select('*')
    .eq('project_id', projectId)
    .order('status')
    .order('name')
  if (error) throw error
  return data ?? []
}

export async function fetchEvents(projectId: string): Promise<WorldModelEvent[]> {
  const { data, error } = await supabase
    .from('world_model_events')
    .select('*')
    .eq('project_id', projectId)
    .order('triggered_at', { ascending: false })
    .limit(20)
  if (error) throw error
  return data ?? []
}

export async function fetchInspection(id: string): Promise<InspectionEvent> {
  const { data, error } = await supabase
    .from('inspection_events')
    .select('*')
    .eq('id', id)
    .single()
  if (error) throw error
  return data
}

// ─── Actions ──────────────────────────────────────────────────────────────────
//
// Every mutation goes through a SECURITY DEFINER Postgres function. The client
// holds no INSERT/UPDATE/DELETE grant on any table, so these are not merely the
// preferred write path — they are the only one.
//
// What that buys, versus the previous approach of orchestrating writes from the
// browser: each Action is one transaction (no half-applied cascades), the actor
// is stamped from the verified JWT rather than supplied by the caller, and the
// world_model_events entry is written alongside the mutation rather than as a
// separate call the client could skip.

/** Surfaces the Postgres exception message rather than a generic RPC failure. */
function unwrap<T>(data: T | null, error: { message: string } | null, action: string): T {
  if (error) throw new Error(error.message || `${action} failed`)
  if (data === null) throw new Error(`${action} returned no data`)
  return data
}

export interface DefectInput {
  title: string
  description: string
  location_on_vessel: string
  severity: DefectRecord['severity']
  root_cause: DefectRecord['root_cause']
  disposition: DefectRecord['disposition']
  is_class_defect: boolean
  class_item_ref: string | null
  cost_impact: number | null
  schedule_impact_days: number | null
  work_package_id: string | null
  inspection_event_id: string | null
}

export interface CascadeResult {
  defect: DefectRecord
  changeOrder: ChangeOrder | null
  approval: OwnerApproval | null
}

/**
 * Raises an NCR. HIGH/CRITICAL severity with a cost impact automatically raises
 * the Change Order and Owner Approval it implies — server-side, in one
 * transaction, so the chain can never be left half-built.
 */
export async function raiseDefect(
  projectId: string,
  input: DefectInput & {
    /** The device's id for this write: a resend returns the first NCR (migration 056). */
    clientId?: string
    /** The device's date when it was found; the server's date when omitted. */
    discovered_date?: string | null
  },
): Promise<CascadeResult> {
  const { data, error } = await supabase.rpc('action_raise_defect', {
    p_project_id: projectId,
    p_title: input.title,
    p_description: input.description,
    p_location_on_vessel: input.location_on_vessel,
    p_severity: input.severity,
    p_root_cause: input.root_cause,
    p_disposition: input.disposition,
    p_is_class_defect: input.is_class_defect,
    p_class_item_ref: input.class_item_ref,
    p_cost_impact: input.cost_impact,
    p_schedule_impact_days: input.schedule_impact_days,
    p_work_package_id: input.work_package_id,
    p_inspection_event_id: input.inspection_event_id,
    p_client_id: input.clientId ?? null,
    p_discovered_date: input.discovered_date ?? null,
  })
  const result = unwrap(data, error, 'Raise defect') as {
    defect: DefectRecord
    change_order: ChangeOrder | null
    approval: OwnerApproval | null
  }
  return {
    defect: result.defect,
    changeOrder: result.change_order,
    approval: result.approval,
  }
}

/**
 * Moves an NCR through its lifecycle.
 *
 * `notes` is not optional in practice: the Action refuses CLOSED and DISPUTED
 * without one, because those are the two transitions that end an argument, and
 * the reason is the only part of them worth keeping. It is written to the
 * object's event and posted to its thread, so the agent reads it back with the
 * rest of the record rather than reporting a closure with no explanation.
 */
export async function updateDefectStatus(
  id: string,
  status: DefectRecord['status'],
  closedDate?: string | null,
  notes?: string | null,
  /** The device's id for this write: a resend changes nothing twice (migration 056). */
  clientId?: string | null,
): Promise<DefectRecord> {
  const { data, error } = await supabase.rpc('action_update_defect_status', {
    p_defect_id: id,
    p_status: status,
    p_closed_date: closedDate ?? null,
    p_notes: notes?.trim() || null,
    p_client_id: clientId ?? null,
  })
  return unwrap(data, error, 'Update defect status') as DefectRecord
}

// ─── NCR photos (migration 057) ──────────────────────────────────────────────

export interface DefectPhoto {
  id: string
  project_id: string
  defect_id: string
  storage_path: string
  caption: string | null
  taken_at: string | null
  mime_type: string | null
  file_size: number | null
  added_by_name: string | null
  created_at: string
  removed_at: string | null
}

/** A photo with a short-lived link to show it (the bucket is private). */
export interface DefectPhotoWithUrl extends DefectPhoto {
  url: string | null
}

/** What a photo write holds; its file travels separately (the outbox's blob store). */
export interface DefectPhotoPayload {
  /** The NCR, when it is on the server. */
  defectId: string | null
  /** Or the client id of an NCR raised on this device and not yet sent. */
  defectClientId: string | null
  storagePath: string
  mimeType: string
  caption: string | null
  takenAt: string | null
  clientId: string
}

const PHOTO_URL_TTL_SECONDS = 60 * 60

/** The NCR's photos, newest first, each with a link valid for an hour. */
export async function fetchDefectPhotos(defectId: string): Promise<DefectPhotoWithUrl[]> {
  const { data, error } = await supabase
    .from('defect_photos')
    .select('*')
    .eq('defect_id', defectId)
    .is('removed_at', null)
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  const photos = (data ?? []) as DefectPhoto[]
  if (photos.length === 0) return []
  const { data: signed } = await supabase.storage
    .from('project-documents')
    .createSignedUrls(photos.map((p) => p.storage_path), PHOTO_URL_TTL_SECONDS)
  const byPath = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]))
  return photos.map((p) => ({ ...p, url: byPath.get(p.storage_path) ?? null }))
}

/**
 * Uploads a photo and records it on the NCR. Safe to call again with the
 * same payload: a file already uploaded is not uploaded twice (the bucket
 * refuses the same path), and the Action returns its first answer for the
 * same client id.
 */
export async function attachDefectPhoto(payload: DefectPhotoPayload, file: Blob): Promise<DefectPhoto> {
  const { error: uploadError } = await supabase.storage
    .from('project-documents')
    .upload(payload.storagePath, file, { upsert: false, contentType: payload.mimeType })
  // "Already exists": an earlier send uploaded it and lost the answer.
  if (uploadError && !/already exists|duplicate|409/i.test(uploadError.message)) {
    throw new Error(uploadError.message)
  }
  const { data, error } = await supabase.rpc('action_attach_defect_photo', {
    p_storage_path: payload.storagePath,
    p_defect_id: payload.defectId,
    p_defect_client_id: payload.defectClientId,
    p_caption: payload.caption,
    p_taken_at: payload.takenAt,
    p_client_id: payload.clientId,
  })
  return (unwrap(data, error, 'Add photo') as { photo: DefectPhoto }).photo
}

/** Takes a photo off its NCR, with the reason; the file and record are kept. */
export async function removeDefectPhoto(photoId: string, reason: string): Promise<DefectPhoto> {
  const { data, error } = await supabase.rpc('action_remove_defect_photo', {
    p_photo_id: photoId,
    p_reason: reason,
  })
  return (unwrap(data, error, 'Remove photo') as { photo: DefectPhoto }).photo
}

export interface DefectAmendment {
  reason: string
  cost_impact?: number | null
  schedule_impact_days?: number | null
  root_cause?: DefectRecord['root_cause'] | null
  description?: string | null
}

/**
 * Corrects what an NCR actually cost or actually took, once that is known.
 *
 * The figures on a freshly raised NCR are a guess made in the first five
 * minutes. Without this there was no way to replace them — a job estimated at
 * €30 and a day stayed €30 and a day even after it turned out to be a €50
 * switch over three. The old values are kept in the event's `before_state` and
 * the reason is required, so this corrects the record without erasing what was
 * first believed. Allowed on closed NCRs: closing ends the status, not the
 * record.
 */
export async function amendDefectImpact(
  id: string,
  patch: DefectAmendment,
): Promise<DefectRecord> {
  const { data, error } = await supabase.rpc('action_amend_defect_impact', {
    p_defect_id: id,
    p_reason: patch.reason,
    p_cost_impact: patch.cost_impact ?? null,
    p_schedule_impact_days: patch.schedule_impact_days ?? null,
    p_root_cause: patch.root_cause ?? null,
    p_description: patch.description?.trim() || null,
  })
  const result = unwrap(data, error, 'Correct NCR impact') as { defect: DefectRecord }
  return result.defect
}

export async function recordInspectionResult(
  id: string,
  result: InspectionEvent['result'],
  notes: string | null,
  actualDate: string | null,
  /** The device's id for this write: a resend records nothing twice (migration 056). */
  clientId?: string | null,
): Promise<InspectionEvent> {
  const { data, error } = await supabase.rpc('action_record_inspection_result', {
    p_inspection_id: id,
    p_result: result,
    p_notes: notes,
    p_actual_date: actualDate,
    p_client_id: clientId ?? null,
  })
  return unwrap(data, error, 'Record inspection result') as InspectionEvent
}

/** Approving or rejecting also propagates the decision to the linked Change Order. */
export async function decideApproval(
  id: string,
  decision: 'APPROVED' | 'REJECTED',
  notes: string | null,
): Promise<{ approval: OwnerApproval; changeOrder: ChangeOrder | null }> {
  const { data, error } = await supabase.rpc('action_decide_approval', {
    p_approval_id: id,
    p_decision: decision,
    p_notes: notes,
  })
  const result = unwrap(data, error, 'Decide approval') as {
    approval: OwnerApproval
    change_order: ChangeOrder | null
  }
  return { approval: result.approval, changeOrder: result.change_order }
}

/** The next phase is derived server-side, so it can't be driven off stale client state. */
export async function advanceProjectPhase(projectId: string): Promise<Project> {
  const { data, error } = await supabase.rpc('action_advance_project_phase', {
    p_project_id: projectId,
  })
  return unwrap(data, error, 'Advance phase') as Project
}

export interface VesselInput {
  name?: string | null
  vesselType?: string | null
  yearBuilt?: number | null
  buildYard?: string | null
  loa?: number | null
  beam?: number | null
  draft?: number | null
  grossTonnage?: number | null
  hullId?: string | null
  flagState?: string | null
  classSociety?: Vessel['class_society']
  classNumber?: string | null
}

/**
 * Creates the project's vessel the first time, updates it after that.
 *
 * Blank fields are sent as null, and the Action treats null as "leave it as
 * it is" — so clearing an input in the form never wipes a recorded value.
 */
export async function setProjectVessel(projectId: string, input: VesselInput): Promise<Vessel> {
  const { data, error } = await supabase.rpc('action_set_project_vessel', {
    p_project_id: projectId,
    p_name: input.name ?? undefined,
    p_vessel_type: input.vesselType ?? undefined,
    p_year_built: input.yearBuilt ?? undefined,
    p_build_yard: input.buildYard ?? undefined,
    p_loa: input.loa ?? undefined,
    p_beam: input.beam ?? undefined,
    p_draft: input.draft ?? undefined,
    p_gross_tonnage: input.grossTonnage ?? undefined,
    p_hull_id: input.hullId ?? undefined,
    p_flag_state: input.flagState ?? undefined,
    p_class_society: input.classSociety ?? undefined,
    p_class_number: input.classNumber ?? undefined,
  })
  const result = unwrap(data, error, 'Set vessel details') as unknown as { vessel: Vessel }
  return result.vessel
}

/**
 * Uploads the file to Storage (which enforces its own RLS), then registers the
 * resulting Document through an Action so it lands in the event log.
 */
export async function uploadDocument(
  projectId: string,
  file: File,
  meta: {
    title: string
    docType: Document['doc_type']
    linkedObjectType: Document['linked_object_type']
    linkedObjectId: string | null
    isClassDocument: boolean
  },
): Promise<Document> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const path = `${projectId}/${meta.linkedObjectType ?? 'general'}/${Date.now()}_${safeName}`

  const { error: storageError } = await supabase.storage
    .from('project-documents')
    .upload(path, file, { upsert: false })
  if (storageError) throw new Error(`Storage upload failed: ${storageError.message}`)

  // Store the path, not a signed URL (migration 048). A signed URL is a bearer
  // link that skips the member-only Storage policy; documentUrl() signs a
  // short-lived one each time the file is opened instead.
  const { data, error } = await supabase.rpc('action_register_document', {
    p_project_id: projectId,
    p_title: meta.title,
    p_doc_type: meta.docType,
    p_storage_path: path,
    p_file_size: file.size,
    p_mime_type: file.type,
    p_linked_object_type: meta.linkedObjectType,
    p_linked_object_id: meta.linkedObjectId,
    p_is_class_document: meta.isClassDocument,
  })
  if (error) {
    // The file is uploaded but not registered: remove it so it is not orphaned.
    await supabase.storage.from('project-documents').remove([path]).catch(() => undefined)
  }
  return unwrap(data, error, 'Register document') as Document
}

/**
 * A new revision of an existing document (migration 050): the file goes to
 * Storage like any upload, then the Action files it as Rev.N+1 and marks the
 * old row SUPERSEDED. The agent then lists what the old revision touched.
 */
export async function uploadDocumentRevision(
  doc: Pick<Document, 'id' | 'project_id' | 'linked_object_type'>,
  file: File,
  note: string | null,
): Promise<Document> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const path = `${doc.project_id}/${doc.linked_object_type ?? 'general'}/${Date.now()}_${safeName}`
  const { error: storageError } = await supabase.storage
    .from('project-documents')
    .upload(path, file, { upsert: false })
  if (storageError) throw new Error(`Storage upload failed: ${storageError.message}`)

  const { data, error } = await supabase.rpc('action_register_document_revision', {
    p_document_id: doc.id,
    p_storage_path: path,
    p_file_size: file.size,
    p_mime_type: file.type,
    p_note: note ?? undefined,
  })
  if (error) {
    // Uploaded but not filed: remove it so it is not orphaned.
    await supabase.storage.from('project-documents').remove([path]).catch(() => undefined)
  }
  const result = unwrap(data, error, 'Register revision') as unknown as { document: Document }
  return result.document
}

/** How long an opened document link stays valid. */
const DOCUMENT_URL_TTL_SECONDS = 10 * 60

/** A document as far as opening it is concerned. */
export type OpenableDocument = { storage_path?: string | null; file_url?: string | null }

/** True if the document has something to open: an uploaded file or an external link. */
export function hasDocumentFile(doc: OpenableDocument | null | undefined): boolean {
  return !!(doc?.storage_path || doc?.file_url)
}

/**
 * A URL to open the document now. Uploaded files are signed on demand for ten
 * minutes, so Storage's member-only policy is checked every time; external
 * links are returned as they are. Throws if the caller may not read the file.
 */
export async function documentUrl(doc: OpenableDocument): Promise<string> {
  if (doc.storage_path) {
    const { data, error } = await supabase.storage
      .from('project-documents')
      .createSignedUrl(doc.storage_path, DOCUMENT_URL_TTL_SECONDS)
    if (error || !data?.signedUrl) throw new Error(`Could not open the file: ${error?.message ?? 'no link returned'}`)
    return data.signedUrl
  }
  if (doc.file_url) return doc.file_url
  throw new Error('This document has no file')
}

// ─── Planning the work ────────────────────────────────────────────────────────
//
// Added in migration 011. Before it, the write path could only record what went
// wrong — the job list itself could be seeded but never grown, which made this a
// defect tracker attached to a fixed scope rather than a model of the project.

export interface WorkPackageInput {
  title: string
  discipline: Discipline
  description: string | null
  planned_hours: number | null
  planned_cost: number | null
  trade_contractor: string | null
  planned_start: string | null
  planned_end: string | null
  is_class_item: boolean
  class_item_ref: string | null
}

/** Adds scope. The WP number is assigned server-side from the discipline. */
export async function createWorkPackage(
  projectId: string,
  input: WorkPackageInput,
): Promise<WorkPackage> {
  const { data, error } = await supabase.rpc('action_create_work_package', {
    p_project_id: projectId,
    p_title: input.title,
    p_discipline: input.discipline,
    p_description: input.description,
    p_planned_hours: input.planned_hours,
    p_planned_cost: input.planned_cost,
    p_trade_contractor: input.trade_contractor,
    p_planned_start: input.planned_start,
    p_planned_end: input.planned_end,
    p_is_class_item: input.is_class_item,
    p_class_item_ref: input.class_item_ref,
  })
  const result = unwrap(data, error, 'Create work package') as { work_package: WorkPackage }
  return result.work_package
}

export interface WorkPackageUpdate {
  status?: WorkPackageStatus
  planned_hours?: number | null
  planned_cost?: number | null
  actual_hours?: number | null
  actual_cost?: number | null
  trade_contractor?: string | null
  planned_start?: string | null
  planned_end?: string | null
  actual_start?: string | null
  actual_end?: string | null
}

/**
 * Progresses a work package. Omitted fields are left as they are — this cannot
 * clear a value, only overwrite one.
 *
 * Moving to COMPLETE is refused while open NCRs are linked to the package. That
 * rejection comes from the database, and its message names them.
 */
export async function updateWorkPackage(
  id: string,
  patch: WorkPackageUpdate,
): Promise<WorkPackage> {
  const { data, error } = await supabase.rpc('action_update_work_package', {
    p_work_package_id: id,
    p_status: patch.status ?? null,
    p_planned_hours: patch.planned_hours ?? null,
    p_planned_cost: patch.planned_cost ?? null,
    p_actual_hours: patch.actual_hours ?? null,
    p_actual_cost: patch.actual_cost ?? null,
    p_trade_contractor: patch.trade_contractor ?? null,
    p_planned_start: patch.planned_start ?? null,
    p_planned_end: patch.planned_end ?? null,
    p_actual_start: patch.actual_start ?? null,
    p_actual_end: patch.actual_end ?? null,
  })
  const result = unwrap(data, error, 'Update work package') as { work_package: WorkPackage }
  return result.work_package
}

export interface InspectionInput {
  title: string
  inspector_role: InspectionEvent['inspector_role']
  work_package_id: string | null
  inspector_name: string | null
  scheduled_date: string | null
  is_class_inspection: boolean
  class_item_ref: string | null
}

/** Books an attendance. Result stays PENDING until recordInspectionResult. */
export async function scheduleInspection(
  projectId: string,
  input: InspectionInput,
): Promise<InspectionEvent> {
  const { data, error } = await supabase.rpc('action_schedule_inspection', {
    p_project_id: projectId,
    p_title: input.title,
    p_inspector_role: input.inspector_role,
    p_work_package_id: input.work_package_id,
    p_inspector_name: input.inspector_name,
    p_scheduled_date: input.scheduled_date,
    p_is_class_inspection: input.is_class_inspection,
    p_class_item_ref: input.class_item_ref,
  })
  const result = unwrap(data, error, 'Schedule inspection') as { inspection: InspectionEvent }
  return result.inspection
}

/** Attaches an open NCR to a work package, or detaches it when given null. */
export async function linkDefectToWorkPackage(
  defectId: string,
  workPackageId: string | null,
): Promise<{ defect: DefectRecord; workPackage: WorkPackage | null }> {
  const { data, error } = await supabase.rpc('action_link_defect_to_work_package', {
    p_defect_id: defectId,
    p_work_package_id: workPackageId,
  })
  const result = unwrap(data, error, 'Attach NCR') as {
    defect: DefectRecord
    work_package: WorkPackage | null
  }
  return { defect: result.defect, workPackage: result.work_package }
}

/**
 * The full recorded history of one object, oldest first.
 *
 * `fetchEvents` returns the project's last 20 events for the dashboard; this is
 * scoped to a single object and unbounded, because an object's page should show
 * everything that ever happened to it. Nothing in this system is overwritten
 * silently — every Action writes an event in the same transaction as its
 * mutation, so this is the whole story, not a summary of it.
 */
export async function fetchObjectEvents(
  objectType: WorldModelEvent['object_type'],
  objectId: string,
): Promise<WorldModelEvent[]> {
  const { data, error } = await supabase
    .from('world_model_events')
    .select('*')
    .eq('object_type', objectType)
    .eq('object_id', objectId)
    .order('triggered_at', { ascending: true })
  if (error) throw error
  return data ?? []
}

// ─── Who the caller is, and what they may do ─────────────────────────────────
//
// Role used to be chosen at sign-in and kept in localStorage, which made it a
// display preference rather than a permission — editable from the browser
// console, and read by nothing server-side. It is now resolved from
// project_members by the verified JWT email (migration 012).

export interface ProjectInput {
  name: string
  projectType: Project['project_type']
  yardName: string | null
  yardLocation: string | null
  plannedStart: string | null
  plannedDelivery: string | null
  budgetLocked: number | null
  classSociety: string | null
}

/**
 * Starts a project. The creator is enrolled as its owner's representative in
 * the same transaction — without a membership row the read policies would hide
 * the project from the person who just made it.
 */
export async function createProject(input: ProjectInput): Promise<Project> {
  const { data, error } = await supabase.rpc('action_create_project', {
    p_name: input.name,
    p_project_type: input.projectType,
    p_yard_name: input.yardName,
    p_yard_location: input.yardLocation,
    p_planned_start: input.plannedStart,
    p_planned_delivery: input.plannedDelivery,
    p_budget_locked: input.budgetLocked ?? 0,
    p_class_society: input.classSociety,
  })
  const result = unwrap(data, error, 'Create project') as { project: Project }
  return result.project
}

export interface ActionPermission {
  action_key: string
  role: UserRole
}

/** The caller's project role, or null when their email is not a member. */
export async function fetchMyRole(projectId: string): Promise<UserRole | null> {
  const { data, error } = await supabase.rpc('current_actor_role', {
    p_project_id: projectId,
  })
  if (error) throw error
  return (data as UserRole | null) ?? null
}

/**
 * The whole matrix, which is public-readable and small.
 *
 * Fetched once and evaluated client-side so the UI can hide what the user
 * cannot do. This is courtesy, not security — every Action re-checks, and a
 * client that skips the check is refused by Postgres.
 */
export async function fetchActionPermissions(): Promise<ActionPermission[]> {
  const { data, error } = await supabase.from('action_permissions').select('*')
  if (error) throw error
  return (data ?? []) as ActionPermission[]
}

// ─── Messages ─────────────────────────────────────────────────────────────────
//
// Communication is part of the world model rather than beside it: a message
// hangs off the object it is about, using the same polymorphic link documents
// use. That is what makes it answerable later — "what did the yard say about
// the chiller" works because the conversation is attached to the chiller's work
// package, not sitting in a room called #general.

/** The project-wide channel: messages attached to no particular object. */
export async function fetchProjectMessages(projectId: string): Promise<Message[]> {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('project_id', projectId)
    .is('linked_object_type', null)
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []) as Message[]
}

/** The thread on one object. */
export async function fetchObjectMessages(
  objectType: ObjectType,
  objectId: string,
): Promise<Message[]> {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('linked_object_type', objectType)
    .eq('linked_object_id', objectId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []) as Message[]
}

/** Everything logged as work outside the agreed scope, newest first. */
export async function fetchUnplannedWork(projectId: string): Promise<Message[]> {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('project_id', projectId)
    .eq('kind', 'UNPLANNED_WORK')
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as Message[]
}

export interface MessageInput {
  body: string
  kind?: MessageKind
  linkedObjectType?: ObjectType | null
  linkedObjectId?: string | null
  source?: MessageSource
  meetingRef?: string | null
  /** `project_members.id` of everyone named. Each one becomes an action item. */
  mentions?: string[]
}

export interface PostedMessage {
  message: Message
  actionItems: ActionItem[]
}

export async function postMessage(
  projectId: string,
  input: MessageInput,
): Promise<PostedMessage> {
  const { data, error } = await supabase.rpc('action_post_message', {
    p_project_id: projectId,
    p_body: input.body,
    p_kind: input.kind ?? 'NOTE',
    p_linked_object_type: input.linkedObjectType ?? null,
    p_linked_object_id: input.linkedObjectId ?? null,
    p_source: input.source ?? 'APP',
    p_meeting_ref: input.meetingRef ?? null,
    p_mentions: input.mentions?.length ? input.mentions : null,
  })
  const result = unwrap(data, error, 'Post message') as {
    message: Message
    action_items: ActionItem[] | null
  }
  return { message: result.message, actionItems: result.action_items ?? [] }
}


// ─── Action items ─────────────────────────────────────────────────────────────
//
// The job list nobody fills in.
//
// Every other to-do system starts with a form: who, what, when. This one starts
// with a sentence someone was going to say anyway — "the varnishers need lunch
// on the 5th, one vegetarian, @Elena" — and the row is what the sentence
// already contained. The assignee is who was named, the body is what was said,
// the due date is the work package's own planned start, and the context is the
// object the thread was hanging off. There is nothing left to type.
//
// It is not a notification either. It stays OPEN until the person named answers
// in their own words, and the answer is posted back into the thread the request
// came from, so the asker sees it where they asked.

/** Everything owed by the signed-in person on this project. */
export async function fetchMyActionItems(
  projectId: string,
  email: string,
): Promise<ActionItem[]> {
  const { data, error } = await supabase
    .from('action_items')
    .select('*')
    .eq('project_id', projectId)
    .ilike('assignee_email', email)
    .order('due_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true })
  if (error) throw error
  return data ?? []
}

/** Everything owed by anyone on this project — the rep's view of who owes what. */
export async function fetchProjectActionItems(projectId: string): Promise<ActionItem[]> {
  const { data, error } = await supabase
    .from('action_items')
    .select('*')
    .eq('project_id', projectId)
    .order('due_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true })
  if (error) throw error
  return data ?? []
}

/** The items raised on one object, shown beside its conversation. */
export async function fetchObjectActionItems(
  objectType: ObjectType,
  objectId: string,
): Promise<ActionItem[]> {
  const { data, error } = await supabase
    .from('action_items')
    .select('*')
    .eq('linked_object_type', objectType)
    .eq('linked_object_id', objectId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return data ?? []
}

/**
 * Answer something you were asked.
 *
 * The response is required by the database, not just by this form. An item
 * nobody replied to stays open, which is the difference between being told and
 * having agreed.
 */
export async function acknowledgeItem(
  projectId: string,
  itemId: string,
  response: string,
): Promise<ActionItem> {
  const { data, error } = await supabase.rpc('action_acknowledge_item', {
    p_project_id: projectId,
    p_item_id: itemId,
    p_response: response,
  })
  return (unwrap(data, error, 'Acknowledge') as { item: ActionItem }).item
}

/** Say no, and why. The reason is required and lands in the thread. */
export async function declineItem(
  projectId: string,
  itemId: string,
  reason: string,
): Promise<ActionItem> {
  const { data, error } = await supabase.rpc('action_decline_item', {
    p_project_id: projectId,
    p_item_id: itemId,
    p_reason: reason,
  })
  return (unwrap(data, error, 'Decline') as { item: ActionItem }).item
}

export async function completeItem(
  projectId: string,
  itemId: string,
  note?: string | null,
): Promise<ActionItem> {
  const { data, error } = await supabase.rpc('action_complete_item', {
    p_project_id: projectId,
    p_item_id: itemId,
    p_note: note?.trim() || null,
  })
  return (unwrap(data, error, 'Complete') as { item: ActionItem }).item
}


// ─── The team ─────────────────────────────────────────────────────────────────
//
// Until migration 017 there was no way to add anyone to a project: the only
// Action that wrote to project_members was action_create_project, and it only
// enrolled the creator. Every project made through the app was a room of one,
// which put the roles, the permissions and the conversation out of reach.

export interface InviteInput {
  email: string
  role: UserRole
  name?: string | null
  company?: string | null
}

/**
 * Adds someone by email. They appear on the team immediately as INVITED.
 *
 * No account is created and no mail is sent from here — membership is keyed on
 * the address, so the moment that person signs in with a magic link they are
 * in. Recording the invitation before they arrive is the point: the gap between
 * `invited_at` and `first_seen_at` is what lets you say "I sent you the link a
 * week ago and you have not opened it."
 */
export async function inviteMember(
  projectId: string,
  input: InviteInput,
): Promise<ProjectMember> {
  const { data, error } = await supabase.rpc('action_invite_member', {
    p_project_id: projectId,
    p_email: input.email.trim(),
    p_role: input.role,
    p_name: input.name?.trim() || null,
    p_company: input.company?.trim() || null,
  })
  const result = unwrap(data, error, 'Invite') as { member: ProjectMember }
  return result.member
}

export async function changeMemberRole(
  projectId: string,
  memberId: string,
  role: UserRole,
  reason?: string | null,
): Promise<ProjectMember> {
  const { data, error } = await supabase.rpc('action_change_member_role', {
    p_project_id: projectId,
    p_member_id: memberId,
    p_role: role,
    p_reason: reason?.trim() || null,
  })
  const result = unwrap(data, error, 'Change role') as { member: ProjectMember }
  return result.member
}

/** Ends access. The row is kept as LEFT so their past work keeps its author. */
export async function removeMember(
  projectId: string,
  memberId: string,
  reason: string,
): Promise<ProjectMember> {
  const { data, error } = await supabase.rpc('action_remove_member', {
    p_project_id: projectId,
    p_member_id: memberId,
    p_reason: reason,
  })
  const result = unwrap(data, error, 'Remove from project') as { member: ProjectMember }
  return result.member
}

/**
 * Heartbeat: "I am looking at this project."
 *
 * Stamps `first_seen_at` once — which is what turns an invitation into an
 * arrival — and refreshes `last_seen_at`. The Action throttles itself to one
 * write per 30 seconds and records an event only on the first visit, so a
 * heartbeat never buries the history it exists to preserve.
 *
 * This is how "here now" is derived, rather than a websocket presence channel:
 * it is protected by the same row-level security as everything else, it
 * survives a reload, and it leaves a durable last-seen trace. What it cannot do
 * is tell you someone closed their laptop three seconds ago, which is not a
 * question this product needs answered.
 */
export async function recordProjectAccess(projectId: string): Promise<void> {
  const { error } = await supabase.rpc('action_record_project_access', {
    p_project_id: projectId,
  })
  // A failure here must never block the page: it is telemetry, not the point.
  if (error) console.warn('Could not record project access:', error.message)
}

// ─── Vocabulary ───────────────────────────────────────────────────────────────
//
// Which words a project type may use. Every enum in this system was named by
// someone looking at a boat; a building does not haul out, and a ketch has no
// visura catastale. The enums are now the union of every vertical and this
// table decides what each project type is actually offered — so adding a
// vertical is rows in the registry rather than a schema change.

export type VocabularyKind = 'PHASE' | 'DISCIPLINE' | 'DOC_TYPE' | 'ROOT_CAUSE'

export interface VocabularyEntry {
  kind: VocabularyKind
  value: string
  /** Null means every project type — the shared spine. */
  applies_to: Project['project_type'] | null
  display_order: number
}

export async function fetchVocabulary(): Promise<VocabularyEntry[]> {
  const { data, error } = await supabase
    .from('ontology_vocabulary')
    .select('kind, value, applies_to, display_order')
    .order('display_order')
  if (error) throw error
  return (data ?? []) as VocabularyEntry[]
}

// ─── The operations logbook (migration 032) ──────────────────────────────────
//
// Each boat's logbook is its own OPERATIONS project, so every read is scoped
// to that project like everything else, and a person on two boats reads two
// separate logbooks. Writes go through Actions that log every change; entries
// are struck out with a reason, never edited.

/** Opens a boat's logbook from a project with a vessel, or for a new boat by name. */
export async function openLogbook(input: { fromProjectId?: string; vesselName?: string }): Promise<Project> {
  const { data, error } = await supabase.rpc('action_open_logbook', {
    p_from_project_id: input.fromProjectId ?? undefined,
    p_vessel_name: input.vesselName ?? undefined,
  })
  return (unwrap(data, error, 'Open logbook') as unknown as { project: Project }).project
}

/** Opens a building's record in use (migration 044): its maintenance, parts and money between renovations. */
export async function openInUse(input: { fromProjectId?: string; buildingName?: string }): Promise<Project> {
  const { data, error } = await supabase.rpc('action_open_in_use', {
    p_from_project_id: input.fromProjectId ?? undefined,
    p_building_name: input.buildingName ?? undefined,
  })
  return (unwrap(data, error, 'Open the building in use') as unknown as { project: Project }).project
}

export async function fetchCrew(projectId: string): Promise<Crew[]> {
  const { data, error } = await supabase
    .from('crew')
    .select('*')
    .eq('project_id', projectId)
    .order('left_on', { ascending: true, nullsFirst: true })
    .order('first_name')
  if (error) throw error
  return data ?? []
}

export type LogDayWithCrew = LogDay & { log_day_crew: LogDayCrew[] }

/** Days between two dates inclusive ('YYYY-MM-DD'), with who was aboard. */
export async function fetchLogDays(projectId: string, from: string, to: string): Promise<LogDayWithCrew[]> {
  const { data, error } = await supabase
    .from('log_days')
    .select('*, log_day_crew(*)')
    .eq('project_id', projectId)
    .gte('log_date', from)
    .lte('log_date', to)
    .order('log_date')
  if (error) throw error
  return (data ?? []) as LogDayWithCrew[]
}

/** Entries whose time falls in [from, to), newest first. */
export async function fetchLogEntries(projectId: string, fromIso: string, toIso: string): Promise<LogEntry[]> {
  const { data, error } = await supabase
    .from('log_entries')
    .select('*')
    .eq('project_id', projectId)
    .gte('occurred_at', fromIso)
    .lt('occurred_at', toIso)
    .order('occurred_at', { ascending: false })
  if (error) throw error
  return data ?? []
}

export interface CrewInput {
  crewId?: string | null
  firstName?: string
  lastName?: string
  position?: string
  department?: string
  email?: string
  phone?: string
  joinedOn?: string | null
  leftOn?: string | null
  emergencyContactName?: string
  emergencyContactPhone?: string
  holidaysAllocated?: number | null
  flightsAllocated?: number | null
  notes?: string
  invite?: boolean
  memberRole?: 'CREW' | 'CAPTAIN'
}

/** Adds or updates a crew member; omitted fields keep, empty strings clear. */
export async function setCrew(projectId: string, input: CrewInput): Promise<Crew> {
  const { data, error } = await supabase.rpc('action_set_crew', {
    p_project_id: projectId,
    p_crew_id: input.crewId ?? undefined,
    p_first_name: input.firstName,
    p_last_name: input.lastName,
    p_position: input.position,
    p_department: input.department,
    p_email: input.email,
    p_phone: input.phone,
    p_joined_on: input.joinedOn ?? undefined,
    p_left_on: input.leftOn ?? undefined,
    p_emergency_contact_name: input.emergencyContactName,
    p_emergency_contact_phone: input.emergencyContactPhone,
    p_holidays_allocated: input.holidaysAllocated ?? undefined,
    p_flights_allocated: input.flightsAllocated ?? undefined,
    p_notes: input.notes,
    p_invite: input.invite ?? false,
    p_member_role: input.memberRole ?? 'CREW',
  })
  return (unwrap(data, error, 'Save crew member') as unknown as { crew: Crew }).crew
}

export interface LogDayInput {
  date: string
  status: LogStatus
  position: string
  portFrom: string
  portTo: string
  nauticalMiles: number
  watchkeeping: boolean
  notes: string
  attendance: Array<{ crew_id: string; attendance: AttendanceStatus }>
  /** Needed when changing a day that has already passed. */
  reason?: string
}

export async function recordLogDay(projectId: string, input: LogDayInput): Promise<LogDay> {
  const { data, error } = await supabase.rpc('action_record_log_day', {
    p_project_id: projectId,
    p_log_date: input.date,
    p_status: input.status,
    p_position: input.position,
    p_port_from: input.portFrom,
    p_port_to: input.portTo,
    p_nautical_miles: input.nauticalMiles,
    p_watchkeeping: input.watchkeeping,
    p_notes: input.notes,
    p_attendance: input.attendance as unknown as Json,
    p_reason: input.reason || undefined,
  })
  return (unwrap(data, error, 'Record log day') as unknown as { log_day: LogDay }).log_day
}

export async function addLogEntry(
  projectId: string,
  input: { body: string; kind: LogEntryKind; occurredAt?: string | null; partId?: string | null; clientId?: string },
): Promise<LogEntry> {
  const { data, error } = await supabase.rpc('action_add_log_entry', {
    p_project_id: projectId,
    p_body: input.body,
    p_kind: input.kind,
    p_occurred_at: input.occurredAt ?? undefined,
    p_part_id: input.partId ?? undefined,
    // The same id sent twice records one entry (migration 038).
    p_client_id: input.clientId ?? newClientId(),
  })
  return (unwrap(data, error, 'Write log entry') as unknown as { entry: LogEntry }).entry
}

export async function voidLogEntry(projectId: string, entryId: string, reason: string): Promise<LogEntry> {
  const { data, error } = await supabase.rpc('action_void_log_entry', {
    p_project_id: projectId,
    p_entry_id: entryId,
    p_reason: reason,
  })
  return (unwrap(data, error, 'Strike out entry') as unknown as { entry: LogEntry }).entry
}

/** A DEFECT log entry raised as an NCR on the same boat (migration 034). */
export async function raiseNcrFromEntry(
  projectId: string,
  input: { entryId: string; severity: DefectRecord['severity']; title?: string },
): Promise<DefectRecord> {
  const { data, error } = await supabase.rpc('action_raise_ncr_from_entry', {
    p_project_id: projectId,
    p_entry_id: input.entryId,
    p_severity: input.severity,
    p_title: input.title || undefined,
  })
  return (unwrap(data, error, 'Raise NCR') as unknown as { defect: DefectRecord }).defect
}

// ─── Hours of rest (migration 033) ────────────────────────────────────────────

/**
 * A month's rest records the caller may read: their own, or every crew
 * member's for the captain. RLS hides the rest, so an empty list can mean
 * "not recorded" or "not yours"; rest_summary gives everyone the counts.
 */
export async function fetchRestRecords(projectId: string, year: number, month: number): Promise<RestRecord[]> {
  const { data, error } = await supabase
    .from('rest_records')
    .select('*')
    .eq('project_id', projectId)
    .eq('year', year)
    .eq('month', month)
  if (error) throw error
  return data ?? []
}

export interface RestSummary {
  crew_aboard: number
  crew_recorded: number
  crew_with_breaches: number
}

/** Counts only, never names or hours: what the rest of the boat may know. */
export async function fetchRestSummary(projectId: string, year: number, month: number): Promise<RestSummary> {
  const { data, error } = await supabase.rpc('rest_summary', { p_project_id: projectId, p_year: year, p_month: month })
  return unwrap(data, error, 'Hours of rest summary') as unknown as RestSummary
}

/** Saves a month; the server judges it against the rules and keeps the previous version. */
export async function recordRest(
  projectId: string,
  input: { crewId: string; year: number; month: number; schedule: RestSchedule; reason?: string },
): Promise<RestRecord> {
  const { data, error } = await supabase.rpc('action_record_rest', {
    p_project_id: projectId,
    p_crew_id: input.crewId,
    p_year: input.year,
    p_month: input.month,
    p_schedule: input.schedule as unknown as Json,
    p_reason: input.reason || undefined,
  })
  return (unwrap(data, error, 'Save hours of rest') as unknown as { rest_record: RestRecord }).rest_record
}

// ─── Maintenance (migration 036) ──────────────────────────────────────────────
//
// Readings, intervals and services belong to the vessel, so they are read by
// vessel; the project only says which vessel. Every write carries a client id:
// a request repeated after a dropped connection is recorded once.

/** A fresh id for one write, so sending it twice records it once. */
export const newClientId = () => crypto.randomUUID()

export async function fetchServiceDue(projectId: string): Promise<ServiceDue[]> {
  const { data, error } = await supabase.rpc('service_due', { p_project_id: projectId })
  if (error) throw error
  return (data ?? []) as unknown as ServiceDue[]
}

export async function fetchReadings(vesselId: string): Promise<PartReading[]> {
  const { data, error } = await supabase
    .from('part_readings')
    .select('*')
    .eq('vessel_id', vesselId)
    .order('read_at', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(500)
  if (error) throw error
  return data ?? []
}

export async function fetchServiceIntervals(vesselId: string): Promise<ServiceInterval[]> {
  const { data, error } = await supabase
    .from('service_intervals')
    .select('*')
    .eq('vessel_id', vesselId)
    .order('created_at')
  if (error) throw error
  return data ?? []
}

export async function fetchServiceRecords(vesselId: string): Promise<ServiceRecord[]> {
  const { data, error } = await supabase
    .from('service_records')
    .select('*')
    .eq('vessel_id', vesselId)
    .order('done_on', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(500)
  if (error) throw error
  return data ?? []
}

export interface ReadingInput {
  partId: string
  value: number
  kind?: ReadingKind
  unit?: string
  readAt?: string | null
  note?: string
  resetReason?: string
  clientId?: string
}

export async function recordReading(projectId: string, input: ReadingInput): Promise<PartReading> {
  const { data, error } = await supabase.rpc('action_record_reading', {
    p_project_id: projectId,
    p_part_id: input.partId,
    p_value: input.value,
    p_kind: input.kind ?? 'RUNNING_HOURS',
    p_unit: input.unit || undefined,
    p_read_at: input.readAt ?? undefined,
    p_note: input.note || undefined,
    p_reset_reason: input.resetReason || undefined,
    p_client_id: input.clientId ?? newClientId(),
  })
  return (unwrap(data, error, 'Record reading') as unknown as { reading: PartReading }).reading
}

export async function voidReading(projectId: string, readingId: string, reason: string): Promise<PartReading> {
  const { data, error } = await supabase.rpc('action_void_reading', { p_project_id: projectId, p_reading_id: readingId, p_reason: reason })
  return (unwrap(data, error, 'Strike out reading') as unknown as { reading: PartReading }).reading
}

export interface ServiceIntervalInput {
  intervalId?: string | null
  partId: string
  title: string
  everyHours?: number | null
  everyDays?: number | null
  notes?: string
  lastDoneOn?: string | null
  lastDoneHours?: number | null
  reason?: string
}

export async function setServiceInterval(projectId: string, input: ServiceIntervalInput): Promise<ServiceInterval> {
  const { data, error } = await supabase.rpc('action_set_service_interval', {
    p_project_id: projectId,
    p_part_id: input.partId,
    p_title: input.title,
    p_every_hours: input.everyHours ?? undefined,
    p_every_days: input.everyDays ?? undefined,
    p_notes: input.notes || undefined,
    p_interval_id: input.intervalId ?? undefined,
    p_last_done_on: input.lastDoneOn ?? undefined,
    p_last_done_hours: input.lastDoneHours ?? undefined,
    p_reason: input.reason || undefined,
  })
  return (unwrap(data, error, 'Save service interval') as unknown as { interval: ServiceInterval }).interval
}

export async function retireServiceInterval(projectId: string, intervalId: string, reason: string): Promise<ServiceInterval> {
  const { data, error } = await supabase.rpc('action_retire_service_interval', { p_project_id: projectId, p_interval_id: intervalId, p_reason: reason })
  return (unwrap(data, error, 'Retire service interval') as unknown as { interval: ServiceInterval }).interval
}

export interface ServiceInput {
  partId: string
  intervalId?: string | null
  doneOn?: string | null
  hoursAt?: number | null
  note?: string
  workPackageId?: string | null
  clientId?: string
}

export async function recordService(projectId: string, input: ServiceInput): Promise<ServiceRecord> {
  const { data, error } = await supabase.rpc('action_record_service', {
    p_project_id: projectId,
    p_part_id: input.partId,
    p_interval_id: input.intervalId ?? undefined,
    p_done_on: input.doneOn ?? undefined,
    p_hours_at: input.hoursAt ?? undefined,
    p_note: input.note || undefined,
    p_work_package_id: input.workPackageId ?? undefined,
    p_client_id: input.clientId ?? newClientId(),
  })
  return (unwrap(data, error, 'Record maintenance') as unknown as { service: ServiceRecord }).service
}

export async function voidServiceRecord(projectId: string, recordId: string, reason: string): Promise<ServiceRecord> {
  const { data, error } = await supabase.rpc('action_void_service_record', { p_project_id: projectId, p_record_id: recordId, p_reason: reason })
  return (unwrap(data, error, 'Strike out service record') as unknown as { service: ServiceRecord }).service
}

// ─── Certificates, sea time, yard days (migration 037) ────────────────────────

export async function fetchCrewCertificates(projectId: string): Promise<CrewCertificate[]> {
  const { data, error } = await supabase
    .from('crew_certificates')
    .select('*')
    .eq('project_id', projectId)
    .order('expires_on', { ascending: true, nullsFirst: false })
  if (error) throw error
  return data ?? []
}

export interface CertificateInput {
  certificateId?: string | null
  crewId: string
  title: string
  number?: string
  issuedBy?: string
  issuedOn?: string | null
  expiresOn?: string | null
  notes?: string
  reason?: string
}

export async function setCrewCertificate(projectId: string, input: CertificateInput): Promise<CrewCertificate> {
  const { data, error } = await supabase.rpc('action_set_crew_certificate', {
    p_project_id: projectId,
    p_crew_id: input.crewId,
    p_title: input.title,
    p_number: input.number || undefined,
    p_issued_by: input.issuedBy || undefined,
    p_issued_on: input.issuedOn || undefined,
    p_expires_on: input.expiresOn || undefined,
    p_notes: input.notes || undefined,
    p_certificate_id: input.certificateId ?? undefined,
    p_reason: input.reason || undefined,
  })
  return (unwrap(data, error, 'Save certificate') as unknown as { certificate: CrewCertificate }).certificate
}

export async function retireCrewCertificate(projectId: string, certificateId: string, reason: string): Promise<CrewCertificate> {
  const { data, error } = await supabase.rpc('action_retire_crew_certificate', {
    p_project_id: projectId,
    p_certificate_id: certificateId,
    p_reason: reason,
  })
  return (unwrap(data, error, 'Retire certificate') as unknown as { certificate: CrewCertificate }).certificate
}

/** Days aboard per crew member, worked out from the log. */
export async function fetchSeaTime(projectId: string, from?: string, to?: string): Promise<SeaTime[]> {
  const { data, error } = await supabase.rpc('sea_time', { p_project_id: projectId, p_from: from, p_to: to })
  if (error) throw error
  return (data ?? []) as unknown as SeaTime[]
}

/** The days the boat's crew logged in the yard for this refit. */
export async function fetchYardDays(projectId: string): Promise<YardDay[]> {
  const { data, error } = await supabase.rpc('yard_days', { p_project_id: projectId })
  if (error) throw error
  return (data ?? []) as unknown as YardDay[]
}

// ─── Oil Record Book, Part I (migration 039) ──────────────────────────────────

/** Every entry of the boat's book, in its numbered order. */
export async function fetchOrbEntries(projectId: string): Promise<OrbEntry[]> {
  const { data, error } = await supabase
    .from('orb_entries')
    .select('*')
    .eq('project_id', projectId)
    .order('entry_no')
  if (error) throw error
  return data ?? []
}

export interface OrbInput {
  code: string
  lines: Array<{ item: string | null; text: string }>
  occurredAt?: string | null
  quantity?: number | null
  unit?: 'm3' | 't' | null
  tank?: string
  partId?: string | null
  position?: string
  correctsId?: string | null
  clientId?: string
}

/** Makes an entry signed by the caller; the server numbers it. */
export async function addOrbEntry(projectId: string, input: OrbInput): Promise<OrbEntry> {
  const { data, error } = await supabase.rpc('action_add_orb_entry', {
    p_project_id: projectId,
    p_code: input.code,
    p_lines: input.lines as unknown as Json,
    p_occurred_at: input.occurredAt ?? undefined,
    p_quantity: input.quantity ?? undefined,
    p_unit: input.unit ?? undefined,
    p_tank: input.tank || undefined,
    p_part_id: input.partId ?? undefined,
    p_position: input.position || undefined,
    p_corrects_id: input.correctsId ?? undefined,
    p_client_id: input.clientId ?? newClientId(),
  })
  return (unwrap(data, error, 'Make Oil Record Book entry') as unknown as { entry: OrbEntry }).entry
}

export async function strikeOrbEntry(projectId: string, entryId: string, reason: string): Promise<OrbEntry> {
  const { data, error } = await supabase.rpc('action_strike_orb_entry', { p_project_id: projectId, p_entry_id: entryId, p_reason: reason })
  return (unwrap(data, error, 'Strike through entry') as unknown as { entry: OrbEntry }).entry
}

/** The master countersigns every entry made so far. */
export async function masterSignOrb(projectId: string): Promise<{ signed: number; entry_nos?: number[] }> {
  const { data, error } = await supabase.rpc('action_master_sign_orb', { p_project_id: projectId })
  return unwrap(data, error, 'Countersign the Oil Record Book') as unknown as { signed: number; entry_nos?: number[] }
}

// ─── Finance (migration 040) ──────────────────────────────────────────────────
//
// Read by the owner side and the captain only (RLS: can_read_finance). The
// rows of a vessel's accounts are read by vessel, so the same ledger shows
// from the logbook and from a refit.

export interface FinanceLedger {
  accounts: FinanceAccount[]
  transactions: FinanceTransaction[]
  allocations: FinanceAllocation[]
  receipts: FinanceReceipt[]
  imports: FinanceImport[]
  connections: FinanceConnection[]
}

export async function fetchFinanceLedger(projectId: string, vesselId: string | null): Promise<FinanceLedger> {
  // Scoped by vessel when there is one, so every project of the boat sees the same ledger.
  const accountsQ = supabase.from('finance_accounts').select('*').order('created_at')
  const connectionsQ = supabase.from('finance_connections').select('*').order('created_at')
  const txQ = supabase.from('finance_transactions').select('*').order('booked_at', { ascending: false }).limit(2000)
  const [accounts, transactions, connections] = await Promise.all([
    vesselId ? accountsQ.eq('vessel_id', vesselId) : accountsQ.eq('project_id', projectId),
    vesselId ? txQ.eq('vessel_id', vesselId) : txQ.eq('project_id', projectId),
    vesselId ? connectionsQ.eq('vessel_id', vesselId) : connectionsQ.eq('project_id', projectId),
  ])
  if (accounts.error) throw accounts.error
  if (connections.error) throw connections.error
  if (transactions.error) throw transactions.error
  const ids = (accounts.data ?? []).map((a) => a.id)
  const txIds = (transactions.data ?? []).map((t) => t.id)
  // Ids go in the URL, so they are sent 150 at a time (2,000 uuids would
  // overflow the request line).
  const chunks: string[][] = []
  for (let i = 0; i < txIds.length; i += 150) chunks.push(txIds.slice(i, i + 150))
  const [allocations, receipts, imports] = await Promise.all([
    Promise.all(chunks.map((c) => supabase.from('finance_allocations').select('*').in('transaction_id', c))),
    Promise.all(chunks.map((c) => supabase.from('finance_receipts').select('*').in('transaction_id', c))),
    ids.length ? supabase.from('finance_imports').select('*').in('account_id', ids).order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
  ])
  const failed = [...allocations, ...receipts].find((r) => r.error)
  if (failed?.error) throw failed.error
  if (imports.error) throw imports.error
  return {
    accounts: accounts.data ?? [],
    transactions: transactions.data ?? [],
    allocations: allocations.flatMap((r) => r.data ?? []) as FinanceAllocation[],
    receipts: receipts.flatMap((r) => r.data ?? []) as FinanceReceipt[],
    imports: (imports.data ?? []) as FinanceImport[],
    connections: connections.data ?? [],
  }
}

export async function fetchFinanceSummary(projectId: string, from: string, to: string): Promise<FinanceSummaryRow[]> {
  const { data, error } = await supabase.rpc('finance_summary', { p_project_id: projectId, p_from: from, p_to: to })
  if (error) throw error
  return ((data ?? []) as unknown as FinanceSummaryRow[]).map((r) => ({ ...r, amount: Number(r.amount) }))
}

export async function fetchFinanceByObject(projectId: string): Promise<FinanceByObject[]> {
  const { data, error } = await supabase.rpc('finance_by_object', { p_project_id: projectId })
  if (error) throw error
  return (data ?? []) as unknown as FinanceByObject[]
}

export async function createFinanceAccount(
  projectId: string,
  input: { name: string; provider: string; currency: string; externalId?: string },
): Promise<FinanceAccount> {
  const { data, error } = await supabase.rpc('action_create_finance_account', {
    p_project_id: projectId,
    p_name: input.name,
    p_provider: input.provider,
    p_currency: input.currency,
    p_external_id: input.externalId || undefined,
  })
  return (unwrap(data, error, 'Add account') as unknown as { account: FinanceAccount }).account
}

export async function importTransactions(
  projectId: string,
  input: { accountId: string; source: 'REVOLUT_CSV' | 'REVOLUT_API' | 'MANUAL'; rows: unknown[]; fileName?: string },
): Promise<FinanceImport> {
  const { data, error } = await supabase.rpc('action_import_transactions', {
    p_project_id: projectId,
    p_account_id: input.accountId,
    p_source: input.source,
    p_rows: input.rows as unknown as Json,
    p_file_name: input.fileName || undefined,
  })
  return (unwrap(data, error, 'Import transactions') as unknown as { import: FinanceImport }).import
}

export interface AllocationInput {
  transactionId: string
  amount: number
  category: string
  objectType?: string | null
  objectId?: string | null
  note?: string
}

export async function allocateTransaction(projectId: string, input: AllocationInput): Promise<FinanceAllocation> {
  const { data, error } = await supabase.rpc('action_allocate_transaction', {
    p_project_id: projectId,
    p_transaction_id: input.transactionId,
    p_amount: input.amount,
    p_category: input.category,
    p_object_type: input.objectType ?? undefined,
    p_object_id: input.objectId ?? undefined,
    p_note: input.note || undefined,
  })
  return (unwrap(data, error, 'Allocate') as unknown as { allocation: FinanceAllocation }).allocation
}

export async function removeAllocation(projectId: string, allocationId: string, reason: string): Promise<FinanceAllocation> {
  const { data, error } = await supabase.rpc('action_remove_allocation', { p_project_id: projectId, p_allocation_id: allocationId, p_reason: reason })
  return (unwrap(data, error, 'Remove allocation') as unknown as { allocation: FinanceAllocation }).allocation
}

// ─── Payment stages (migration 042) ───────────────────────────────────────────
//
// Read through payment_status, which checks each stage's conditions against
// the model now. Seen by the owner side, the captain and the yard's PM.

export interface PaymentCondition {
  type: 'WORK_PACKAGE_COMPLETE' | 'INSPECTION_PASSED' | 'NO_OPEN_NCR' | 'CHANGE_ORDER_APPROVED' | 'DATE' | 'MANUAL'
  id?: string
  on?: string
  text?: string
}

export interface CheckedCondition {
  type: PaymentCondition['type']
  id?: string
  on?: string
  label: string
  /** null for MANUAL: the approver judges it. */
  met: boolean | null
  detail: string | null
}

export interface PaymentApproval {
  role: string
  name: string
  at: string
  note: string | null
  override: string | null
}

export interface PaymentMilestoneView {
  milestone: {
    id: string
    agreement_id: string
    seq: number
    title: string
    amount: number
    due_date: string | null
    status: 'PENDING' | 'RELEASE_REQUESTED' | 'APPROVED' | 'PAID' | 'CANCELLED'
    requested_at: string | null
    requested_by_name: string | null
    request_note: string | null
    approvals: PaymentApproval[]
    approved_at: string | null
    rejected_at: string | null
    rejected_by_name: string | null
    rejected_reason: string | null
    paid_at: string | null
    paid_recorded_by_name: string | null
    cancelled_reason: string | null
  }
  paid: boolean
  conditions: CheckedCondition[]
  all_met: boolean
}

export interface PaymentAgreementView {
  agreement: {
    id: string
    title: string
    payee: string
    currency: string
    holder: 'OWNER_ACCOUNT' | 'PARTNER_ESCROW'
    approval_rule: 'ONE' | 'BOTH'
    status: 'DRAFT' | 'ACTIVE' | 'CLOSED' | 'CANCELLED'
    created_by_name: string | null
    activated_at: string | null
    activated_by_name: string | null
  }
  milestones: PaymentMilestoneView[]
  total: number
  paid: number
}

export async function fetchPaymentStatus(projectId: string): Promise<PaymentAgreementView[]> {
  const { data, error } = await supabase.rpc('payment_status', { p_project_id: projectId })
  if (error) throw error
  return (data ?? []) as unknown as PaymentAgreementView[]
}

export async function createPaymentAgreement(
  projectId: string,
  input: { title: string; payee: string; currency: string; approvalRule: 'ONE' | 'BOTH' },
) {
  const { data, error } = await supabase.rpc('action_create_payment_agreement', {
    p_project_id: projectId,
    p_title: input.title,
    p_payee: input.payee,
    p_currency: input.currency,
    p_approval_rule: input.approvalRule,
  })
  return unwrap(data, error, 'Create payment agreement')
}

export async function addPaymentMilestone(
  projectId: string,
  input: { agreementId: string; title: string; amount: number; conditions: PaymentCondition[]; dueDate?: string | null },
) {
  const { data, error } = await supabase.rpc('action_add_payment_milestone', {
    p_project_id: projectId,
    p_agreement_id: input.agreementId,
    p_title: input.title,
    p_amount: input.amount,
    p_conditions: input.conditions as unknown as Json,
    p_due_date: input.dueDate || undefined,
  })
  return unwrap(data, error, 'Add payment stage')
}

export async function activatePaymentAgreement(projectId: string, agreementId: string) {
  const { data, error } = await supabase.rpc('action_activate_payment_agreement', { p_project_id: projectId, p_agreement_id: agreementId })
  return unwrap(data, error, 'Agree payment plan')
}

export async function requestRelease(projectId: string, milestoneId: string, note: string) {
  const { data, error } = await supabase.rpc('action_request_release', { p_project_id: projectId, p_milestone_id: milestoneId, p_note: note || undefined })
  return unwrap(data, error, 'Request release')
}

export async function approveRelease(projectId: string, milestoneId: string, note: string, overrideReason: string) {
  const { data, error } = await supabase.rpc('action_approve_release', {
    p_project_id: projectId,
    p_milestone_id: milestoneId,
    p_note: note || undefined,
    p_override_reason: overrideReason || undefined,
  })
  return unwrap(data, error, 'Approve release') as unknown as { approved: boolean }
}

export async function rejectRelease(projectId: string, milestoneId: string, reason: string) {
  const { data, error } = await supabase.rpc('action_reject_release', { p_project_id: projectId, p_milestone_id: milestoneId, p_reason: reason })
  return unwrap(data, error, 'Reject release')
}

export async function recordMilestonePayment(projectId: string, milestoneId: string, transactionId: string) {
  const { data, error } = await supabase.rpc('action_record_milestone_payment', {
    p_project_id: projectId,
    p_milestone_id: milestoneId,
    p_transaction_id: transactionId,
  })
  return unwrap(data, error, 'Record payment')
}

export async function cancelPaymentMilestone(projectId: string, milestoneId: string, reason: string) {
  const { data, error } = await supabase.rpc('action_cancel_payment_milestone', { p_project_id: projectId, p_milestone_id: milestoneId, p_reason: reason })
  return unwrap(data, error, 'Cancel payment stage')
}

// ─── The asset of any kind (migration 043) ─────────────────────────────────────

/**
 * Records or updates a project's asset (a building for a PROPERTY project).
 * Details are merged on the server; a detail sent as "" is removed.
 */
export async function setProjectAsset(
  projectId: string,
  input: { name?: string | null; yearBuilt?: number | null; details: Record<string, string | number | null> },
): Promise<{ asset: Vessel; moved: Record<string, number> | null }> {
  const { data, error } = await supabase.rpc('action_set_project_asset', {
    p_project_id: projectId,
    p_name: input.name ?? undefined,
    p_year_built: input.yearBuilt ?? undefined,
    p_details: input.details as unknown as Json,
  })
  return unwrap(data, error, 'Record the asset') as unknown as { asset: Vessel; moved: Record<string, number> | null }
}

// ─── Aircraft tech log (migration 045) ────────────────────────────────────────

export type AircraftFlight = Database['public']['Tables']['aircraft_flights']['Row']

export interface AircraftTotals {
  hours_at_entry: number
  landings_at_entry: number
  flights: number
  flight_hours: number
  landings: number
  total_hours: number
  total_landings: number
}

/** Every flight of the aircraft, newest first; voided ones included, with their reason. */
export async function fetchFlights(vesselId: string): Promise<AircraftFlight[]> {
  const { data, error } = await supabase
    .from('aircraft_flights')
    .select('*')
    .eq('vessel_id', vesselId)
    .order('block_off', { ascending: false })
    .limit(500)
  if (error) throw error
  return data ?? []
}

export async function fetchAircraftTotals(projectId: string): Promise<AircraftTotals> {
  const { data, error } = await supabase.rpc('aircraft_totals', { p_project_id: projectId })
  if (error) throw error
  return data as unknown as AircraftTotals
}

export interface FlightInput {
  flightDate: string
  departure: string
  arrival: string
  blockOff: string
  blockOn: string
  takeoffAt?: string | null
  landingAt?: string | null
  landings: number
  picName?: string
  notes?: string
  clientId: string
}

export async function recordFlight(projectId: string, input: FlightInput) {
  const { data, error } = await supabase.rpc('action_record_flight', {
    p_project_id: projectId,
    p_flight_date: input.flightDate,
    p_departure: input.departure,
    p_arrival: input.arrival,
    p_block_off: input.blockOff,
    p_block_on: input.blockOn,
    p_takeoff_at: input.takeoffAt ?? undefined,
    p_landing_at: input.landingAt ?? undefined,
    p_landings: input.landings,
    p_pic_name: input.picName || undefined,
    p_notes: input.notes || undefined,
    p_client_id: input.clientId,
  })
  return unwrap(data, error, 'Record flight') as unknown as { flight: AircraftFlight; duplicate: boolean; totals: AircraftTotals }
}

export async function voidFlight(projectId: string, flightId: string, reason: string) {
  const { data, error } = await supabase.rpc('action_void_flight', { p_project_id: projectId, p_flight_id: flightId, p_reason: reason })
  return unwrap(data, error, 'Void flight')
}

/** Opens an aircraft's tech log (an OPERATIONS project on the aircraft) from one of its projects. */
export async function openTechLog(fromProjectId: string): Promise<Project> {
  const { data, error } = await supabase.rpc('action_open_tech_log', { p_from_project_id: fromProjectId })
  return (unwrap(data, error, 'Open the tech log') as unknown as { project: Project }).project
}


// ─── Part orders (migration 050) ─────────────────────────────────────────────
//
// A part ordered for this project and the work package that needs it. The
// agent compares the expected date with that package's forecast start.

export type PartOrder = Database['public']['Tables']['part_orders']['Row']

export async function fetchPartOrders(projectId: string, partId?: string): Promise<PartOrder[]> {
  let q = supabase.from('part_orders').select('*').eq('project_id', projectId)
  if (partId) q = q.eq('part_id', partId)
  const { data, error } = await q.order('created_at', { ascending: false })
  if (error) throw error
  return data ?? []
}

export async function recordPartOrder(
  projectId: string,
  input: {
    partId: string
    workPackageId: string | null
    supplier: string | null
    reference: string | null
    orderedOn: string | null
    expectedOn: string | null
  },
): Promise<PartOrder> {
  const { data, error } = await supabase.rpc('action_record_part_order', {
    p_project_id: projectId,
    p_part_id: input.partId,
    p_work_package_id: input.workPackageId ?? undefined,
    p_supplier: input.supplier ?? undefined,
    p_reference: input.reference ?? undefined,
    p_ordered_on: input.orderedOn ?? undefined,
    p_expected_on: input.expectedOn ?? undefined,
  })
  return (unwrap(data, error, 'Record part order') as unknown as { order: PartOrder }).order
}

/** Null leaves a field as it is; cancel needs a reason. */
export async function updatePartOrder(input: {
  orderId: string
  expectedOn?: string | null
  receivedOn?: string | null
  reason?: string | null
  cancel?: boolean
}): Promise<PartOrder> {
  const { data, error } = await supabase.rpc('action_update_part_order', {
    p_order_id: input.orderId,
    p_expected_on: input.expectedOn ?? undefined,
    p_received_on: input.receivedOn ?? undefined,
    p_reason: input.reason ?? undefined,
    p_cancel: input.cancel ?? false,
  })
  return (unwrap(data, error, 'Update part order') as unknown as { order: PartOrder }).order
}
