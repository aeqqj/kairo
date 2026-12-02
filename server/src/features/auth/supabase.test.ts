import { afterEach, expect, it, vi } from 'vitest'
import { verifiedIdentity } from './session'
import { createSupabaseSessionVerifier } from './supabase'

afterEach(() => vi.unstubAllGlobals())

it('uses the Supabase-verified account ID and rejects guest and expired sessions', async () => {
  const fetchAuth = vi.fn(async (input: string, init: RequestInit) => {
    const headers = new Headers(init.headers)
    expect(input).toBe('https://kairo-test.supabase.co/auth/v1/user')
    expect(headers.get('apikey')).toBe('sb_publishable_test')
    if (headers.get('Authorization') === 'Bearer valid-session') {
      return Response.json({ id: 'verified-account', email: 'student@example.com' })
    }
    return Response.json({ code: 'bad_jwt', msg: 'Token has expired' }, { status: 401 })
  })
  vi.stubGlobal('fetch', fetchAuth)
  const verify = createSupabaseSessionVerifier({
    url: 'https://kairo-test.supabase.co',
    publishableKey: 'sb_publishable_test',
  })

  expect(await verifiedIdentity(undefined, verify)).toBeNull()
  expect(fetchAuth).not.toHaveBeenCalled()
  expect(await verifiedIdentity('Bearer expired', verify)).toBeNull()
  expect(await verifiedIdentity('Bearer valid-session', verify)).toEqual({ ownerId: 'verified-account' })
})
