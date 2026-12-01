import { Pool } from 'pg'
import { readSupabaseConfig } from '../../shared/config/supabase'
import { buildApp } from './app'
import { createSupabaseSessionVerifier } from './features/auth/supabase'
import { ensureSavedRunsSchema, postgresSavedRunStore } from './features/saved-runs/postgres'

const authConfig = readSupabaseConfig(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_PUBLISHABLE_KEY)
const verifySession = authConfig ? createSupabaseSessionVerifier(authConfig) : undefined
const pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL }) : null
const savedRuns = pool ? postgresSavedRunStore(pool) : undefined
const app = buildApp({ savedRuns, verifySession })
if (pool) {
  app.addHook('onClose', () => pool.end())
  try {
    await ensureSavedRunsSchema(pool)
  } catch (error) {
    await app.close()
    throw error
  }
}
const address = await app.listen({ host: '127.0.0.1', port: 3001 })
console.log(`Kairo API listening at ${address}`)

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close()
  })
}
