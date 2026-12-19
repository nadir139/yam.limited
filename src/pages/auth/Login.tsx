import React, { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import Logo from '@/assets/logo.svg'
import '@/components/landing/landing.css'

const RESEND_SECONDS = 30

/**
 * True in an app saved to the home screen. On an iPhone such an app keeps its
 * own sign-in, apart from Safari's, so the emailed link (which opens Safari)
 * cannot sign it in. A password can (§72); so can the email's code once the
 * email carries one (custom SMTP, §71).
 */
const isHomeScreenApp = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true)

export default function Login() {
  const { login, verifyCode, loginWithPassword, user, isLoading } = useAuth()
  // Empty, not pre-filled. This is the public sign-in page: a default address
  // showed one person's email to every visitor, and sent them that person's
  // sign-in email if they pressed the button.
  const [email, setEmail] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resendCountdown, setResendCountdown] = useState(0)
  const [code, setCode] = useState('')
  const [isVerifying, setIsVerifying] = useState(false)
  const standalone = isHomeScreenApp()
  // The home-screen app starts on the password: the link cannot sign it in.
  const [mode, setMode] = useState<'link' | 'password'>(() => (isHomeScreenApp() ? 'password' : 'link'))
  const [password, setPassword] = useState('')

  // One timer, owned by an effect, so leaving the page cannot leave an
  // interval ticking on an unmounted component.
  useEffect(() => {
    if (resendCountdown <= 0) return
    const timer = setTimeout(() => setResendCountdown((n) => n - 1), 1000)
    return () => clearTimeout(timer)
  }, [resendCountdown])

  const send = async () => {
    setIsSubmitting(true)
    setError(null)
    const result = await login(email.trim())
    setIsSubmitting(false)
    if (result.error) {
      setError(result.error)
      return
    }
    setSent(true)
    setResendCountdown(RESEND_SECONDS)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    void send()
  }

  // Signing in with the code from the email. On success the auth listener
  // sets the user and the redirect below takes over.
  const handleCode = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsVerifying(true)
    setError(null)
    const result = await verifyCode(email.trim(), code)
    setIsVerifying(false)
    if (result.error) setError(result.error)
  }

  const handlePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setError(null)
    const result = await loginWithPassword(email.trim(), password)
    setIsSubmitting(false)
    if (result.error) setError(result.error)
  }

  const switchMode = (next: 'link' | 'password') => {
    setMode(next)
    setError(null)
    setSent(false)
    setCode('')
    setPassword('')
  }

  // Already signed in: the form has nothing to offer.
  if (!isLoading && user) return <Navigate to="/app/dashboard" replace />

  return (
    // The door between the public site and the app, so it wears the site's
    // look: drafting paper, a sheet with a title block, serif and mono.
    <div className="landing drafting flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm border rule bg-paper p-8 shadow-[0_20px_40px_-24px_hsl(var(--ink)/0.3)]">
        {/* Logo */}
        <a href="/" className="mb-8 flex items-center gap-3">
          <img src={Logo} alt="" className="h-10 w-auto dark:invert" />
          <span>
            <span className="serif block text-2xl font-semibold leading-none">YAM</span>
            <span className="label mt-1 block text-[10px]">Yacht Architectural Management</span>
          </span>
        </a>
        <p className="serif mb-6 text-xl font-semibold">Sign in to the record</p>

        {mode === 'password' ? (
          <form onSubmit={handlePassword} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pw-email">Email address</Label>
              <Input
                id="pw-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="username"
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pw">Password</Label>
              <Input
                id="pw"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
            {standalone && (
              <p className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>
                No password yet? Open yam.limited in Safari or on a computer, sign in with the email link,
                then choose <strong>Set password</strong> in the menu.
              </p>
            )}
            {error && (
              <p className="text-xs" style={{ color: 'hsl(var(--destructive))' }}>
                {error}
              </p>
            )}
            <Button type="submit" className="w-full mt-2" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in…' : 'Sign in'}
            </Button>
            <button
              type="button"
              className="text-xs underline"
              style={{ color: 'hsl(var(--muted-foreground))' }}
              onClick={() => switchMode('link')}
            >
              Email me a sign-in link instead
            </button>
          </form>
        ) : sent ? (
          <div className="flex flex-col gap-4 text-center">
            <div
              className="rounded-[var(--radius)] p-4"
              style={{ backgroundColor: 'hsl(var(--muted))' }}
            >
              <div className="text-sm font-semibold mb-1">Check your email</div>
              <div className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>
                {standalone ? (
                  <>
                    We sent an email to <strong>{email}</strong>. Its link opens Safari, which cannot sign in
                    this home-screen app: sign in there, set a password (menu → Set password), then come back
                    and use it here.
                  </>
                ) : (
                  <>
                    We sent an email to <strong>{email}</strong>. Click the link in it to sign in.
                  </>
                )}
              </div>
            </div>
            <form onSubmit={handleCode} className="flex flex-col gap-2 text-left">
              <Label htmlFor="code">Code, if the email shows one</Label>
              <Input
                id="code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9 ]*"
                maxLength={12}
                placeholder="123456"
                className="text-center font-mono text-lg tracking-[0.3em]"
              />
              <Button type="submit" className="w-full" disabled={isVerifying || code.replace(/\s+/g, '').length < 6}>
                {isVerifying ? 'Signing in…' : 'Sign in with code'}
              </Button>
            </form>
            {error && (
              <p className="text-xs" style={{ color: 'hsl(var(--destructive))' }}>
                {error}
              </p>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => void send()}
              disabled={resendCountdown > 0 || isSubmitting}
              className="w-full"
            >
              {resendCountdown > 0
                ? `Resend in ${resendCountdown}s`
                : isSubmitting
                ? 'Sending...'
                : 'Send a new email'}
            </Button>
            <button
              className="text-xs underline"
              style={{ color: 'hsl(var(--muted-foreground))' }}
              onClick={() => { setSent(false); setError(null); setCode('') }}
            >
              Use a different email
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                autoFocus
                required
              />
            </div>

            <p className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>
              Your role on the project decides what you can do, and it comes from
              the project team — not from this screen.
            </p>

            {error && (
              <p className="text-xs" style={{ color: 'hsl(var(--destructive))' }}>
                {error}
              </p>
            )}

            <Button type="submit" className="w-full mt-2" disabled={isSubmitting}>
              {isSubmitting ? 'Sending…' : 'Email me a sign-in link'}
            </Button>
            <button
              type="button"
              className="text-xs underline"
              style={{ color: 'hsl(var(--muted-foreground))' }}
              onClick={() => switchMode('password')}
            >
              Sign in with a password
            </button>
          </form>
        )}

        <p className="label mt-8 border-t rule pt-4 text-[10px]">
          Invite only · access comes from the project team
        </p>
      </div>
    </div>
  )
}
