import {
  SNAPSHOT_VERSION,
  type ListSavedRunsResponse,
  type SaveRunRequest,
  type SavedRunSnapshot,
  type SavedRunSummary,
} from '../../../shared/contracts/saved-run'
import type { Algorithm, SimulationRequest, SimulationResponse } from '../../../shared/contracts/simulation'

export interface SavedRunsClient {
  list(): Promise<SavedRunSummary[]>
  get(runId: string): Promise<SavedRunSnapshot>
  save(request: SimulationRequest, idempotencyKey?: string): Promise<SavedRunSnapshot>
  delete(runId: string): Promise<void>
  clearCache?(): void
}

export function createSavedRunsHttpClient(getAccessToken: () => Promise<string | null>): SavedRunsClient {
  let cachedList: SavedRunSummary[] | null = null
  let inFlightList: Promise<SavedRunSummary[]> | null = null
  const snapshotCache = new Map<string, SavedRunSnapshot>()
  const inFlightGets = new Map<string, Promise<SavedRunSnapshot>>()

  function clearCache() {
    cachedList = null
    inFlightList = null
    snapshotCache.clear()
    inFlightGets.clear()
  }

  async function request<T>(path = '', options: RequestInit = {}): Promise<T> {
    const token = await getAccessToken()
    if (!token) {
      clearCache()
      throw new Error('Sign in to access saved runs.')
    }
    const headers = new Headers(options.headers)
    headers.set('Authorization', `Bearer ${token}`)
    const response = await fetch(`/api/runs${path}`, { ...options, headers })
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { message?: string; errors?: Array<{ message?: string }> } | null
      throw new Error(body?.message ?? body?.errors?.[0]?.message ?? 'The saved-run request failed. Try again.')
    }
    return response.status === 204 ? undefined as T : response.json()
  }

  return {
    async list() {
      if (cachedList !== null) return cachedList
      if (inFlightList) return inFlightList
      inFlightList = request<ListSavedRunsResponse>()
        .then((res) => {
          cachedList = res.runs
          return cachedList
        })
        .finally(() => {
          inFlightList = null
        })
      return inFlightList
    },
    async get(runId) {
      const cached = snapshotCache.get(runId)
      if (cached) return cached
      const inFlight = inFlightGets.get(runId)
      if (inFlight) return inFlight
      const promise = request<SavedRunSnapshot>(`/${encodeURIComponent(runId)}`)
        .then((snapshot) => {
          snapshotCache.set(runId, snapshot)
          return snapshot
        })
        .finally(() => {
          inFlightGets.delete(runId)
        })
      inFlightGets.set(runId, promise)
      return promise
    },
    async save(workload: SaveRunRequest, key) {
      if (!key) throw new Error('The save is missing its retry key.')
      const snapshot = await request<SavedRunSnapshot>('', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
        body: JSON.stringify(workload),
      })
      snapshotCache.set(snapshot.runId, snapshot)
      if (cachedList !== null) {
        cachedList = [
          toSavedRunSummary(snapshot),
          ...cachedList.filter((item) => item.runId !== snapshot.runId),
        ]
      }
      return snapshot
    },
    async delete(runId) {
      await request<void>(`/${encodeURIComponent(runId)}`, { method: 'DELETE' })
      snapshotCache.delete(runId)
      if (cachedList !== null) {
        cachedList = cachedList.filter((item) => item.runId !== runId)
      }
    },
    clearCache,
  }
}

export const ALGORITHM_LABELS: Record<Algorithm, string> = {
  fcfs: 'FCFS',
  sjf: 'SJF',
  srtf: 'SRTF',
  priority: 'Priority',
  rr: 'Round Robin',
  'preemptive-priority': 'Preemptive Priority',
}

export function toSavedRunSummary(snapshot: SavedRunSnapshot): SavedRunSummary {
  return {
    runId: snapshot.runId,
    createdAt: snapshot.createdAt,
    snapshotVersion: snapshot.snapshotVersion,
    algorithm: snapshot.request.algorithm,
    processCount: snapshot.request.processes.length,
    averages: snapshot.response.averages,
  }
}

const SAMPLE_PROCESSES = [
  { arrivalTime: 2, burstTime: 6, priority: 2 },
  { arrivalTime: 4, burstTime: 2, priority: 1 },
  { arrivalTime: 5, burstTime: 4, priority: 3 },
  { arrivalTime: 16, burstTime: 2, priority: 2 },
]

export const SAMPLE_SAVED_RUNS: SavedRunSnapshot[] = [
  {
    runId: 'run-srtf-sample',
    createdAt: '2026-12-01T00:30:00.000Z',
    snapshotVersion: SNAPSHOT_VERSION,
    request: {
      algorithm: 'srtf',
      processes: SAMPLE_PROCESSES,
    },
    response: {
      timeline: [
        { processId: null, start: 0, end: 2 },
        { processId: 'P1', start: 2, end: 4 },
        { processId: 'P2', start: 4, end: 6 },
        { processId: 'P1', start: 6, end: 10 },
        { processId: 'P3', start: 10, end: 14 },
        { processId: null, start: 14, end: 16 },
        { processId: 'P4', start: 16, end: 18 },
      ],
      results: [
        { processId: 'P1', arrivalTime: 2, burstTime: 6, completionTime: 10, turnaroundTime: 8, waitingTime: 2, responseTime: 0 },
        { processId: 'P2', arrivalTime: 4, burstTime: 2, completionTime: 6, turnaroundTime: 2, waitingTime: 0, responseTime: 0 },
        { processId: 'P3', arrivalTime: 5, burstTime: 4, completionTime: 14, turnaroundTime: 9, waitingTime: 5, responseTime: 5 },
        { processId: 'P4', arrivalTime: 16, burstTime: 2, completionTime: 18, turnaroundTime: 2, waitingTime: 0, responseTime: 0 },
      ],
      averages: {
        turnaroundTime: 5.25,
        waitingTime: 1.75,
      },
    },
  },
  {
    runId: 'run-fcfs-sample',
    createdAt: '2026-11-30T22:15:00.000Z',
    snapshotVersion: SNAPSHOT_VERSION,
    request: {
      algorithm: 'fcfs',
      processes: SAMPLE_PROCESSES,
    },
    response: {
      timeline: [
        { processId: null, start: 0, end: 2 },
        { processId: 'P1', start: 2, end: 8 },
        { processId: 'P2', start: 8, end: 10 },
        { processId: 'P3', start: 10, end: 14 },
        { processId: null, start: 14, end: 16 },
        { processId: 'P4', start: 16, end: 18 },
      ],
      results: [
        { processId: 'P1', arrivalTime: 2, burstTime: 6, completionTime: 8, turnaroundTime: 6, waitingTime: 0, responseTime: 0 },
        { processId: 'P2', arrivalTime: 4, burstTime: 2, completionTime: 10, turnaroundTime: 6, waitingTime: 4, responseTime: 4 },
        { processId: 'P3', arrivalTime: 5, burstTime: 4, completionTime: 14, turnaroundTime: 9, waitingTime: 5, responseTime: 5 },
        { processId: 'P4', arrivalTime: 16, burstTime: 2, completionTime: 18, turnaroundTime: 2, waitingTime: 0, responseTime: 0 },
      ],
      averages: {
        turnaroundTime: 5.75,
        waitingTime: 2.25,
      },
    },
  },
]

function buildStubResponse(request: SimulationRequest): SimulationResponse {
  let clock = 0
  const timeline: SimulationResponse['timeline'] = []
  const results: SimulationResponse['results'] = []

  const ordered = request.processes
    .map((proc, index) => ({ ...proc, processId: `P${index + 1}`, index }))
    .sort((a, b) => a.arrivalTime - b.arrivalTime || a.index - b.index)

  for (const proc of ordered) {
    if (clock < proc.arrivalTime) {
      timeline.push({ processId: null, start: clock, end: proc.arrivalTime })
      clock = proc.arrivalTime
    }
    const start = clock
    const end = start + proc.burstTime
    timeline.push({ processId: proc.processId, start, end })
    clock = end
    const turnaroundTime = end - proc.arrivalTime
    const waitingTime = turnaroundTime - proc.burstTime
    results.push({
      processId: proc.processId,
      arrivalTime: proc.arrivalTime,
      burstTime: proc.burstTime,
      completionTime: end,
      turnaroundTime,
      waitingTime,
      responseTime: start - proc.arrivalTime,
    })
  }

  results.sort((a, b) => Number(a.processId.slice(1)) - Number(b.processId.slice(1)))

  const count = results.length || 1
  const turnaroundSum = results.reduce((sum, item) => sum + item.turnaroundTime, 0)
  const waitingSum = results.reduce((sum, item) => sum + item.waitingTime, 0)

  return {
    timeline,
    results,
    averages: {
      turnaroundTime: turnaroundSum / count,
      waitingTime: waitingSum / count,
    },
  }
}

export function createStubSavedRunsClient(initialRuns: SavedRunSnapshot[] = SAMPLE_SAVED_RUNS): SavedRunsClient {
  const store = new Map<string, SavedRunSnapshot>()
  const idempotencyIndex = new Map<string, string>()

  for (const run of initialRuns) {
    store.set(run.runId, run)
  }

  return {
    async list() {
      return Array.from(store.values())
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map(toSavedRunSummary)
    },

    async get(runId) {
      const snapshot = store.get(runId)
      if (!snapshot) {
        throw new Error(`Saved run ${runId} was not found.`)
      }
      return snapshot
    },

    async save(request, idempotencyKey) {
      if (idempotencyKey) {
        const existingId = idempotencyIndex.get(idempotencyKey)
        if (existingId && store.has(existingId)) {
          return store.get(existingId)!
        }
      }

      const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      const snapshot: SavedRunSnapshot = {
        runId,
        createdAt: new Date().toISOString(),
        snapshotVersion: SNAPSHOT_VERSION,
        request,
        response: buildStubResponse(request),
      }
      store.set(runId, snapshot)
      if (idempotencyKey) {
        idempotencyIndex.set(idempotencyKey, runId)
      }
      return snapshot
    },

    async delete(runId) {
      if (!store.has(runId)) {
        throw new Error(`Saved run ${runId} was not found.`)
      }
      store.delete(runId)
    },
  }
}

export const defaultSavedRunsClient: SavedRunsClient = createStubSavedRunsClient()
