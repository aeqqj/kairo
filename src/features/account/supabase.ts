import { createClient, type User } from '@supabase/supabase-js'
import type { SupabaseConfig } from '../../../shared/config/supabase'
import type { AuthClient, AuthUser } from './types'

function accountUser(user: User | undefined | null): AuthUser | null {
  return user?.email ? { id: user.id, email: user.email } : null
}

export function createSupabaseAuthClient({ url, publishableKey }: SupabaseConfig, origin: string): AuthClient {
  const { auth } = createClient(url, publishableKey, { auth: { flowType: 'pkce' } })
  // Recovery should never replace the regular browser session or grant access to run history.
  const { auth: recovery } = createClient(url, publishableKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
      storageKey: 'kairo-password-recovery',
    },
  })
  let verifiedRecoveryToken: string | null = null

  return {
    async getSession() {
      const { data, error } = await auth.getSession()
      if (error) throw error
      return accountUser(data.session?.user)
    },
    subscribeToSession(listener) {
      const { data } = auth.onAuthStateChange((_event, session) => listener(accountUser(session?.user)))
      return () => data.subscription.unsubscribe()
    },
    async getAccessToken() {
      const { data, error } = await auth.getSession()
      if (error) throw error
      return data.session?.access_token ?? null
    },
    async signIn({ email, password }) {
      const { data, error } = await auth.signInWithPassword({ email: email.trim(), password })
      if (error) throw error
      const user = accountUser(data.session?.user)
      if (!user) throw new Error('Unable to sign in.')
      return user
    },
    async signUp({ email, password }) {
      const { data, error } = await auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: new URL('/', origin).href },
      })
      if (error) throw error
      return accountUser(data.session?.user)
    },
    async signOut() {
      const { error } = await auth.signOut({ scope: 'local' })
      if (error) throw error
    },
    async requestPasswordReset({ email }) {
      const { error } = await recovery.resetPasswordForEmail(email.trim(), {
        redirectTo: new URL('/reset-password', origin).href,
      })
      if (error) throw error
    },
    async resetPassword({ token, password }) {
      if (!token) throw new Error('Open the password reset link from your email.')

      if (token !== verifiedRecoveryToken) {
        const { data, error } = await recovery.verifyOtp({ token_hash: token, type: 'recovery' })
        if (error?.status === 400 || error?.status === 401 || error?.status === 403) {
          throw new Error('This reset link is invalid or expired. Request a new one.')
        }
        if (error) throw error
        if (!data.session) throw new Error('This reset link is invalid or expired. Request a new one.')
        verifiedRecoveryToken = token
      }

      // Keep the verified recovery context if Supabase rejects the password and the user retries.
      const { error } = await recovery.updateUser({ password })
      if (error) throw error
      verifiedRecoveryToken = null
      await recovery.signOut({ scope: 'local' })
    },
  }
}
