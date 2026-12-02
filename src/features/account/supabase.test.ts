import { afterEach, expect, it, vi } from 'vitest'
import { createSupabaseAuthClient } from './supabase'

const config = { url: 'https://kairo-test.supabase.co', publishableKey: 'sb_publishable_test' }
const origin = 'http://localhost:5173'
const email = 'student@example.com'
const user = { id: 'account-a', email, aud: 'authenticated', user_metadata: {}, app_metadata: {} }

function session(token: string) {
  return Response.json({
    access_token: token,
    refresh_token: `refresh-${token}`,
    token_type: 'bearer',
    expires_in: 3600,
    user,
  })
}

afterEach(() => vi.unstubAllGlobals())

it('keeps signup pending until confirmation and publishes the normal sign-in session', async () => {
  vi.stubGlobal('fetch', vi.fn(async (input: string, init: RequestInit) => {
    const url = new URL(input)
    if (url.pathname.endsWith('/signup')) {
      expect(url.searchParams.get('redirect_to')).toBe(`${origin}/`)
      expect(JSON.parse(String(init.body))).toMatchObject({ email, password: 'first-password' })
      return Response.json(user)
    }
    if (url.pathname.endsWith('/logout')) return new Response(null, { status: 204 })
    expect(url.searchParams.get('grant_type')).toBe('password')
    return session('signed-in-token')
  }))
  const client = createSupabaseAuthClient(config, origin)
  const onSession = vi.fn()
  const unsubscribe = client.subscribeToSession!(onSession)
  const credentials = { email: ' student@example.com ', password: 'first-password' }

  try {
    expect(await client.signUp(credentials)).toBeNull()
    expect(await client.getAccessToken!()).toBeNull()
    await vi.waitFor(() => expect(onSession).toHaveBeenLastCalledWith(null))
    expect(await client.signIn(credentials)).toEqual({ id: 'account-a', email })
    expect(onSession).toHaveBeenLastCalledWith({ id: 'account-a', email })
    expect(await client.getAccessToken!()).toBe('signed-in-token')
    await client.signOut()
    expect(onSession).toHaveBeenLastCalledWith(null)
    expect(await client.getAccessToken!()).toBeNull()
  } finally {
    unsubscribe()
  }
})

it('validates the recovery session, retries a rejected password, and signs in with the updated password', async () => {
  const encode = (object: object) => Buffer.from(JSON.stringify(object)).toString('base64url')
  const recoveredToken = `${encode({ alg: 'HS256' })}.${encode({ exp: Math.floor(Date.now() / 1000) + 3600 })}.mock-signature`
  const recoverySession = { accessToken: recoveredToken, refreshToken: 'recovery-refresh-token' }
  let password = 'first-password'
  const fetchAuth = vi.fn(async (input: string, init: RequestInit) => {
    const url = new URL(input)
    if (url.pathname.endsWith('/recover')) {
      expect(url.searchParams.get('redirect_to')).toBe(`${origin}/reset-password`)
      expect(JSON.parse(String(init.body))).toMatchObject({ email })
      return Response.json({})
    }
    if (url.pathname.endsWith('/user') && init.method === 'GET') {
      return new Headers(init.headers).get('Authorization') === `Bearer ${recoveredToken}`
        ? Response.json(user)
        : Response.json({ code: 'bad_jwt', msg: 'Token has expired' }, { status: 403 })
    }
    if (url.pathname.endsWith('/user') && init.method === 'PUT') {
      expect(new Headers(init.headers).get('Authorization')).toBe(`Bearer ${recoveredToken}`)
      const replacement = JSON.parse(String(init.body)).password
      if (replacement === 'weak-password') {
        return Response.json({ code: 'validation_failed', msg: 'Choose a stronger password' }, { status: 422 })
      }
      password = replacement
      return Response.json(user)
    }
    if (url.pathname.endsWith('/logout')) return new Response(null, { status: 204 })
    expect(url.searchParams.get('grant_type')).toBe('password')
    expect(JSON.parse(String(init.body))).toMatchObject({ email, password })
    return session('password-session')
  })
  vi.stubGlobal('fetch', fetchAuth)
  const client = createSupabaseAuthClient(config, origin)

  await client.requestPasswordReset({ email })
  await expect(client.resetPassword({ password: 'new-password' })).rejects.toThrow('Open the password reset link')
  await expect(client.resetPassword({
    recoverySession: { ...recoverySession, accessToken: `${recoveredToken}x` },
    password: 'new-password',
  })).rejects.toThrow('invalid or expired')
  await expect(client.resetPassword({ recoverySession, password: 'weak-password' })).rejects.toThrow('Choose a stronger password')
  expect(await client.getAccessToken!()).toBeNull()
  await client.resetPassword({ recoverySession, password: 'new-password' })
  expect(await client.getAccessToken!()).toBeNull()
  expect(await client.signIn({ email, password: 'new-password' })).toEqual({ id: 'account-a', email })
  await client.signOut()
})
