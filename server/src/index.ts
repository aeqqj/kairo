import { Pool } from 'pg'
import { buildApp } from './app'
import { ensureSavedRunsSchema, postgresSavedRunStore } from './features/saved-runs/postgres'

const pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL }) : null
const savedRuns = pool ? postgresSavedRunStore(pool) : undefined
const app = buildApp({ savedRuns })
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
