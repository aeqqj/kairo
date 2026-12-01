import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { SNAPSHOT_VERSION, type SavedRunSnapshot } from '../../../../shared/contracts/saved-run'
import { FCFS_FIXTURE } from '../../../../src/shared/fixtures/simulation-fixtures'
import { buildApp } from '../../app'
import { ensureSavedRunsSchema, postgresSavedRunStore } from './postgres'
import type { SavedRunStore } from './store'

function memoryStore(): SavedRunStore {
  const records: Array<{ ownerId: string; key: string; snapshot: SavedRunSnapshot }> = []
  return {
    async findByKey(ownerId, key) {
      return records.find((record) => record.ownerId === ownerId && record.key === key)?.snapshot ?? null
    },
    async save(ownerId, key, snapshot) {
      const existing = records.find((record) => record.ownerId === ownerId && record.key === key)
      if (existing) return existing.snapshot
      records.push({ ownerId, key, snapshot })
      return snapshot
    },
    async list(ownerId) {
      return records.filter((record) => record.ownerId === ownerId)
        .map(({ snapshot }) => ({
          runId: snapshot.runId,
          createdAt: snapshot.createdAt,
          snapshotVersion: snapshot.snapshotVersion,
          algorithm: snapshot.request.algorithm,
          processCount: snapshot.request.processes.length,
          averages: snapshot.response.averages,
        }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.runId.localeCompare(a.runId))
    },
    async get(ownerId, runId) {
      return records.find((record) => record.ownerId === ownerId && record.snapshot.runId === runId)?.snapshot ?? null
    },
    async delete(ownerId, runId) {
      const index = records.findIndex((record) => record.ownerId === ownerId && record.snapshot.runId === runId)
      if (index < 0) return false
      records.splice(index, 1)
      return true
    },
  }
}

const connectionString = process.env.KAIRO_TEST_DATABASE_URL
const variants = [
  { name: 'in-memory store', postgres: false },
  { name: 'PostgreSQL store', postgres: true },
]

for (const { name, postgres } of variants) {
  describe.skipIf(postgres && !connectionString)(`saved runs with ${name}`, () => {
    const scheduler = vi.fn(() => FCFS_FIXTURE.response)
    let pool: Pool | undefined
    let app: ReturnType<typeof buildApp>
    let ownerA: string
    let ownerB: string

    beforeAll(async () => {
      if (postgres) {
        pool = new Pool({ connectionString })
        await ensureSavedRunsSchema(pool)
      }
    })

    beforeEach(() => {
      ownerA = randomUUID()
      ownerB = randomUUID()
      scheduler.mockClear()
      app = buildApp({
        scheduler,
        savedRuns: pool ? postgresSavedRunStore(pool) : memoryStore(),
        verifySession: async (token) => {
          if (token === 'session-a') return { ownerId: ownerA }
          if (token === 'session-b') return { ownerId: ownerB }
          return null
        },
      })
    })

    afterEach(async () => {
      await app.close()
      await pool?.query('DELETE FROM kairo_private.saved_runs WHERE owner_id IN ($1, $2)', [ownerA, ownerB])
    })

    afterAll(async () => {
      await pool?.end()
    })

    function save(token: string, key: string, payload: object = FCFS_FIXTURE.request) {
      return app.inject({
        method: 'POST',
        url: '/api/runs',
        headers: { authorization: `Bearer ${token}`, 'idempotency-key': key },
        payload,
      })
    }

    const headersA = { authorization: 'Bearer session-a' }
    const headersB = { authorization: 'Bearer session-b' }

    it('stores and reopens the exact request and server-generated snapshot and isolates owners', async () => {
      const saved = await save('session-a', 'save-1', { ...FCFS_FIXTURE.request, ownerId: ownerB })
      expect(saved.statusCode).toBe(201)
      const snapshot: SavedRunSnapshot = saved.json()
      const path = `/api/runs/${snapshot.runId}`
      expect(snapshot).toEqual({
        runId: expect.any(String),
        createdAt: expect.any(String),
        request: FCFS_FIXTURE.request,
        response: FCFS_FIXTURE.response,
        snapshotVersion: SNAPSHOT_VERSION,
      })
      expect((await app.inject({ url: path, headers: headersA })).json()).toEqual(snapshot)
      const listed = await app.inject({ url: '/api/runs', headers: headersA })
      expect(listed.json().runs).toEqual([expect.objectContaining({
        runId: snapshot.runId, createdAt: snapshot.createdAt, algorithm: 'fcfs', processCount: 4,
      })])
      const other = await save('session-b', 'save-1')
      expect(other.statusCode).toBe(201)
      expect((await app.inject({ url: '/api/runs', headers: headersB })).json().runs).toEqual([
        expect.objectContaining({ runId: other.json().runId }),
      ])
      expect((await app.inject({ url: path, headers: headersB })).statusCode).toBe(404)
      expect((await app.inject({ method: 'DELETE', url: path, headers: headersB })).statusCode).toBe(404)
      expect((await app.inject({ method: 'DELETE', url: path, headers: headersA })).statusCode).toBe(204)
      expect((await app.inject({ url: path, headers: headersA })).statusCode).toBe(404)
    })

    it('deduplicates concurrent and later retries and saves edited inputs separately', async () => {
      scheduler.mockImplementationOnce(() => { throw new Error('Temporary error') })
      expect((await save('session-a', 'save-1')).statusCode).toBe(500)
      const saves = await Promise.all([save('session-a', 'save-1'), save('session-a', 'save-1')])
      expect(saves.map((response) => response.statusCode)).toEqual([201, 201])
      const snapshot = saves[0].json()
      expect(saves[1].json()).toEqual(snapshot)
      expect((await save('session-a', 'save-1')).json()).toEqual(snapshot)
      const edited = await save('session-a', 'save-2', {
        ...FCFS_FIXTURE.request,
        processes: [{ arrivalTime: 0, burstTime: 3, priority: 1 }],
      })
      expect(edited.statusCode).toBe(201)
      expect(edited.json().runId).not.toBe(snapshot.runId)
      const { runs } = (await app.inject({ url: '/api/runs', headers: headersA })).json()
      expect(runs).toHaveLength(2)
      expect(runs[0].createdAt >= runs[1].createdAt).toBe(true)
    })

    it.each([{}, { authorization: 'Bearer expired' }])('rejects guest and expired sessions for saved runs: %j', async (headers) => {
      const requests = [
        { method: 'GET', url: '/api/runs' },
        { method: 'GET', url: '/api/runs/any' },
        { method: 'DELETE', url: '/api/runs/any' },
        { method: 'POST', url: '/api/runs', payload: FCFS_FIXTURE.request },
      ] as const
      for (const request of requests) {
        expect((await app.inject({ ...request, headers })).statusCode).toBe(401)
      }
      expect((await app.inject({
        method: 'POST', url: '/api/simulations', payload: FCFS_FIXTURE.request, headers,
      })).statusCode).toBe(200)
    })
  })
}
