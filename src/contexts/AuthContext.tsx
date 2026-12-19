import { createContext, useContext, useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import type { AuthUser } from '@/lib/types'
import { forgetPersistedQueries } from '@/lib/query-cache-store'

interface AuthContextType {
  user: AuthUser | null
  isLoading: boolean
  login: (email: string) => Promise<{ error?: string }>
  /** Signs in with the code from the sign-in email (see verifyCode below). */
  verifyCode: (email: string, code: string) => Promise<{ error?: string }>
  /** Signs in with email and password (see loginWithPassword below). */
  loginWithPassword: (email: string, password: string) => Promise<{ error?: string }>
  /** Sets or changes the signed-in person's password. */
  setPassword: (password: string) => Promise<{ error?: string }>
  logout: () => Promise<void>
}

// The role is NOT stored here, and no longer resolved here either.
//
// It used to be chosen at sign-in and kept in localStorage under
// `yam_role_<email>` — a display preference anyone could edit from the browser
// console, read by nothing server-side. Migration 012 made it real, resolved
// from project_members by the verified JWT email.
//
// Since the app went multi-project it cannot live on the user at all: the same
// person can be OWNERS_REP on one project and a member of nothing on another,
// so "their role" is not a property of them. `useMyRole()` asks about the
// active project. What is resolved here is only a display name.
const resolveDisplayName = async (email: string): Promise<string> => {
  const { data } = await supabase
    .from('project_members')
    .select('name')
    .ilike('email', email)
    .limit(1)
    .maybeSingle()
  return data?.name ?? email.split('@')[0] ?? 'User'
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isLoading: true,
  login: async () => ({}),
  verifyCode: async () => ({}),
  loginWithPassword: async () => ({}),
  setPassword: async () => ({}),
  logout: async () => {},
})

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setIsLoading(false)
      return
    }

    // The listener must stay synchronous.
    //
    // supabase-js runs this callback while it holds its auth lock, and awaits
    // it. The callback used to `await resolveDisplayName()` — a query, which
    // asks for the session, which waits for the lock this callback is holding.
    // When that happened on a token refresh the lock was never released, and
    // from then on every call that needs a token queued behind it forever. The
    // visible symptom was the agent stuck on "Reading the world model…" with no
    // request ever reaching the network: functions.invoke() waits for a token
    // before it sends anything.
    //
    // So: set the user from the session at once, and resolve the display name
    // outside the lock (setTimeout 0, as the supabase-js docs prescribe).
    // INITIAL_SESSION replaces the separate getSession() call that used to
    // race this listener and run the same name lookup a second time.
    let cancelled = false
    let resolvedFor: string | null = null

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const authUser = session?.user
      if (!authUser) {
        resolvedFor = null
        setUser(null)
        setIsLoading(false)
        return
      }

      const email = authUser.email ?? ''
      setUser((prev) =>
        prev?.id === authUser.id
          ? prev
          : {
              id: authUser.id,
              email,
              name: email.split('@')[0] || 'User',
              isDemo: authUser.app_metadata?.yam_demo === true,
            },
      )
      setIsLoading(false)

      // A token refresh is the same person: no need to look their name up again.
      if (resolvedFor === authUser.id) return
      resolvedFor = authUser.id
      setTimeout(() => {
        resolveDisplayName(email)
          .then((name) => {
            if (cancelled) return
            setUser((prev) => (prev?.id === authUser.id ? { ...prev, name } : prev))
          })
          .catch((err) => console.error('Failed to resolve display name', err))
      }, 0)
    })

    return () => {
      cancelled = true
      subscription.unsubscribe()
    }
  }, [])

  const login = async (email: string): Promise<{ error?: string }> => {
    if (!isSupabaseConfigured) {
      return { error: 'Sign-in is unavailable: this build has no Supabase credentials.' }
    }
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    })
    if (error) return { error: error.message }
    return {}
  }

  // The code in the sign-in email, typed into this app.
  //
  // An app saved to the iPhone home screen keeps its own storage, apart from
  // Safari's, and a link in an email always opens in Safari. So the magic
  // link signed in Safari, never the home-screen app. The same email carries
  // a one-time code (the Magic Link template must include {{ .Token }});
  // typing it here signs in whichever app or browser it is typed into.
  const verifyCode = async (email: string, code: string): Promise<{ error?: string }> => {
    if (!isSupabaseConfigured) {
      return { error: 'Sign-in is unavailable: this build has no Supabase credentials.' }
    }
    const token = code.replace(/\s+/g, '')
    if (!/^\d{6,10}$/.test(token)) return { error: 'The code is the 6 to 10 digits in the email.' }
    // 'email' covers the sign-in code and, for someone signing in for the
    // first time, the sign-up confirmation code.
    const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' })
    if (error) {
      return {
        error: /expired|invalid/i.test(error.message)
          ? 'That code is wrong or has expired. Codes work once, for an hour: ask for a new email.'
          : error.message,
      }
    }
    return {}
  }

  // Email and password: the way into the iPhone home-screen app until the
  // sign-in email can carry a code (that needs custom SMTP, §71). Optional:
  // a password exists only for someone who set one while signed in.
  const loginWithPassword = async (email: string, password: string): Promise<{ error?: string }> => {
    if (!isSupabaseConfigured) {
      return { error: 'Sign-in is unavailable: this build has no Supabase credentials.' }
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      return {
        error: /invalid login credentials/i.test(error.message)
          ? 'Wrong email or password. No password yet? Sign in with the email link in Safari or on a computer, then set one there.'
          : error.message,
      }
    }
    return {}
  }

  const setPassword = async (password: string): Promise<{ error?: string }> => {
    if (user?.isDemo) return { error: 'The demo account cannot have a password.' }
    if (password.length < 8) return { error: 'Use at least 8 characters.' }
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      return {
        error: /reauthenticat|recent/i.test(error.message)
          ? 'For safety, sign out and back in with the email link, then set the password straight away.'
          : error.message,
      }
    }
    return {}
  }

  const logout = async () => {
    const leaving = user?.id
    try {
      await supabase.auth.signOut()
    } finally {
      setUser(null)
      // What was kept on this device for reading offline goes too. Writes
      // still waiting in the outbox stay: they are this person's record and
      // are sent when they sign in here again.
      if (leaving) forgetPersistedQueries(leaving).catch(() => undefined)
      // Everything cached was read as the person leaving. In a shared browser
      // the next person to sign in would otherwise see it until it refetched.
      queryClient.clear()
      try {
        for (const key of Object.keys(sessionStorage)) {
          if (key.startsWith('yam.agent.')) sessionStorage.removeItem(key)
        }
      } catch {
        // Storage unavailable: nothing was persisted there either.
      }
    }
  }

  return (
    <AuthContext.Provider value={{ user, isLoading, login, verifyCode, loginWithPassword, setPassword, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
