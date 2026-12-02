import { createClient } from '@supabase/supabase-js'
import type { SupabaseConfig } from '../../../../shared/config/supabase'
import type { VerifySession } from './session'

export function createSupabaseSessionVerifier({ url, publishableKey }: SupabaseConfig): VerifySession {
  const { auth } = createClient(url, publishableKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
  })

  return async (token) => {
    const { data, error } = await auth.getUser(token)
    if (error) {
      if (error.status === 400 || error.status === 401 || error.status === 403 || error.status === 404) {
        return null
      }
      throw error
    }
    return data.user?.id ? { ownerId: data.user.id } : null
  }
}
