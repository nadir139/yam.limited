import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowUpRight, Loader2, Send, Sparkles, Square, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useProjectId } from '@/lib/query-hooks'
import { CascadeChain, LinkedText } from './AgentReply'
import { MAX_PROMPT_CHARS, prettyTool, type ObjectRef } from './thread'
import { pageContext } from './page-context'
import ChatObjectPanel from '@/pages/agent/ChatObjectPanel'
import { useAgentThread } from './useAgentThread'
import { AttachButton, AttachmentChips, DropOverlay, TurnAttachments, useAttachmentDrop } from './Attachments'
import { noticesOf, useAgentNotes } from './notes'
import NoteProposals from './NoteProposals'

// The agent beside every page. Loaded lazily the first time the dock opens,
// so the shell stays light for people who never ask.

export default function AgentDockPanel({
  initialPrompt,
  onClose,
}: {
  /** Asked as soon as the panel opens (a brief's follow-up, a page button). */
  initialPrompt?: string
  onClose: () => void
}) {
  const projectId = useProjectId()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const page = pageContext(pathname)
  const { turns, busy, uploading, progress, ask, stop, clear } = useAgentThread(projectId)
  const drop = useAttachmentDrop()
  const notices = noticesOf(useAgentNotes(projectId).data).slice(0, 4)
  const [prompt, setPrompt] = useState('')
  const endRef = useRef<HTMLDivElement>(null)
  const askedInitial = useRef<string | undefined>()

  useEffect(() => {
    if (initialPrompt && askedInitial.current !== initialPrompt) {
      askedInitial.current = initialPrompt
      void ask(initialPrompt, page.context)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [turns.length, busy, progress.length])

  // Records opened from the conversation, inline under the reply or notice
  // they were tapped in (as in the full console). Navigating to the record's
  // page instead left it hidden behind the dock on a phone, so a tap seemed to
  // do nothing. Each panel has its own "open the full record" button.
  const [open, setOpen] = useState<Record<string, Array<{ number: string; ref: ObjectRef }>>>({})
  const [openFor, setOpenFor] = useState(projectId)
  if (openFor !== projectId) {
    setOpenFor(projectId)
    setOpen({})
  }
  const toggle = (key: string) => (number: string, target: ObjectRef) =>
    setOpen((prev) => {
      const list = prev[key] ?? []
      return {
        ...prev,
        [key]: list.some((o) => o.number === number)
          ? list.filter((o) => o.number !== number)
          : [...list, { number, ref: { type: target.type, id: target.id, label: target.label } }],
      }
    })
  const openNumbers = (key: string) => (open[key] ?? []).map((o) => o.number)
  const panels = (key: string) =>
    (open[key] ?? []).map((o) => (
      <div key={o.number} className="-mx-1 mt-2">
        <ChatObjectPanel
          number={o.number}
          objectType={o.ref.type}
          objectId={o.ref.id}
          onClose={() => toggle(key)(o.number, o.ref)}
          onOpenFull={onClose}
        />
      </div>
    ))

  const send = (text: string) => {
    if ((!text.trim() && !drop.files.length) || busy) return
    const files = drop.files
    setPrompt('')
    drop.clear()
    void ask(text, page.context, files)
  }

  const tooLong = prompt.trim().length > MAX_PROMPT_CHARS
  const muted = { color: 'hsl(var(--muted-foreground))' }

  return (
    <div className="relative flex h-full min-h-0 flex-col" {...drop.dropProps}>
      <DropOverlay show={drop.dragging} />
      {/* Header: who, and where it thinks you are */}
      <div className="flex items-center gap-3 border-b py-3 pl-4 pr-12">
        <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-accent/15">
          <Sparkles size={16} className="text-accent" />
          <span className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-background ${busy ? 'animate-pulse bg-amber-500' : 'bg-emerald-500'}`} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight">YAM agent</p>
          <p className="truncate text-[11px] leading-tight" style={muted}>
            {busy ? 'Working in the record…' : page.label}
          </p>
        </div>
        {turns.length > 0 && (
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { clear(); setOpen({}) }} title="Clear the conversation">
            <Trash2 size={14} />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          title="Open the full console"
          onClick={() => {
            onClose()
            navigate('/app/agent')
          }}
        >
          <ArrowUpRight size={15} />
        </Button>
      </div>

      {/* Conversation */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 text-sm">
        {/* What it noticed on its own, before anyone asked */}
        {turns.length === 0 && !busy && notices.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider" style={muted}>
              Noticed
            </p>
            {notices.map((n) => (
              <div key={n.id} className="rounded-lg border bg-muted/30 p-3">
                <div className="mb-1 flex items-baseline justify-between gap-2">
                  <p className="text-[13px] font-semibold leading-snug">{n.title}</p>
                  <span className="flex-shrink-0 text-[10px]" style={muted}>
                    {new Date(n.created_at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <div className="text-[13px] leading-relaxed" style={muted}>
                  <LinkedText text={n.body} index={n.refs} openNumbers={openNumbers(`n:${n.id}`)} onToggle={toggle(`n:${n.id}`)} />
                </div>
                {panels(`n:${n.id}`)}
                <NoteProposals noteId={n.id} projectId={n.project_id} proposals={n.proposals} onNavigate={onClose} />
                {n.suggestion && (
                  <button
                    type="button"
                    onClick={() => send(n.suggestion!)}
                    className="mt-2 rounded-full border px-2.5 py-1 text-left text-[11px] transition-colors hover:border-accent/50 hover:bg-accent/5"
                  >
                    {n.suggestion}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {turns.length === 0 && !busy && (
          <div className="space-y-3">
            <p style={muted}>
              I read and write the same record you do. Ask about {page.label.replace(/^On /, '')}, or tell me what to record.
            </p>
            <div className="flex flex-col items-start gap-2">
              {page.suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className="rounded-full border px-3 py-1.5 text-left text-xs transition-colors hover:border-accent/50 hover:bg-accent/5"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {turns.map((t, i) =>
          t.role === 'user' ? (
            <div key={i} className="ml-8 rounded-lg bg-muted px-3 py-2">
              {t.text}
              <TurnAttachments names={t.attachments} />
            </div>
          ) : (
            <div key={i} className={t.isError ? 'flex gap-2 text-destructive' : ''}>
              {t.isError && <AlertCircle size={14} className="mt-0.5 flex-shrink-0" />}
              <div className="min-w-0 space-y-1 leading-relaxed">
                {t.changed && t.changed.length > 0 && (
                  <CascadeChain changed={t.changed} openNumbers={openNumbers(`t:${i}`)} onToggle={toggle(`t:${i}`)} />
                )}
                <LinkedText text={t.text} index={t.index} openNumbers={openNumbers(`t:${i}`)} onToggle={toggle(`t:${i}`)} />
                {panels(`t:${i}`)}
              </div>
            </div>
          ),
        )}

        {/* Live: what it is reading or writing right now */}
        {busy && (
          <div className="space-y-1.5 rounded-lg border border-dashed px-3 py-2 text-xs" style={muted}>
            <div className="flex items-center gap-2">
              <Loader2 size={12} className="animate-spin" />
              {progress.length === 0 ? 'Reading the world model…' : `${progress.length} step${progress.length === 1 ? '' : 's'}`}
            </div>
            {progress.slice(-4).map((p, i) => (
              <div key={i} className={`truncate pl-5 ${p.tool.startsWith('action_') ? 'text-accent' : ''}`}>
                {p.tool.startsWith('action_') ? 'Recording · ' : 'Reading · '}
                {prettyTool(p)}
              </div>
            ))}
          </div>
        )}

        {/* Once the thread has started, the page's suggestions stay one tap away */}
        {turns.length > 0 && !busy && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {page.suggestions.slice(0, 2).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => send(s)}
                className="rounded-full border px-2.5 py-1 text-[11px] transition-colors hover:border-accent/50"
                style={muted}
              >
                {s}
              </button>
            ))}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Input */}
      <div className="border-t p-3">
        {drop.files.length > 0 && (
          <div className="mb-2">
            <AttachmentChips files={drop.files} onRemove={drop.remove} />
          </div>
        )}
        <div className="flex items-end gap-2">
          {drop.enabled && <AttachButton onFiles={drop.add} disabled={busy} />}
          <Textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send(prompt)
              }
            }}
            onPaste={drop.onPaste}
            placeholder={uploading ? 'Uploading files…' : busy ? 'Working…' : drop.enabled ? 'Ask, record, or drop files' : 'Ask, or tell it what to record'}
            rows={1}
            className="max-h-32 min-h-[40px] resize-none text-sm"
            autoFocus
          />
          {busy ? (
            <Button size="icon" variant="outline" onClick={stop} title="Stop">
              <Square size={14} />
            </Button>
          ) : (
            <Button size="icon" onClick={() => send(prompt)} disabled={(!prompt.trim() && !drop.files.length) || tooLong} title="Send">
              <Send size={14} />
            </Button>
          )}
        </div>
        {tooLong && <p className="mt-1 text-[11px] text-destructive">Keep it under {MAX_PROMPT_CHARS} characters.</p>}
        {drop.notice && <p className="mt-1 text-[11px] text-destructive">{drop.notice}</p>}
      </div>
    </div>
  )
}
