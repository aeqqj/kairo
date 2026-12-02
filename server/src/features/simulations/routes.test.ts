import { afterEach, describe, expect, it, vi } from 'vitest'
import { FCFS_FIXTURE, SRTF_FIXTURE } from '../../../../src/shared/fixtures/simulation-fixtures'
import { buildApp } from '../../app'

const fixture = FCFS_FIXTURE.request
let app: ReturnType<typeof buildApp>

afterEach(async () => {
  await app?.close()
})

function post(payload: Record<string, unknown>) {
  return app.inject({ method: 'POST', url: '/api/simulations', payload })
}

describe('POST /api/simulations', () => {
  it('passes the validated request to an injected scheduler', async () => {
    const scheduler = vi.fn(() => FCFS_FIXTURE.response)
    app = buildApp({ scheduler })
    const response = await post(fixture)
    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(FCFS_FIXTURE.response)
    expect(scheduler).toHaveBeenCalledExactlyOnceWith(fixture)
  })

  it.each([
    [{ algorithm: 'unknown' }, 'algorithm'],
    [{ processes: [] }, 'processes'],
    [{ processes: Array(11).fill(fixture.processes[0]) }, 'processes'],
    [{ processes: [{ burstTime: 2, priority: 1 }] }, 'processes[0].arrivalTime'],
    [{ processes: [{ ...fixture.processes[0], arrivalTime: '2' }] }, 'processes[0].arrivalTime'],
    [{ processes: [{ ...fixture.processes[0], arrivalTime: -1 }] }, 'processes[0].arrivalTime'],
    [{ processes: [{ ...fixture.processes[0], arrivalTime: 0.5 }] }, 'processes[0].arrivalTime'],
    [{ processes: [fixture.processes[0], { ...fixture.processes[1], burstTime: 0 }] }, 'processes[1].burstTime'],
    [{ processes: [{ ...fixture.processes[0], burstTime: 0.5 }] }, 'processes[0].burstTime'],
    [{ processes: [{ ...fixture.processes[0], priority: 0 }] }, 'processes[0].priority'],
    [{ processes: [{ ...fixture.processes[0], priority: 0.5 }] }, 'processes[0].priority'],
    [{ algorithm: 'rr' }, 'timeQuantum'],
    [{ algorithm: 'rr', timeQuantum: 0 }, 'timeQuantum'],
    [{ algorithm: 'rr', timeQuantum: 1.5 }, 'timeQuantum'],
  ])('rejects invalid input before scheduling: %j', async (change, path) => {
    const scheduler = vi.fn()
    app = buildApp({ scheduler })
    const response = await post({ ...fixture, ...change })
    expect(response.statusCode).toBe(400)
    expect(response.json().errors).toContainEqual({ path, message: expect.any(String) })
    expect(scheduler).not.toHaveBeenCalled()
  })

  it('accepts Round Robin with a positive integer quantum', async () => {
    const scheduler = vi.fn(() => FCFS_FIXTURE.response)
    app = buildApp({ scheduler })
    const request = { ...fixture, algorithm: 'rr', timeQuantum: 2 }
    const response = await post(request)
    expect(response.statusCode).toBe(200)
    expect(scheduler).toHaveBeenCalledExactlyOnceWith(request)
  })

  it.each([FCFS_FIXTURE, SRTF_FIXTURE])('reproduces the shared workload timeline and metrics', async ({ request, response }) => {
    app = buildApp()
    const received = await post(request)
    expect(received.statusCode).toBe(200)
    expect(received.json()).toEqual(response)
  })
})
