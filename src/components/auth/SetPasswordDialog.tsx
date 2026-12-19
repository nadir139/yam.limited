import React, { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useAuth } from '@/contexts/AuthContext'

// Setting a password, for signing in to the app saved on an iPhone home
// screen. That app keeps its own storage apart from Safari's, and the email
// link always opens Safari, so it cannot be signed in by link (§71, §72).

export default function SetPasswordDialog({
  trigger,
}: {
  /** What opens the dialog; given the open function. */
  trigger: (open: () => void) => React.ReactNode
}) {
  const { user, setPassword } = useAuth()
  const [open, setOpen] = useState(false)
  const [password, setPw] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // The shared demo account cannot have one.
  if (!user || user.isDemo) return null

  const close = () => {
    setOpen(false)
    setPw('')
    setConfirm('')
    setError(null)
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password !== confirm) return setError('The two passwords are not the same.')
    setSaving(true)
    setError(null)
    const r = await setPassword(password)
    setSaving(false)
    if (r.error) return setError(r.error)
    toast.success('Password set. Use it to sign in to the app on your home screen.')
    close()
  }

  return (
    <>
      {trigger(() => setOpen(true))}
      <Dialog open={open} onOpenChange={(v) => (v ? setOpen(true) : close())}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound size={16} /> Set a password
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={submit} className="flex flex-col gap-3">
            <p className="text-sm" style={{ color: 'hsl(var(--muted-foreground))' }}>
              For the app saved on your phone's home screen: the email link opens Safari and cannot sign it
              in. Sign in there with <strong>{user.email}</strong> and this password. The email link keeps
              working everywhere else.
            </p>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="new-password">New password</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPw(e.target.value)}
                minLength={8}
                required
                autoFocus
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="confirm-password">Same again</Label>
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                minLength={8}
                required
              />
            </div>
            {error && (
              <p className="text-xs" style={{ color: 'hsl(var(--destructive))' }}>
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Set password'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
