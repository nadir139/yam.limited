import { useEffect, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import * as db from './db'
import { sendOrQueue, type InspectionResultPayload, type NcrStatusPayload } from './sync'
import { deleteBlob, enqueue, putBlob, isQueued, type Queued } from './outbox'
import { preparePhoto } from './photo'
import { localToday } from './format'
import { useActiveProject, useProjectId } from '@/contexts/ProjectContext'
import { useAuth } from '@/contexts/AuthContext'
import { demoBlocks } from './demo'
import type { DefectRecord, InspectionEvent, LogDay, LogEntry, ObjectType, OrbEntry, PartReading, RestRecord, ServiceRecord, WorkPackage } from './types'

/** Re-exported so a page needs one import to reach the active project. */
export { useActiveProject, useProjectId }

// The active project is part of every cache key.
//
// That is what makes switching project safe: React Query treats
// `['defects', A]` and `['defects', B]` as different queries, so nothing from
// the ketch can be shown for a moment under the property's heading while a
// refetch is in flight. Getting this wrong is subtle and looks like a rendering
// glitch rather than the data-integrity bug it is.
export const QUERY_KEYS = {
  vessel: (p: string) => ['vessel', p],
  project: (p: string) => ['project', p],
  workPackages: (p: string) => ['work-packages', p],
  workPackage: (id: string) => ['work-package', id],
  inspections: (p: string) => ['inspections', p],
  defects: (p: string) => ['defects', p],
  defect: (id: string) => ['defect', id],
  changeOrders: (p: string) => ['change-orders', p],
  changeOrder: (id: string) => ['change-order', id],
  approvals: (p: string) => ['approvals', p],
  documents: (p: string) => ['documents', p],
  team: (p: string) => ['team', p],
  events: (p: string) => ['events', p],
  dependencies: (p: string) => ['dependencies', p],
  parts: (p: string) => ['parts', p],
  partLinks: (p: string) => ['part-links', p],
  partHistory: (id: string) => ['part-history', id],
  spaces: (p: string) => ['spaces', p],
  partConnections: (p: string) => ['part-connections', p],
  partReferences: (id: string) => ['part-references', id],
  partImports: (p: string) => ['part-imports', p],
  partImport: (id: string) => ['part-import', id],
  crew: (p: string) => ['crew', p],
  logDays: (p: string) => ['log-days', p],
  logEntries: (p: string) => ['log-entries', p],
  rest: (p: string) => ['rest', p],
  maintenance: (p: string) => ['maintenance', p],
  crewCertificates: (p: string) => ['crew-certificates', p],
  seaTime: (p: string) => ['sea-time', p],
  yardDays: (p: string) => ['yard-days', p],
  orb: (p: string) => ['orb', p],
  finance: (p: string) => ['finance', p],
}

export const useProject = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: QUERY_KEYS.project(projectId),
    queryFn: () => db.fetchProject(projectId),
    enabled: !!projectId,
  })
}

export const useVessel = () => {
  const projectId = useProjectId()
  const { data: project } = useProject()
  const vesselId = project?.vessel_id ?? null
  return useQuery({
    queryKey: QUERY_KEYS.vessel(projectId),
    queryFn: () => db.fetchVessel(vesselId),
    // A property project has no vessel; that is a null result, not a failure.
    enabled: !!projectId && project !== undefined,
  })
}

export const useWorkPackages = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: QUERY_KEYS.workPackages(projectId),
    queryFn: () => db.fetchWorkPackages(projectId),
    enabled: !!projectId,
  })
}

export const useDependencies = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: QUERY_KEYS.dependencies(projectId),
    queryFn: () => db.fetchDependencies(projectId),
    enabled: !!projectId,
  })
}

export const useWorkPackage = (id: string) =>
  useQuery({
    queryKey: QUERY_KEYS.workPackage(id),
    queryFn: () => db.fetchWorkPackage(id),
    enabled: !!id,
  })

export const useInspections = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: QUERY_KEYS.inspections(projectId),
    queryFn: () => db.fetchInspections(projectId),
    enabled: !!projectId,
  })
}

export const useDefects = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: QUERY_KEYS.defects(projectId),
    queryFn: () => db.fetchDefects(projectId),
    enabled: !!projectId,
  })
}

export const useDefect = (id: string) =>
  useQuery({
    queryKey: QUERY_KEYS.defect(id),
    queryFn: () => db.fetchDefect(id),
    enabled: !!id,
  })

// ─── NCR photos (migration 057) ──────────────────────────────────────────────

/** The NCR's photos on the server, with links valid for an hour. */
export const useDefectPhotos = (defectId: string | undefined) =>
  useQuery({
    queryKey: ['defect-photos', defectId],
    queryFn: () => db.fetchDefectPhotos(defectId!),
    enabled: !!defectId,
    // Links last an hour; fetch new ones well before.
    staleTime: 10 * 60_000,
  })

export interface AddPhotosResult {
  sent: number
  kept: number
  /** One line per photo that could not be sent or kept. */
  failed: string[]
}

/**
 * Adds photos to an NCR: on the server (by id) or raised on this device and
 * not yet sent (by its client id). Each photo is shrunk, kept on the device
 * first, then sent or left in the outbox; a refused or unreadable one is
 * reported and dropped, the others go on.
 */
export function useAddDefectPhotos() {
  const qc = useQueryClient()
  const projectId = useProjectId()
  const { user } = useAuth()
  return useMutation<
    AddPhotosResult,
    Error,
    { files: File[]; defectId?: string | null; defectClientId?: string | null; label?: string; caption?: string | null }
  >({
    networkMode: 'always',
    mutationFn: async ({ files, defectId, defectClientId, label, caption }) => {
      if (!defectId && !defectClientId) throw new Error('Say which NCR the photos are for')
      const result: AddPhotosResult = { sent: 0, kept: 0, failed: [] }
      for (const file of files) {
        const clientId = db.newClientId()
        try {
          const photo = await preparePhoto(file)
          const payload: db.DefectPhotoPayload = {
            defectId: defectId ?? null,
            defectClientId: defectId ? null : (defectClientId ?? null),
            storagePath: `${projectId}/ncr-photos/${clientId}.${photo.ext}`,
            mimeType: photo.mimeType,
            caption: caption?.trim() || null,
            takenAt: photo.takenAt,
            clientId,
          }
          // On the device before anything is sent, so a dropped connection
          // mid-upload leaves it kept rather than lost.
          await putBlob(clientId, photo.blob)
          const summary = `${label ?? 'NCR'}: photo${caption ? ` (${caption.slice(0, 40)})` : ''}`
          // An NCR kept on the device has no id yet: its photos wait behind it
          // in the outbox, which sends oldest first, so the NCR lands first.
          if (!payload.defectId) {
            await enqueue({
              id: clientId,
              kind: 'ncr_photo',
              projectId,
              userEmail: (user?.email ?? '').toLowerCase(),
              payload: payload as unknown as Record<string, unknown>,
              summary,
            })
            result.kept++
            continue
          }
          try {
            const r = await sendOrQueue<db.DefectPhoto>({
              kind: 'ncr_photo',
              projectId,
              userEmail: user?.email ?? '',
              clientId,
              payload: payload as unknown as Record<string, unknown>,
              summary,
            })
            if (isQueued(r)) result.kept++
            else {
              result.sent++
              await deleteBlob(clientId)
            }
          } catch (e) {
            await deleteBlob(clientId)
            throw e
          }
        } catch (e) {
          result.failed.push(`${file.name}: ${e instanceof Error ? e.message : String(e)}`)
        }
      }
      return result
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['defect-photos'] })
      qc.invalidateQueries({ queryKey: ['events'] })
    },
  })
}

export function useRemoveDefectPhoto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { photoId: string; reason: string }) => db.removeDefectPhoto(v.photoId, v.reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['defect-photos'] })
      qc.invalidateQueries({ queryKey: ['events'] })
    },
  })
}

export const useChangeOrders = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: QUERY_KEYS.changeOrders(projectId),
    queryFn: () => db.fetchChangeOrders(projectId),
    enabled: !!projectId,
  })
}

export const useApprovals = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: QUERY_KEYS.approvals(projectId),
    queryFn: () => db.fetchApprovals(projectId),
    enabled: !!projectId,
  })
}

export const useDocuments = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: QUERY_KEYS.documents(projectId),
    queryFn: () => db.fetchDocuments(projectId),
    enabled: !!projectId,
  })
}

export const useTeam = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: QUERY_KEYS.team(projectId),
    queryFn: () => db.fetchTeam(projectId),
    enabled: !!projectId,
  })
}

export const useEvents = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: QUERY_KEYS.events(projectId),
    queryFn: () => db.fetchEvents(projectId),
    enabled: !!projectId,
  })
}

// ─── Actions ──────────────────────────────────────────────────────────────────
//
// Each hook wraps a single Action (a SECURITY DEFINER Postgres function). The
// multi-step cascade orchestration that used to live here — eight sequential
// writes fired from the browser, with no transaction around them — now happens
// inside the database. If a later step fails, nothing is left half-applied.

/**
 * Invalidates everything an Action's cascade could plausibly have touched.
 *
 * Keys are matched by prefix, so `['defects']` still reaches
 * `['defects', projectId]`. Invalidating across every project rather than only
 * the active one is deliberate: it is a handful of stale entries, and the
 * alternative — reasoning about which project each Action touched — is the kind
 * of cleverness that eventually shows one project's numbers under another's
 * name.
 */
function useCascadeInvalidation() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['defects'] })
    qc.invalidateQueries({ queryKey: ['defect'] })
    qc.invalidateQueries({ queryKey: ['change-orders'] })
    qc.invalidateQueries({ queryKey: ['change-order'] })
    qc.invalidateQueries({ queryKey: ['approvals'] })
    qc.invalidateQueries({ queryKey: ['inspections'] })
    qc.invalidateQueries({ queryKey: ['documents'] })
    qc.invalidateQueries({ queryKey: ['work-packages'] })
    qc.invalidateQueries({ queryKey: ['work-package'] })
    qc.invalidateQueries({ queryKey: ['project'] })
    qc.invalidateQueries({ queryKey: ['events'] })
    // Some Actions post to an object's thread — closing an NCR files its reason
    // there, and correcting one files what changed. Without this the note the
    // user just wrote does not appear until a reload, which reads exactly like
    // it was thrown away.
    qc.invalidateQueries({ queryKey: ['messages'] })
  }
}

export type DefectFormInput = db.DefectInput
export type CascadeResult = db.CascadeResult

/**
 * Raises an NCR. HIGH/CRITICAL with a cost impact auto-creates the Change Order
 * and Owner Approval; the result reports whether the cascade fired so the UI
 * can show what else moved.
 */
//
// Raising an NCR, moving one and recording an inspection's result are made
// walking the boat, where there is often no signal. They go through
// sendOrQueue like the logbook (migration 056): sent at once with signal,
// kept on the device without, each with a client id so a resend is the same
// write. The result is the server's answer, or Queued when it was kept.
export function useCreateDefectWithCascade() {
  const invalidate = useCascadeInvalidation()
  const projectId = useProjectId()
  const { user } = useAuth()
  return useMutation<CascadeResult | Queued, Error, DefectFormInput>({
    networkMode: 'always',
    mutationFn: (input) => {
      const clientId = db.newClientId()
      return sendOrQueue<CascadeResult>({
        kind: 'ncr',
        projectId,
        userEmail: user?.email ?? '',
        clientId,
        // The device's date: an NCR found on Monday and sent on Tuesday says Monday.
        payload: { ...input, clientId, discovered_date: localToday() },
        summary: `NCR: ${input.title.slice(0, 80)}`,
      })
    },
    onSuccess: invalidate,
  })
}

export function useUpdateDefectStatus() {
  const invalidate = useCascadeInvalidation()
  const projectId = useProjectId()
  const { user } = useAuth()
  return useMutation<
    DefectRecord | Queued,
    Error,
    {
      id: string
      status: DefectRecord['status']
      closedDate?: string | null
      /** Required by the Action for CLOSED and DISPUTED. */
      notes?: string | null
      /** The NCR number, for the outbox list when the change is kept. */
      label?: string
    }
  >({
    networkMode: 'always',
    mutationFn: ({ id, status, closedDate, notes, label }) => {
      const clientId = db.newClientId()
      const payload: NcrStatusPayload = {
        id,
        status,
        // Closed on the day it was closed, not the day the signal came back.
        closedDate: closedDate ?? (status === 'CLOSED' ? localToday() : null),
        notes: notes ?? null,
        clientId,
      }
      return sendOrQueue<DefectRecord>({
        kind: 'ncr_status',
        projectId,
        userEmail: user?.email ?? '',
        clientId,
        payload: payload as unknown as Record<string, unknown>,
        summary: `${label ?? 'NCR'} → ${status.replace('_', ' ').toLowerCase()}`,
      })
    },
    onSuccess: invalidate,
  })
}

/**
 * Corrects an NCR's recorded cost, duration, root cause or description once the
 * real figures are known — including on a closed NCR. The previous values stay
 * in the event log.
 */
export function useAmendDefectImpact() {
  const invalidate = useCascadeInvalidation()
  return useMutation<DefectRecord, Error, { id: string; patch: db.DefectAmendment }>({
    mutationFn: ({ id, patch }) => db.amendDefectImpact(id, patch),
    onSuccess: invalidate,
  })
}

export function useRecordInspectionResult() {
  const invalidate = useCascadeInvalidation()
  const projectId = useProjectId()
  const { user } = useAuth()
  return useMutation<
    InspectionEvent | Queued,
    Error,
    {
      id: string
      result: InspectionEvent['result']
      notes?: string | null
      actualDate?: string | null
      /** The inspection number, for the outbox list when the result is kept. */
      label?: string
    }
  >({
    networkMode: 'always',
    mutationFn: ({ id, result, notes, actualDate, label }) => {
      const clientId = db.newClientId()
      const payload: InspectionResultPayload = {
        id,
        result,
        notes: notes ?? null,
        actualDate: actualDate ?? localToday(),
        clientId,
      }
      return sendOrQueue<InspectionEvent>({
        kind: 'inspection_result',
        projectId,
        userEmail: user?.email ?? '',
        clientId,
        payload: payload as unknown as Record<string, unknown>,
        summary: `${label ?? 'Inspection'}: ${result.replace('_', ' ').toLowerCase()}`,
      })
    },
    onSuccess: invalidate,
  })
}

/** Approving or rejecting also propagates the decision to the linked Change Order. */
export function useDecideApproval() {
  const invalidate = useCascadeInvalidation()
  return useMutation<
    Awaited<ReturnType<typeof db.decideApproval>>,
    Error,
    { id: string; decision: 'APPROVED' | 'REJECTED'; notes?: string | null }
  >({
    mutationFn: ({ id, decision, notes }) =>
      db.decideApproval(id, decision, notes ?? null),
    onSuccess: invalidate,
  })
}

/** The next phase is derived server-side from the current one. */
export function useAdvancePhase() {
  const invalidate = useCascadeInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: () => db.advanceProjectPhase(projectId),
    onSuccess: invalidate,
  })
}

// ─── Scheduling ───────────────────────────────────────────────────────────────

function useScheduleInvalidation() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['work-packages'] })
    qc.invalidateQueries({ queryKey: ['work-package'] })
    qc.invalidateQueries({ queryKey: ['dependencies'] })
    qc.invalidateQueries({ queryKey: ['events'] })
  }
}

export function useRescheduleWorkPackage() {
  const invalidate = useScheduleInvalidation()
  const qc = useQueryClient()
  const projectId = useProjectId()
  type Vars = { id: string; start: string | null; end: string | null; reason?: string | null }
  return useMutation({
    mutationFn: (v: Vars) => db.rescheduleWorkPackage(v.id, v.start, v.end, v.reason),
    // The bar stays where it was dropped while the Action runs, instead of
    // jumping back to its old dates until the refetch lands. A refusal puts
    // it back.
    onMutate: async (v: Vars) => {
      const key = QUERY_KEYS.workPackages(projectId)
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData<WorkPackage[]>(key)
      if (previous) {
        qc.setQueryData<WorkPackage[]>(
          key,
          previous.map((w) =>
            w.id === v.id
              ? { ...w, planned_start: v.start ?? w.planned_start, planned_end: v.end ?? w.planned_end }
              : w,
          ),
        )
      }
      return { previous, key }
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previous) qc.setQueryData(ctx.key, ctx.previous)
    },
    onSettled: invalidate,
  })
}

export function useLinkWorkPackages() {
  const invalidate = useScheduleInvalidation()
  return useMutation({
    mutationFn: (v: { predecessorId: string; successorId: string; kind?: 'FS' | 'SS'; lagDays?: number }) =>
      db.linkWorkPackages(v.predecessorId, v.successorId, v.kind, v.lagDays),
    onSuccess: invalidate,
  })
}

export function useUnlinkWorkPackages() {
  const invalidate = useScheduleInvalidation()
  return useMutation({
    mutationFn: (v: { predecessorId: string; successorId: string; reason?: string | null }) =>
      db.unlinkWorkPackages(v.predecessorId, v.successorId, v.reason),
    onSuccess: invalidate,
  })
}

export function useSetScheduleBaseline() {
  const invalidate = useScheduleInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (reason?: string | null) => db.setScheduleBaseline(projectId, reason),
    onSuccess: invalidate,
  })
}

// ─── Parts ────────────────────────────────────────────────────────────────────

export type PartInput = db.PartInput
export type PartLinkTarget = db.PartLinkTarget

/** The asset's parts tree, removed parts included. */
export const useParts = () => {
  const projectId = useProjectId()
  const { data: project } = useProject()
  return useQuery({
    queryKey: QUERY_KEYS.parts(projectId),
    queryFn: () => db.fetchParts(projectId, project?.vessel_id ?? null),
    enabled: !!projectId && project !== undefined,
  })
}

export const usePartLinks = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: QUERY_KEYS.partLinks(projectId),
    queryFn: () => db.fetchPartLinks(projectId),
    enabled: !!projectId,
  })
}

export const usePartHistory = (partId: string | null) =>
  useQuery({
    queryKey: QUERY_KEYS.partHistory(partId ?? ''),
    queryFn: () => db.fetchPartHistory(partId!),
    enabled: !!partId,
  })

function usePartsInvalidation() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['parts'] })
    qc.invalidateQueries({ queryKey: ['part-links'] })
    qc.invalidateQueries({ queryKey: ['part-history'] })
    qc.invalidateQueries({ queryKey: ['spaces'] })
    qc.invalidateQueries({ queryKey: ['part-connections'] })
    qc.invalidateQueries({ queryKey: ['part-references'] })
    qc.invalidateQueries({ queryKey: ['part-imports'] })
    qc.invalidateQueries({ queryKey: ['part-import'] })
    qc.invalidateQueries({ queryKey: ['events'] })
  }
}

export function useCreatePart() {
  const invalidate = usePartsInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (input: PartInput) => db.createPart(projectId, input),
    onSuccess: invalidate,
  })
}

export function useUpdatePart() {
  const invalidate = usePartsInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (v: { id: string; input: PartInput; clear?: string[]; reason?: string | null }) =>
      db.updatePart(projectId, v.id, v.input, v.clear, v.reason),
    onSuccess: invalidate,
  })
}

export function useRemovePart() {
  const invalidate = usePartsInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (v: { id: string; reason: string }) => db.removePart(projectId, v.id, v.reason),
    onSuccess: invalidate,
  })
}

export function useLinkPart() {
  const invalidate = usePartsInvalidation()
  return useMutation({
    mutationFn: (v: { partId: string; objectType: PartLinkTarget; objectId: string }) =>
      db.linkPart(v.partId, v.objectType, v.objectId),
    onSuccess: invalidate,
  })
}

export function useUnlinkPart() {
  const invalidate = usePartsInvalidation()
  return useMutation({
    mutationFn: (v: { partId: string; objectType: PartLinkTarget; objectId: string; reason?: string | null }) =>
      db.unlinkPart(v.partId, v.objectType, v.objectId, v.reason),
    onSuccess: invalidate,
  })
}

export const useSpaces = () => {
  const projectId = useProjectId()
  const { data: project } = useProject()
  return useQuery({
    queryKey: QUERY_KEYS.spaces(projectId),
    queryFn: () => db.fetchSpaces(projectId, project?.vessel_id ?? null),
    enabled: !!projectId && project !== undefined,
  })
}

export const usePartConnections = () => {
  const projectId = useProjectId()
  const { data: project } = useProject()
  return useQuery({
    queryKey: QUERY_KEYS.partConnections(projectId),
    queryFn: () => db.fetchPartConnections(projectId, project?.vessel_id ?? null),
    enabled: !!projectId && project !== undefined,
  })
}

export const usePartReferences = (partId: string | null) =>
  useQuery({
    queryKey: QUERY_KEYS.partReferences(partId ?? ''),
    queryFn: () => db.fetchPartReferences(partId!),
    enabled: !!partId,
  })

export const usePartImports = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: QUERY_KEYS.partImports(projectId),
    queryFn: () => db.fetchPartImports(projectId),
    enabled: !!projectId,
  })
}

export const usePartImport = (id: string | null) =>
  useQuery({
    queryKey: QUERY_KEYS.partImport(id ?? ''),
    queryFn: () => db.fetchPartImport(id!),
    enabled: !!id,
  })

export function useSavePartImport() {
  const qc = useQueryClient()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (v: { proposal: unknown; documentIds: string[] | null; importId: string | null }) =>
      db.savePartImport(projectId, v.proposal, v.documentIds, v.importId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['part-imports'] }),
  })
}

export function useApplyPartImport() {
  const invalidate = usePartsInvalidation()
  const qc = useQueryClient()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (v: { importId: string; proposal: unknown }) => db.applyPartImport(projectId, v.importId, v.proposal),
    onSuccess: () => {
      invalidate()
      // The import may have created the vessel.
      qc.invalidateQueries({ queryKey: ['project'] })
      qc.invalidateQueries({ queryKey: ['vessel'] })
      qc.invalidateQueries({ queryKey: ['my-projects'] })
    },
  })
}

export function useDiscardPartImport() {
  const invalidate = usePartsInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (importId: string) => db.discardPartImport(projectId, importId),
    onSuccess: invalidate,
  })
}

export function useCreateSpace() {
  const invalidate = usePartsInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (v: { name: string; parentId: string | null }) => db.createSpace(projectId, v.name, v.parentId),
    onSuccess: invalidate,
  })
}

export function useSetPartDetails() {
  const invalidate = usePartsInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (v: { id: string; input: db.PartDetailsInput; clear?: string[] }) =>
      db.setPartDetails(projectId, v.id, v.input, v.clear),
    onSuccess: invalidate,
  })
}

export function usePlaceSpace() {
  const invalidate = usePartsInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (v: { id: string; box: db.ModelBox | null }) => db.placeSpace(projectId, v.id, v.box),
    onSuccess: invalidate,
  })
}

export function usePlacePart() {
  const invalidate = usePartsInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (v: { id: string; position: { x: number; y: number; z: number } | null }) =>
      db.placePart(projectId, v.id, v.position),
    onSuccess: invalidate,
  })
}

export function useSizePart() {
  const invalidate = usePartsInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (v: { id: string; size: { sx: number; sy: number; sz: number } | null }) =>
      db.sizePart(projectId, v.id, v.size),
    onSuccess: invalidate,
  })
}

/** Uploading, aligning and removing the boat's own 3D file all change the vessel row. */
function useVesselInvalidation() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['vessel'] })
    qc.invalidateQueries({ queryKey: ['project'] })
    qc.invalidateQueries({ queryKey: ['events'] })
  }
}

export function useUploadVesselModel() {
  const invalidate = useVesselInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (file: File) => db.uploadVesselModel(projectId, file),
    onSuccess: invalidate,
  })
}

export function useSetVesselModelTransform() {
  const invalidate = useVesselInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (t: Parameters<typeof db.setVesselModelTransform>[1]) => db.setVesselModelTransform(projectId, t),
    onSuccess: invalidate,
  })
}

/** The bytes of the boat's 3D file. A path never changes content (uploads never overwrite), so it is fetched once. */
export function useVesselModelFile(path: string | null) {
  return useQuery({
    queryKey: ['vessel-model-file', path],
    queryFn: () => db.downloadVesselModel(path!),
    enabled: !!path,
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    retry: 1,
  })
}

export function useConnectParts() {
  const invalidate = usePartsInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (v: { fromId: string; toId: string; kind: string; label?: string | null }) =>
      db.connectParts(projectId, v.fromId, v.toId, v.kind, v.label),
    onSuccess: invalidate,
  })
}

export function useDisconnectParts() {
  const invalidate = usePartsInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (v: { id: string; reason?: string | null }) => db.disconnectParts(projectId, v.id, v.reason),
    onSuccess: invalidate,
  })
}

export type VesselInput = db.VesselInput

/**
 * Records which boat the project is about. The vessel name also appears in the
 * project switcher, so the project list is refreshed too.
 */
export function useSetProjectVessel() {
  const qc = useQueryClient()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (input: VesselInput) => db.setProjectVessel(projectId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['project'] })
      qc.invalidateQueries({ queryKey: ['vessel'] })
      qc.invalidateQueries({ queryKey: ['my-projects'] })
      qc.invalidateQueries({ queryKey: ['events'] })
    },
  })
}

/** Records a building (or other non-boat asset) on the project (migration 043). */
export function useSetProjectAsset() {
  const qc = useQueryClient()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (input: Parameters<typeof db.setProjectAsset>[1]) => db.setProjectAsset(projectId, input),
    onSuccess: () => {
      // Parts and finance may have moved onto the new asset.
      qc.invalidateQueries({ queryKey: ['project'] })
      qc.invalidateQueries({ queryKey: ['vessel'] })
      qc.invalidateQueries({ queryKey: ['my-projects'] })
      qc.invalidateQueries({ queryKey: ['events'] })
      qc.invalidateQueries({ queryKey: ['parts'] })
      qc.invalidateQueries({ queryKey: ['finance'] })
    },
  })
}

export function useUploadDocument() {
  const invalidate = useCascadeInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (params: {
      file: File
      title: string
      docType: import('./types').Document['doc_type']
      linkedObjectType: import('./types').Document['linked_object_type']
      linkedObjectId: string | null
      isClassDocument: boolean
    }) =>
      db.uploadDocument(projectId, params.file, {
        title: params.title,
        docType: params.docType,
        linkedObjectType: params.linkedObjectType,
        linkedObjectId: params.linkedObjectId,
        isClassDocument: params.isClassDocument,
      }),
    onSuccess: invalidate,
  })
}

// ─── Planning the work ────────────────────────────────────────────────────────

export type WorkPackageInput = db.WorkPackageInput
export type WorkPackageUpdate = db.WorkPackageUpdate
export type InspectionInput = db.InspectionInput

export function useCreateWorkPackage() {
  const invalidate = useCascadeInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (input: WorkPackageInput) => db.createWorkPackage(projectId, input),
    onSuccess: invalidate,
  })
}

/** Completing a package is refused server-side while open NCRs are linked to it. */
export function useUpdateWorkPackage() {
  const invalidate = useCascadeInvalidation()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: WorkPackageUpdate }) =>
      db.updateWorkPackage(id, patch),
    onSuccess: invalidate,
  })
}

export function useScheduleInspection() {
  const invalidate = useCascadeInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (input: InspectionInput) => db.scheduleInspection(projectId, input),
    onSuccess: invalidate,
  })
}

export function useLinkDefectToWorkPackage() {
  const invalidate = useCascadeInvalidation()
  return useMutation({
    mutationFn: ({ defectId, workPackageId }: { defectId: string; workPackageId: string | null }) =>
      db.linkDefectToWorkPackage(defectId, workPackageId),
    onSuccess: invalidate,
  })
}

/** Every recorded change to one object, oldest first. */
export const useObjectEvents = (
  objectType: Parameters<typeof db.fetchObjectEvents>[0],
  objectId: string | undefined,
) =>
  useQuery({
    queryKey: ['events', objectType, objectId],
    queryFn: () => db.fetchObjectEvents(objectType, objectId!),
    enabled: !!objectId,
  })

// ─── Permissions ──────────────────────────────────────────────────────────────

/**
 * The caller's role **on the active project**.
 *
 * A person is not one role. The same email can be OWNERS_REP on the ketch and
 * nothing at all on somebody else's property, so asking for "my role" without
 * naming a project was always answering a different question than the one the
 * UI meant.
 */
export const useMyRole = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: ['my-role', projectId],
    queryFn: () => db.fetchMyRole(projectId),
    enabled: !!projectId,
    staleTime: 5 * 60_000,
  })
}

/**
 * `can('action_create_work_package')` — for hiding controls the role cannot use.
 *
 * Defaults to false while loading, so a control never flashes in and then
 * fails. The Action enforces regardless; this only spares the user a refusal
 * they could not have predicted.
 */
/**
 * The whole role/action matrix. Public-readable and small.
 *
 * Exported because the team page renders it directly: a hand-written table of
 * "what each role can do" is prose that drifts, and the previous one had — it
 * omitted two of the seven roles entirely.
 */
export const useActionPermissions = () =>
  useQuery({
    queryKey: ['action-permissions'],
    queryFn: db.fetchActionPermissions,
    staleTime: 5 * 60_000,
  })

export function usePermissions() {
  const { user } = useAuth()
  const { data: role = null, isLoading: roleLoading } = useMyRole()
  const { data: matrix = [], isLoading: matrixLoading } = useActionPermissions()

  const isLoading = roleLoading || matrixLoading
  // A demo visitor's role grants more than the demo allows (migration 049):
  // the database refuses those Actions, so their buttons are not offered.
  const can = (actionKey: string) =>
    !isLoading &&
    role !== null &&
    !demoBlocks(user, actionKey) &&
    matrix.some((p) => p.action_key === actionKey && p.role === role)

  return { role, can, isLoading }
}

// ─── Messages ─────────────────────────────────────────────────────────────────

export type MessageInput = db.MessageInput

export const MESSAGE_KEYS = {
  project: (p: string) => ['messages', 'project', p],
  object: (t: string, id: string) => ['messages', t, id],
  unplanned: (p: string) => ['messages', 'unplanned', p],
}

export const useProjectMessages = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: MESSAGE_KEYS.project(projectId),
    queryFn: () => db.fetchProjectMessages(projectId),
    enabled: !!projectId,
  })
}

export const useObjectMessages = (objectType: ObjectType, objectId: string | undefined) =>
  useQuery({
    queryKey: MESSAGE_KEYS.object(objectType, objectId ?? ''),
    queryFn: () => db.fetchObjectMessages(objectType, objectId!),
    enabled: !!objectId,
  })

/** Work recorded as outside the agreed scope, across the whole project. */
export const useUnplannedWork = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: MESSAGE_KEYS.unplanned(projectId),
    queryFn: () => db.fetchUnplannedWork(projectId),
    enabled: !!projectId,
  })
}

export function usePostMessage() {
  const qc = useQueryClient()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (input: MessageInput) => db.postMessage(projectId, input),
    onSuccess: () => {
      // Every message view is a filter over the same table, so refresh all of
      // them rather than guessing which one the caller is looking at.
      qc.invalidateQueries({ queryKey: ['messages'] })
      // A message with mentions in it has just created obligations. They are
      // written in the same transaction, so there is nothing to wait for —
      // but nothing tells the job list that unless we do.
      qc.invalidateQueries({ queryKey: ['action-items'] })
    },
  })
}


// ─── Action items ─────────────────────────────────────────────────────────────
//
// The list nobody types into. See `db.ts` for why these have no "create" hook:
// an item exists because somebody was named in a sentence, and the only way to
// make one is to say the sentence.

export const ITEM_KEYS = {
  mine: (p: string, email: string) => ['action-items', 'mine', p, email],
  project: (p: string) => ['action-items', 'project', p],
  object: (t: string, id: string) => ['action-items', 'object', t, id],
}

/** What the signed-in person owes on this project. */
export const useMyActionItems = () => {
  const projectId = useProjectId()
  const { user } = useAuth()
  const email = user?.email ?? ''
  return useQuery({
    queryKey: ITEM_KEYS.mine(projectId, email),
    queryFn: () => db.fetchMyActionItems(projectId, email),
    enabled: !!projectId && !!email,
  })
}

/** What everyone owes — who is waiting on whom, in one place. */
export const useProjectActionItems = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: ITEM_KEYS.project(projectId),
    queryFn: () => db.fetchProjectActionItems(projectId),
    enabled: !!projectId,
  })
}

/** The items raised in one object's thread, shown next to it. */
export const useObjectActionItems = (
  objectType: ObjectType | undefined,
  objectId: string | undefined,
) =>
  useQuery({
    queryKey: ITEM_KEYS.object(objectType ?? '', objectId ?? ''),
    queryFn: () => db.fetchObjectActionItems(objectType!, objectId!),
    enabled: !!objectType && !!objectId,
  })

/** How many things are still waiting on you. Drives the badge in the sidebar. */
export function useMyOpenItemCount(): number {
  const { data = [] } = useMyActionItems()
  return data.filter((i) => i.status === 'OPEN').length
}

/**
 * Answering, declining and completing all invalidate the same three things:
 * the item lists, the thread the reply was posted into, and the object history.
 */
function useItemInvalidation() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['action-items'] })
    qc.invalidateQueries({ queryKey: ['messages'] })
    qc.invalidateQueries({ queryKey: ['events'] })
  }
}

export function useAcknowledgeItem() {
  const projectId = useProjectId()
  const invalidate = useItemInvalidation()
  return useMutation({
    mutationFn: ({ itemId, response }: { itemId: string; response: string }) =>
      db.acknowledgeItem(projectId, itemId, response),
    onSuccess: invalidate,
  })
}

export function useDeclineItem() {
  const projectId = useProjectId()
  const invalidate = useItemInvalidation()
  return useMutation({
    mutationFn: ({ itemId, reason }: { itemId: string; reason: string }) =>
      db.declineItem(projectId, itemId, reason),
    onSuccess: invalidate,
  })
}

export function useCompleteItem() {
  const projectId = useProjectId()
  const invalidate = useItemInvalidation()
  return useMutation({
    mutationFn: ({ itemId, note }: { itemId: string; note?: string | null }) =>
      db.completeItem(projectId, itemId, note),
    onSuccess: invalidate,
  })
}

// ─── Starting a project ───────────────────────────────────────────────────────

export type ProjectInput = db.ProjectInput

/**
 * Creates a project and switches to it.
 *
 * Landing on the new project rather than staying on the old one is the whole
 * point of having just made it, and the membership row the Action writes is
 * what makes it readable at all.
 */
export function useCreateProject() {
  const qc = useQueryClient()
  const { setActiveProjectId } = useActiveProject()
  return useMutation({
    mutationFn: (input: ProjectInput) => db.createProject(input),
    onSuccess: (project) => {
      qc.invalidateQueries({ queryKey: ['my-projects'] })
      setActiveProjectId(project.id)
    },
  })
}


// ─── The team ─────────────────────────────────────────────────────────────────

export type InviteInput = db.InviteInput

/** Invalidates the team list and the events that record what happened to it. */
function useTeamInvalidation() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['team'] })
    qc.invalidateQueries({ queryKey: ['events'] })
    qc.invalidateQueries({ queryKey: ['my-role'] })
  }
}

export function useInviteMember() {
  const invalidate = useTeamInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (input: InviteInput) => db.inviteMember(projectId, input),
    onSuccess: invalidate,
  })
}

export function useChangeMemberRole() {
  const invalidate = useTeamInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: ({ memberId, role, reason }: {
      memberId: string
      role: import('./types').UserRole
      reason?: string | null
    }) => db.changeMemberRole(projectId, memberId, role, reason),
    onSuccess: invalidate,
  })
}

export function useRemoveMember() {
  const invalidate = useTeamInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: ({ memberId, reason }: { memberId: string; reason: string }) =>
      db.removeMember(projectId, memberId, reason),
    onSuccess: invalidate,
  })
}

/** How long "here now" lasts, and how often the heartbeat fires. */
export const PRESENCE_WINDOW_MS = 2 * 60_000
const HEARTBEAT_MS = 60_000

/**
 * Tells the project you are looking at it.
 *
 * Runs while any authenticated page is mounted. The first call is what turns an
 * invitation into an arrival — it stamps `first_seen_at`, which is the other
 * half of "you have not opened the link I sent a week ago".
 *
 * Deliberately not a websocket presence channel. Presence would give a live
 * roster, but Realtime channels are not covered by the row-level security that
 * protects everything else here, so a signed-in non-member who guessed a
 * project id could watch who is online. A heartbeat is one throttled write, is
 * protected by the same policies as the rest, and leaves a durable trace.
 */
export function useProjectPresence() {
  const projectId = useProjectId()
  const qc = useQueryClient()

  useEffect(() => {
    if (!projectId) return
    let cancelled = false

    const beat = async () => {
      await db.recordProjectAccess(projectId)
      // The first beat can flip INVITED to ACTIVE, which the team page should
      // show without waiting for a manual refresh.
      if (!cancelled) qc.invalidateQueries({ queryKey: ['team', projectId] })
    }

    void beat()
    // A tab left open in the background is not someone looking at the project:
    // skip the write while hidden, and beat once on return so "here now" is
    // right the moment they come back.
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void beat()
    }, HEARTBEAT_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void beat()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [projectId, qc])
}

// ─── Vocabulary ───────────────────────────────────────────────────────────────

export type VocabularyKind = db.VocabularyKind

/**
 * The values this project type may use, in the order the registry gives them.
 *
 * PHASE is the one where order carries meaning — it is a ladder, and each type
 * has its own complete sequence rather than a shared spine plus extras.
 *
 * Falls back to nothing rather than to every value: a form that silently offers
 * "haul out" on a farmhouse is worse than one that briefly offers nothing while
 * the registry loads.
 */
export function useVocabulary(kind: VocabularyKind): string[] {
  const { activeProject } = useActiveProject()
  const { data: all = [] } = useQuery({
    queryKey: ['vocabulary'],
    queryFn: db.fetchVocabulary,
    staleTime: 30 * 60_000,
  })

  const type = activeProject?.project_type
  return useMemo(() => {
    if (!type) return []
    return all
      .filter((v) => v.kind === kind && (v.applies_to === null || v.applies_to === type))
      .sort((a, b) => a.display_order - b.display_order)
      .map((v) => v.value)
  }, [all, kind, type])
}

// ─── The operations logbook (migration 032) ───────────────────────────────────

/** Opens a boat's logbook and switches to it, as creating a project does. */
export function useOpenLogbook() {
  const qc = useQueryClient()
  const { setActiveProjectId } = useActiveProject()
  return useMutation({
    mutationFn: (input: { fromProjectId?: string; vesselName?: string }) => db.openLogbook(input),
    onSuccess: (project) => {
      qc.invalidateQueries({ queryKey: ['my-projects'] })
      setActiveProjectId(project.id)
    },
  })
}

export function useOpenInUse() {
  const qc = useQueryClient()
  const { setActiveProjectId } = useActiveProject()
  return useMutation({
    mutationFn: (input: { fromProjectId?: string; buildingName?: string }) => db.openInUse(input),
    onSuccess: (project) => {
      qc.invalidateQueries({ queryKey: ['my-projects'] })
      setActiveProjectId(project.id)
    },
  })
}

export const useCrew = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: QUERY_KEYS.crew(projectId),
    queryFn: () => db.fetchCrew(projectId),
    enabled: !!projectId,
  })
}

/** Days from `from` to `to` inclusive ('YYYY-MM-DD'). */
export const useLogDays = (from: string, to: string) => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: [...QUERY_KEYS.logDays(projectId), from, to],
    queryFn: () => db.fetchLogDays(projectId, from, to),
    enabled: !!projectId,
  })
}

/** Entries timed in [fromIso, toIso). */
export const useLogEntries = (fromIso: string, toIso: string) => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: [...QUERY_KEYS.logEntries(projectId), fromIso, toIso],
    queryFn: () => db.fetchLogEntries(projectId, fromIso, toIso),
    enabled: !!projectId,
  })
}

function useLogbookInvalidation() {
  const qc = useQueryClient()
  const projectId = useProjectId()
  return () => {
    qc.invalidateQueries({ queryKey: QUERY_KEYS.crew(projectId) })
    qc.invalidateQueries({ queryKey: QUERY_KEYS.logDays(projectId) })
    qc.invalidateQueries({ queryKey: QUERY_KEYS.seaTime(projectId) })
    qc.invalidateQueries({ queryKey: QUERY_KEYS.logEntries(projectId) })
    qc.invalidateQueries({ queryKey: QUERY_KEYS.team(projectId) })
    qc.invalidateQueries({ queryKey: QUERY_KEYS.events(projectId) })
  }
}

export function useSetCrew() {
  const invalidate = useLogbookInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (input: db.CrewInput) => db.setCrew(projectId, input),
    onSuccess: invalidate,
  })
}

export function useRecordLogDay() {
  const invalidate = useLogbookInvalidation()
  const projectId = useProjectId()
  const { user } = useAuth()
  return useMutation({
    networkMode: 'always',
    mutationFn: (input: db.LogDayInput) =>
      sendOrQueue<LogDay>({
        kind: 'log_day',
        projectId,
        userEmail: user?.email ?? '',
        clientId: db.newClientId(),
        payload: input as unknown as Record<string, unknown>,
        summary: `day ${input.date}: ${input.status.replace('_', ' ').toLowerCase()}`,
        replaceKey: `log_day:${projectId}:${input.date}`,
      }),
    onSuccess: invalidate,
  })
}

// Logbook writes go through sendOrQueue: sent at once with signal, kept on
// the device and sent later without (offline mode, migration 038). They run
// whether or not the browser thinks it is online (networkMode 'always'), so
// a write is never parked in memory where closing the app would lose it.

export function useAddLogEntry() {
  const invalidate = useLogbookInvalidation()
  const projectId = useProjectId()
  const { user } = useAuth()
  return useMutation({
    networkMode: 'always',
    mutationFn: (input: Parameters<typeof db.addLogEntry>[1]) => {
      const clientId = input.clientId ?? db.newClientId()
      return sendOrQueue<LogEntry>({
        kind: 'log_entry',
        projectId,
        userEmail: user?.email ?? '',
        clientId,
        payload: { ...input, clientId },
        summary: `${input.kind.toLowerCase()}: ${input.body.slice(0, 80)}`,
      })
    },
    onSuccess: invalidate,
  })
}

export function useVoidLogEntry() {
  const invalidate = useLogbookInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (v: { id: string; reason: string }) => db.voidLogEntry(projectId, v.id, v.reason),
    onSuccess: invalidate,
  })
}

export function useRaiseNcrFromEntry() {
  const invalidate = useLogbookInvalidation()
  const qc = useQueryClient()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (input: Parameters<typeof db.raiseNcrFromEntry>[1]) => db.raiseNcrFromEntry(projectId, input),
    onSuccess: () => {
      invalidate()
      qc.invalidateQueries({ queryKey: QUERY_KEYS.defects(projectId) })
      qc.invalidateQueries({ queryKey: QUERY_KEYS.partLinks(projectId) })
    },
  })
}

/** The month's rest records the caller may read (own, or all for the captain). */
export const useRestRecords = (year: number, month: number) => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: [...QUERY_KEYS.rest(projectId), 'records', year, month],
    queryFn: () => db.fetchRestRecords(projectId, year, month),
    enabled: !!projectId,
  })
}

/** Counts of crew aboard, recorded and in breach for a month. */
export const useRestSummary = (year: number, month: number) => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: [...QUERY_KEYS.rest(projectId), 'summary', year, month],
    queryFn: () => db.fetchRestSummary(projectId, year, month),
    enabled: !!projectId,
  })
}

export function useRecordRest() {
  const qc = useQueryClient()
  const projectId = useProjectId()
  const { user } = useAuth()
  return useMutation({
    networkMode: 'always',
    mutationFn: (input: Parameters<typeof db.recordRest>[1]) =>
      sendOrQueue<RestRecord>({
        kind: 'rest',
        projectId,
        userEmail: user?.email ?? '',
        clientId: db.newClientId(),
        payload: input as unknown as Record<string, unknown>,
        summary: `hours of rest ${input.year}-${String(input.month).padStart(2, '0')}`,
        replaceKey: `rest:${projectId}:${input.crewId}:${input.year}-${input.month}`,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEYS.rest(projectId) })
      qc.invalidateQueries({ queryKey: QUERY_KEYS.events(projectId) })
    },
  })
}

// ─── Maintenance (migration 036) ──────────────────────────────────────────────

/** What each service interval on this vessel needs next. */
export const useServiceDue = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: [...QUERY_KEYS.maintenance(projectId), 'due'],
    queryFn: () => db.fetchServiceDue(projectId),
    enabled: !!projectId,
  })
}

/** Readings, intervals and services of the project's vessel. */
export const useMaintenanceRecord = () => {
  const projectId = useProjectId()
  const { data: project } = useProject()
  const vesselId = project?.vessel_id ?? null
  return useQuery({
    queryKey: [...QUERY_KEYS.maintenance(projectId), 'record', vesselId],
    queryFn: async () => {
      const [readings, intervals, services] = await Promise.all([
        db.fetchReadings(vesselId!),
        db.fetchServiceIntervals(vesselId!),
        db.fetchServiceRecords(vesselId!),
      ])
      return { readings, intervals, services }
    },
    enabled: !!projectId && !!vesselId,
  })
}

function useMaintenanceInvalidation() {
  const qc = useQueryClient()
  const projectId = useProjectId()
  return () => {
    qc.invalidateQueries({ queryKey: QUERY_KEYS.maintenance(projectId) })
    // Readings and services are written into the log too.
    qc.invalidateQueries({ queryKey: QUERY_KEYS.logEntries(projectId) })
    qc.invalidateQueries({ queryKey: QUERY_KEYS.events(projectId) })
  }
}

export function useRecordReading() {
  const invalidate = useMaintenanceInvalidation()
  const projectId = useProjectId()
  const { user } = useAuth()
  return useMutation({
    networkMode: 'always',
    mutationFn: (input: db.ReadingInput) => {
      const clientId = input.clientId ?? db.newClientId()
      return sendOrQueue<PartReading>({
        kind: 'reading',
        projectId,
        userEmail: user?.email ?? '',
        clientId,
        payload: { ...input, clientId } as unknown as Record<string, unknown>,
        summary: `reading: ${input.value} ${input.unit ?? (input.kind === 'FUEL_LEVEL' ? 'L' : 'h')}`,
      })
    },
    onSuccess: invalidate,
  })
}

export function useVoidReading() {
  const invalidate = useMaintenanceInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (v: { id: string; reason: string }) => db.voidReading(projectId, v.id, v.reason),
    onSuccess: invalidate,
  })
}

export function useSetServiceInterval() {
  const invalidate = useMaintenanceInvalidation()
  const projectId = useProjectId()
  return useMutation({ mutationFn: (input: db.ServiceIntervalInput) => db.setServiceInterval(projectId, input), onSuccess: invalidate })
}

export function useRetireServiceInterval() {
  const invalidate = useMaintenanceInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (v: { id: string; reason: string }) => db.retireServiceInterval(projectId, v.id, v.reason),
    onSuccess: invalidate,
  })
}

export function useRecordService() {
  const invalidate = useMaintenanceInvalidation()
  const projectId = useProjectId()
  const { user } = useAuth()
  return useMutation({
    networkMode: 'always',
    mutationFn: (input: db.ServiceInput) => {
      const clientId = input.clientId ?? db.newClientId()
      return sendOrQueue<ServiceRecord>({
        kind: 'service',
        projectId,
        userEmail: user?.email ?? '',
        clientId,
        payload: { ...input, clientId } as unknown as Record<string, unknown>,
        summary: `maintenance done ${input.doneOn ?? 'today'}${input.note ? `: ${input.note.slice(0, 60)}` : ''}`,
      })
    },
    onSuccess: invalidate,
  })
}

export function useVoidServiceRecord() {
  const invalidate = useMaintenanceInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (v: { id: string; reason: string }) => db.voidServiceRecord(projectId, v.id, v.reason),
    onSuccess: invalidate,
  })
}

// ─── Certificates, sea time, yard days (migration 037) ────────────────────────

export const useCrewCertificates = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: QUERY_KEYS.crewCertificates(projectId),
    queryFn: () => db.fetchCrewCertificates(projectId),
    enabled: !!projectId,
  })
}

export const useSeaTime = (from?: string, to?: string) => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: [...QUERY_KEYS.seaTime(projectId), from ?? null, to ?? null],
    queryFn: () => db.fetchSeaTime(projectId, from, to),
    enabled: !!projectId,
  })
}

export const useYardDays = (enabled = true) => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: QUERY_KEYS.yardDays(projectId),
    queryFn: () => db.fetchYardDays(projectId),
    enabled: !!projectId && enabled,
  })
}

function useCertificateInvalidation() {
  const qc = useQueryClient()
  const projectId = useProjectId()
  return () => {
    qc.invalidateQueries({ queryKey: QUERY_KEYS.crewCertificates(projectId) })
    qc.invalidateQueries({ queryKey: QUERY_KEYS.events(projectId) })
  }
}

export function useSetCrewCertificate() {
  const invalidate = useCertificateInvalidation()
  const projectId = useProjectId()
  return useMutation({ mutationFn: (input: db.CertificateInput) => db.setCrewCertificate(projectId, input), onSuccess: invalidate })
}

export function useRetireCrewCertificate() {
  const invalidate = useCertificateInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (v: { id: string; reason: string }) => db.retireCrewCertificate(projectId, v.id, v.reason),
    onSuccess: invalidate,
  })
}

// ─── Oil Record Book, Part I (migration 039) ──────────────────────────────────

export const useOrbEntries = () => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: QUERY_KEYS.orb(projectId),
    queryFn: () => db.fetchOrbEntries(projectId),
    enabled: !!projectId,
  })
}

function useOrbInvalidation() {
  const qc = useQueryClient()
  const projectId = useProjectId()
  return () => {
    qc.invalidateQueries({ queryKey: QUERY_KEYS.orb(projectId) })
    // A code G entry is written in the log too.
    qc.invalidateQueries({ queryKey: QUERY_KEYS.logEntries(projectId) })
    qc.invalidateQueries({ queryKey: QUERY_KEYS.events(projectId) })
  }
}

/** An entry is written in the engine room, often without signal: kept and sent later like the log. */
export function useAddOrbEntry() {
  const invalidate = useOrbInvalidation()
  const projectId = useProjectId()
  const { user } = useAuth()
  return useMutation({
    networkMode: 'always',
    mutationFn: (input: db.OrbInput) => {
      const clientId = input.clientId ?? db.newClientId()
      return sendOrQueue<OrbEntry>({
        kind: 'orb',
        projectId,
        userEmail: user?.email ?? '',
        clientId,
        payload: { ...input, clientId } as unknown as Record<string, unknown>,
        summary: `oil record book ${input.code}: ${input.lines.map((l) => l.text).join('; ').slice(0, 70)}`,
      })
    },
    onSuccess: invalidate,
  })
}

export function useStrikeOrbEntry() {
  const invalidate = useOrbInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (v: { id: string; reason: string }) => db.strikeOrbEntry(projectId, v.id, v.reason),
    onSuccess: invalidate,
  })
}

export function useMasterSignOrb() {
  const invalidate = useOrbInvalidation()
  const projectId = useProjectId()
  return useMutation({ mutationFn: () => db.masterSignOrb(projectId), onSuccess: invalidate })
}

// ─── Finance (migration 040) ──────────────────────────────────────────────────

/** Accounts, transactions, allocations, receipts and imports of the asset. */
export const useFinanceLedger = (enabled = true) => {
  const projectId = useProjectId()
  const { data: project } = useProject()
  return useQuery({
    queryKey: [...QUERY_KEYS.finance(projectId), 'ledger', project?.vessel_id ?? null],
    queryFn: () => db.fetchFinanceLedger(projectId, project?.vessel_id ?? null),
    enabled: !!projectId && project !== undefined && enabled,
  })
}

export const useFinanceSummary = (from: string, to: string, enabled = true) => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: [...QUERY_KEYS.finance(projectId), 'summary', from, to],
    queryFn: () => db.fetchFinanceSummary(projectId, from, to),
    enabled: !!projectId && enabled,
  })
}

export const useFinanceByObject = (enabled = true) => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: [...QUERY_KEYS.finance(projectId), 'by-object'],
    queryFn: () => db.fetchFinanceByObject(projectId),
    enabled: !!projectId && enabled,
  })
}

function useFinanceInvalidation() {
  const qc = useQueryClient()
  const projectId = useProjectId()
  return () => qc.invalidateQueries({ queryKey: QUERY_KEYS.finance(projectId) })
}

export function useCreateFinanceAccount() {
  const invalidate = useFinanceInvalidation()
  const projectId = useProjectId()
  return useMutation({ mutationFn: (input: Parameters<typeof db.createFinanceAccount>[1]) => db.createFinanceAccount(projectId, input), onSuccess: invalidate })
}

export function useImportTransactions() {
  const invalidate = useFinanceInvalidation()
  const projectId = useProjectId()
  return useMutation({ mutationFn: (input: Parameters<typeof db.importTransactions>[1]) => db.importTransactions(projectId, input), onSuccess: invalidate })
}

export function useAllocateTransaction() {
  const invalidate = useFinanceInvalidation()
  const projectId = useProjectId()
  return useMutation({ mutationFn: (input: db.AllocationInput) => db.allocateTransaction(projectId, input), onSuccess: invalidate })
}

export function useRemoveAllocation() {
  const invalidate = useFinanceInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (v: { id: string; reason: string }) => db.removeAllocation(projectId, v.id, v.reason),
    onSuccess: invalidate,
  })
}

// ─── Payment stages (migration 042) ───────────────────────────────────────────

export const usePaymentStatus = (enabled = true) => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: [...QUERY_KEYS.finance(projectId), 'payments'],
    queryFn: () => db.fetchPaymentStatus(projectId),
    enabled: !!projectId && enabled,
  })
}

/** Every payment action, one hook: they all refresh the same finance data. */
export function usePaymentAction() {
  const invalidate = useFinanceInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (run: (projectId: string) => Promise<unknown>) => run(projectId),
    onSuccess: invalidate,
  })
}

// ─── Aircraft tech log (migration 045) ────────────────────────────────────────

export const useFlights = () => {
  const { data: project } = useProject()
  const vesselId = project?.vessel_id ?? null
  return useQuery({
    queryKey: ['flights', vesselId],
    queryFn: () => db.fetchFlights(vesselId!),
    enabled: !!vesselId,
  })
}

export const useAircraftTotals = (enabled = true) => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: ['flights', 'totals', projectId],
    queryFn: () => db.fetchAircraftTotals(projectId),
    enabled: !!projectId && enabled,
  })
}

function useFlightInvalidation() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['flights'] })
    // Each flight moves the airframe's hours, so what is due moves too.
    qc.invalidateQueries({ queryKey: ['maintenance'] })
  }
}

export function useRecordFlight() {
  const projectId = useProjectId()
  const invalidate = useFlightInvalidation()
  return useMutation({ mutationFn: (input: db.FlightInput) => db.recordFlight(projectId, input), onSuccess: invalidate })
}

export function useVoidFlight() {
  const projectId = useProjectId()
  const invalidate = useFlightInvalidation()
  return useMutation({ mutationFn: (v: { id: string; reason: string }) => db.voidFlight(projectId, v.id, v.reason), onSuccess: invalidate })
}

export function useOpenTechLog() {
  const qc = useQueryClient()
  const { setActiveProjectId } = useActiveProject()
  return useMutation({
    mutationFn: (fromProjectId: string) => db.openTechLog(fromProjectId),
    onSuccess: (project) => {
      qc.invalidateQueries({ queryKey: ['my-projects'] })
      setActiveProjectId(project.id)
    },
  })
}

// ─── Part orders and document revisions (migration 050) ─────────────────────

export const usePartOrders = (partId?: string) => {
  const projectId = useProjectId()
  return useQuery({
    queryKey: ['part-orders', projectId, partId ?? 'all'],
    queryFn: () => db.fetchPartOrders(projectId, partId),
    enabled: !!projectId,
  })
}

function usePartOrderInvalidation() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['part-orders'] })
    qc.invalidateQueries({ queryKey: ['events'] })
  }
}

export function useRecordPartOrder() {
  const invalidate = usePartOrderInvalidation()
  const projectId = useProjectId()
  return useMutation({
    mutationFn: (input: Parameters<typeof db.recordPartOrder>[1]) => db.recordPartOrder(projectId, input),
    onSuccess: invalidate,
  })
}

export function useUpdatePartOrder() {
  const invalidate = usePartOrderInvalidation()
  return useMutation({ mutationFn: db.updatePartOrder, onSuccess: invalidate })
}

export function useUploadDocumentRevision() {
  const invalidate = useCascadeInvalidation()
  return useMutation({
    mutationFn: (v: { doc: Parameters<typeof db.uploadDocumentRevision>[0]; file: File; note: string | null }) =>
      db.uploadDocumentRevision(v.doc, v.file, v.note),
    onSuccess: invalidate,
  })
}
