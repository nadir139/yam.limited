import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { callAgent, type AgentStep } from '@/lib/agent-client'
import { uploadAttachments, type UploadedAttachment } from '@/lib/agent-attachments'
import {
  ATTACHMENTS_ONLY_PROMPT,
  CONTINUE_PROMPT,
  HISTORY_TURNS,
  INVALIDATE_ON_CHANGE,
  MAX_CONTINUES,
  MAX_PROMPT_CHARS,
  historyText,
  loadTurns,
  storageKey,
  type Turn,
} from './thread'

// The dock's conversation. It reads and writes the same sessionStorage thread
// as the full console (/app/agent), so there is one agent per project, not
// two: a question asked in the dock is there when you open the console.
//

export function useAgentThread(projectId: string) {
  const [turns, setTurns] = useState<Turn[]>(() => loadTurns(projectId))
  const [turnsFor, setTurnsFor] = useState(projectId)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<AgentStep[]>([])
  /** True while dropped files are being uploaded, before the agent is asked. */
  const [uploading, setUploading] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const qc = useQueryClient()

  // Another project: its own thread.
  if (turnsFor !== projectId) {
    setTurnsFor(projectId)
    setTurns(loadTurns(projectId))
  }

  /** Re-read the stored thread (the console may have added to it). */
  const reload = useCallback(() => setTurns(loadTurns(projectId)), [projectId])

  useEffect(() => () => abortRef.current?.abort(), [])

  useEffect(() => {
    if (!turnsFor) return
    try {
      sessionStorage.setItem(storageKey(turnsFor), JSON.stringify(turns))
    } catch {
      // A full storage quota must not take down the conversation.
    }
  }, [turns, turnsFor])

  const stop = () => abortRef.current?.abort()

  const clear = () => {
    setTurns([])
    try {
      sessionStorage.removeItem(storageKey(projectId))
    } catch {
      // Storage unavailable; the in-memory thread is already cleared.
    }
  }

  /**
   * Sends a question, with any dropped files. Returns false when nothing was
   * sent, so the caller keeps the files in the composer.
   */
  const ask = async (question: string, context?: string, files: File[] = []): Promise<boolean> => {
    const text = question.trim() || (files.length ? ATTACHMENTS_ONLY_PROMPT : '')
    if (!text || busy || !projectId || text.length > MAX_PROMPT_CHARS) return false

    // The thread as this request sees it; React state lags a render behind,
    // and a continuation must replay the round that just finished.
    const sent: Turn[] = turns.filter((t) => !t.isError)

    const names = files.map((f) => f.name)
    setTurns((t) => [...t, { role: 'user', text, ...(names.length ? { attachments: names } : {}) }])
    setBusy(true)
    setProgress([])
    const controller = new AbortController()
    abortRef.current = controller

    try {
      // Upload first: the agent can only file what is already in Storage.
      let pending: UploadedAttachment[] = []
      if (files.length) {
        setUploading(true)
        try {
          pending = await uploadAttachments(projectId, files)
        } finally {
          setUploading(false)
        }
        if (controller.signal.aborted) {
          throw new Error('Stopped before the agent was asked. The files were not sent.')
        }
      }

      let prompt = text
      for (let round = 0; ; round++) {
        const data = await callAgent({
          prompt,
          history: sent.slice(-HISTORY_TURNS).map((t) => ({ role: t.role, text: historyText(t) })),
          projectId,
          // The page context belongs to the user's own question only.
          context: round === 0 ? context : undefined,
          // Files not yet filed go with every round, so a continuation can file them.
          attachments: pending,
          lastRound: round >= MAX_CONTINUES,
          signal: controller.signal,
          onStep: (step) => setProgress((p) => [...p, step]),
        })
        if (controller.signal.aborted) return true
        const filed = new Set(data.filed ?? [])
        pending = pending.filter((a) => !filed.has(a.path))
        const unsorted = data.unsorted?.length
          ? `\n\nFiled against the project, unsorted: ${data.unsorted.join(', ')}.`
          : ''
        const reply: Turn = {
          role: 'agent',
          text: (data.error ?? data.reply ?? '(no reply)') + unsorted,
          trace: data.trace,
          index: data.index,
          changed: data.changed,
          isError: Boolean(data.error),
        }
        setTurns((t) => [...t, reply])
        const wrote = data.trace?.some((s) => s.tool.startsWith('action_') && s.ok)
        if (data.changed?.length || wrote || filed.size) {
          for (const key of INVALIDATE_ON_CHANGE) qc.invalidateQueries({ queryKey: [key] })
        }

        // Out of time with work left: go on, but only while rounds make progress,
        // so a request that cannot fit in one round does not loop.
        if (!data.incomplete || !data.changed?.length || round >= MAX_CONTINUES) break
        sent.push({ role: 'user', text: prompt, ...(round === 0 && names.length ? { attachments: names } : {}) }, reply)
        prompt = CONTINUE_PROMPT
        setTurns((t) => [...t, { role: 'user', text: prompt }])
        setProgress([])
      }
    } catch (err) {
      // Something may have been written before the failure; refetch so lists
      // show it rather than inviting a duplicate.
      for (const key of INVALIDATE_ON_CHANGE) qc.invalidateQueries({ queryKey: [key] })
      setTurns((t) => [
        ...t,
        { role: 'agent', text: err instanceof Error ? err.message : 'Could not reach the agent.', isError: true },
      ])
    } finally {
      if (abortRef.current === controller) abortRef.current = null
      setBusy(false)
      setProgress([])
    }
    return true
  }

  return { turns, busy, uploading, progress, ask, stop, clear, reload }
}
