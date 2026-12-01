import { readFile } from 'node:fs/promises'
import type { Pool } from 'pg'
import type { SavedRunSnapshot, SavedRunSummary } from '../../../../shared/contracts/saved-run'
import type { SavedRunStore } from './store'

export async function ensureSavedRunsSchema(pool: Pool) {
  const sql = await readFile(new URL('./schema.sql', import.meta.url), 'utf8')
  await pool.query(sql)
}

const snapshotColumns = `
  run_id AS "runId", created_at AS "createdAt", snapshot_version AS "snapshotVersion", request, response
`

type SnapshotRow = Omit<SavedRunSnapshot, 'createdAt'> & { createdAt: Date }
type SummaryRow = Omit<SavedRunSummary, 'createdAt'> & { createdAt: Date }

function serializeDate<T extends { createdAt: Date }>(row: T): Omit<T, 'createdAt'> & { createdAt: string } {
  return { ...row, createdAt: row.createdAt.toISOString() }
}

export function postgresSavedRunStore(pool: Pool): SavedRunStore {
  return {
    async findByKey(ownerId, key) {
      const { rows } = await pool.query<SnapshotRow>(`
        SELECT ${snapshotColumns} FROM kairo_private.saved_runs WHERE owner_id = $1 AND idempotency_key = $2
      `, [ownerId, key])
      return rows[0] ? serializeDate(rows[0]) : null
    },

    async save(ownerId, key, snapshot) {
      const { rows } = await pool.query<SnapshotRow>(`
        INSERT INTO kairo_private.saved_runs (owner_id, idempotency_key, run_id, created_at, snapshot_version, request, response)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (owner_id, idempotency_key) DO UPDATE SET idempotency_key = EXCLUDED.idempotency_key
        RETURNING ${snapshotColumns}
      `, [
        ownerId, key, snapshot.runId, snapshot.createdAt, snapshot.snapshotVersion,
        snapshot.request, snapshot.response,
      ])
      return serializeDate(rows[0])
    },

    async list(ownerId) {
      const { rows } = await pool.query<SummaryRow>(`
        SELECT run_id AS "runId", created_at AS "createdAt", snapshot_version AS "snapshotVersion",
          request->>'algorithm' AS algorithm, jsonb_array_length(request->'processes') AS "processCount",
          response->'averages' AS averages
        FROM kairo_private.saved_runs WHERE owner_id = $1
        ORDER BY created_at DESC, run_id DESC
      `, [ownerId])
      return rows.map(serializeDate)
    },

    async get(ownerId, runId) {
      const { rows } = await pool.query<SnapshotRow>(`
        SELECT ${snapshotColumns} FROM kairo_private.saved_runs WHERE owner_id = $1 AND run_id = $2
      `, [ownerId, runId])
      return rows[0] ? serializeDate(rows[0]) : null
    },

    async delete(ownerId, runId) {
      const result = await pool.query('DELETE FROM kairo_private.saved_runs WHERE owner_id = $1 AND run_id = $2', [ownerId, runId])
      return result.rowCount === 1
    },
  }
}
