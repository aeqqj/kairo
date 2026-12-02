import { describe, expect, it } from 'vitest'
import type { ProcessInput } from '../contracts/simulation'
import { SRTF_FIXTURE } from '../../src/shared/fixtures/simulation-fixtures'
import {
  preemptivePriorityTimeline,
  roundRobinTimeline,
  simulate,
  srtfTimeline,
  TimelineTooLarge,
} from './simulate'

describe('SRTF timeline and simulation', () => {
  it('preempts when a newly arrived process has strictly shorter remaining time', () => {
    const processes: ProcessInput[] = [
      { arrivalTime: 0, burstTime: 5, priority: 1 },
      { arrivalTime: 2, burstTime: 1, priority: 1 },
    ]

    expect(srtfTimeline(processes)).toEqual([
      { processId: 'P1', start: 0, end: 2 },
      { processId: 'P2', start: 2, end: 3 },
      { processId: 'P1', start: 3, end: 6 },
    ])
  })

  it('keeps the running process on equal remaining time at arrival', () => {
    const processes: ProcessInput[] = [
      { arrivalTime: 0, burstTime: 5, priority: 1 },
      { arrivalTime: 2, burstTime: 3, priority: 1 },
    ]

    expect(srtfTimeline(processes)).toEqual([
      { processId: 'P1', start: 0, end: 5 },
      { processId: 'P2', start: 5, end: 8 },
    ])
  })

  it('breaks dispatch ties by earlier arrival, then numeric process number', () => {
    const earlierArrivalTie: ProcessInput[] = [
      { arrivalTime: 0, burstTime: 1, priority: 1 },
      { arrivalTime: 1, burstTime: 2, priority: 1 },
      { arrivalTime: 0, burstTime: 2, priority: 1 },
    ]

    expect(srtfTimeline(earlierArrivalTie)).toEqual([
      { processId: 'P1', start: 0, end: 1 },
      { processId: 'P3', start: 1, end: 3 },
      { processId: 'P2', start: 3, end: 5 },
    ])

    const tenProcesses: ProcessInput[] = Array.from({ length: 10 }, (_, index) => ({
      arrivalTime: index === 0 ? 0 : 1,
      burstTime: 1,
      priority: 1,
    }))

    expect(srtfTimeline(tenProcesses).map((block) => block.processId)).toEqual([
      'P1',
      'P2',
      'P3',
      'P4',
      'P5',
      'P6',
      'P7',
      'P8',
      'P9',
      'P10',
    ])
  })

  it('matches the full shared SRTF fixture including P1 completion at 10', () => {
    expect(srtfTimeline(SRTF_FIXTURE.request.processes)).toEqual(
      SRTF_FIXTURE.response.timeline,
    )

    const response = simulate(SRTF_FIXTURE.request)
    expect(response).toEqual(SRTF_FIXTURE.response)
    expect(response.results[0]).toMatchObject({
      processId: 'P1',
      completionTime: 10,
      turnaroundTime: 8,
      waitingTime: 2,
      responseTime: 0,
    })
  })
})

describe('Round Robin timeline and simulation', () => {
  it('enqueues boundary arrivals before requeueing the expired process', () => {
    const processes: ProcessInput[] = [
      { arrivalTime: 0, burstTime: 4, priority: 1 },
      { arrivalTime: 2, burstTime: 1, priority: 1 },
    ]

    expect(roundRobinTimeline(processes, 2)).toEqual([
      { processId: 'P1', start: 0, end: 2 },
      { processId: 'P2', start: 2, end: 3 },
      { processId: 'P1', start: 3, end: 5 },
    ])
  })

  it('enqueues simultaneous boundary arrivals in process-number order before requeueing', () => {
    const processes: ProcessInput[] = [
      { arrivalTime: 0, burstTime: 4, priority: 1 },
      { arrivalTime: 2, burstTime: 1, priority: 1 },
      { arrivalTime: 2, burstTime: 1, priority: 1 },
    ]

    expect(roundRobinTimeline(processes, 2)).toEqual([
      { processId: 'P1', start: 0, end: 2 },
      { processId: 'P2', start: 2, end: 3 },
      { processId: 'P3', start: 3, end: 4 },
      { processId: 'P1', start: 4, end: 6 },
    ])
  })

  it('finishes a process early before the quantum expires and dispatches the next ready process immediately', () => {
    const processes: ProcessInput[] = [
      { arrivalTime: 0, burstTime: 5, priority: 1 },
      { arrivalTime: 1, burstTime: 2, priority: 1 },
      { arrivalTime: 2, burstTime: 4, priority: 1 },
    ]

    const timeline = roundRobinTimeline(processes, 3)
    expect(timeline).toEqual([
      { processId: 'P1', start: 0, end: 3 },
      { processId: 'P2', start: 3, end: 5 },
      { processId: 'P3', start: 5, end: 8 },
      { processId: 'P1', start: 8, end: 10 },
      { processId: 'P3', start: 10, end: 11 },
    ])

    const response = simulate({ algorithm: 'rr', processes, timeQuantum: 3 })
    expect(response.timeline).toEqual(timeline)
    expect(response.results).toEqual([
      {
        processId: 'P1',
        arrivalTime: 0,
        burstTime: 5,
        completionTime: 10,
        turnaroundTime: 10,
        waitingTime: 5,
        responseTime: 0,
      },
      {
        processId: 'P2',
        arrivalTime: 1,
        burstTime: 2,
        completionTime: 5,
        turnaroundTime: 4,
        waitingTime: 2,
        responseTime: 2,
      },
      {
        processId: 'P3',
        arrivalTime: 2,
        burstTime: 4,
        completionTime: 11,
        turnaroundTime: 9,
        waitingTime: 5,
        responseTime: 3,
      },
    ])
    expect(response.averages.turnaroundTime).toBeCloseTo(23 / 3, 10)
    expect(response.averages.waitingTime).toBe(4)
  })

  it('records leading and mid-run idle intervals', () => {
    const processes: ProcessInput[] = [
      { arrivalTime: 2, burstTime: 3, priority: 1 },
      { arrivalTime: 7, burstTime: 2, priority: 1 },
    ]

    expect(roundRobinTimeline(processes, 2)).toEqual([
      { processId: null, start: 0, end: 2 },
      { processId: 'P1', start: 2, end: 5 },
      { processId: null, start: 5, end: 7 },
      { processId: 'P2', start: 7, end: 9 },
    ])
  })

  it('rejects non-positive or fractional quantums and guards against oversized timelines', () => {
    const simple: ProcessInput[] = [{ arrivalTime: 0, burstTime: 2, priority: 1 }]
    expect(() => roundRobinTimeline(simple, 0)).toThrow(RangeError)
    expect(() => roundRobinTimeline(simple, 1.5)).toThrow(RangeError)

    const hugeAlternating: ProcessInput[] = [
      { arrivalTime: 0, burstTime: 6_000, priority: 1 },
      { arrivalTime: 0, burstTime: 6_000, priority: 1 },
    ]
    expect(() => roundRobinTimeline(hugeAlternating, 1)).toThrow(TimelineTooLarge)
  })
})

describe('Preemptive Priority timeline and simulation', () => {
  it('preempts only for a strictly lower priority number and keeps the running process on ties', () => {
    const processes: ProcessInput[] = [
      { arrivalTime: 0, burstTime: 4, priority: 3 },
      { arrivalTime: 1, burstTime: 2, priority: 1 },
      { arrivalTime: 2, burstTime: 1, priority: 1 },
    ]

    const timeline = preemptivePriorityTimeline(processes)
    expect(timeline).toEqual([
      { processId: 'P1', start: 0, end: 1 },
      { processId: 'P2', start: 1, end: 3 },
      { processId: 'P3', start: 3, end: 4 },
      { processId: 'P1', start: 4, end: 7 },
    ])

    const response = simulate({ algorithm: 'preemptive-priority', processes })
    expect(response.timeline).toEqual(timeline)
    expect(response.results[0]).toEqual({
      processId: 'P1',
      arrivalTime: 0,
      burstTime: 4,
      completionTime: 7,
      turnaroundTime: 7,
      waitingTime: 3,
      responseTime: 0,
    })
    expect(response.results[1]).toEqual({
      processId: 'P2',
      arrivalTime: 1,
      burstTime: 2,
      completionTime: 3,
      turnaroundTime: 2,
      waitingTime: 0,
      responseTime: 0,
    })
    expect(response.results[2]).toEqual({
      processId: 'P3',
      arrivalTime: 2,
      burstTime: 1,
      completionTime: 4,
      turnaroundTime: 2,
      waitingTime: 1,
      responseTime: 1,
    })
    expect(response.averages.turnaroundTime).toBeCloseTo(11 / 3, 10)
    expect(response.averages.waitingTime).toBeCloseTo(4 / 3, 10)
  })

  it('breaks dispatch priority ties by earlier arrival, then lower process number', () => {
    const earlierArrivalTie: ProcessInput[] = [
      { arrivalTime: 0, burstTime: 2, priority: 1 },
      { arrivalTime: 2, burstTime: 2, priority: 2 },
      { arrivalTime: 1, burstTime: 2, priority: 2 },
    ]

    expect(preemptivePriorityTimeline(earlierArrivalTie)).toEqual([
      { processId: 'P1', start: 0, end: 2 },
      { processId: 'P3', start: 2, end: 4 },
      { processId: 'P2', start: 4, end: 6 },
    ])

    const processNumberTie: ProcessInput[] = [
      { arrivalTime: 0, burstTime: 1, priority: 1 },
      { arrivalTime: 1, burstTime: 2, priority: 2 },
      { arrivalTime: 1, burstTime: 2, priority: 2 },
    ]

    expect(preemptivePriorityTimeline(processNumberTie)).toEqual([
      { processId: 'P1', start: 0, end: 1 },
      { processId: 'P2', start: 1, end: 3 },
      { processId: 'P3', start: 3, end: 5 },
    ])
  })

  it('handles nested preemptions, idle intervals, and final completion after resuming', () => {
    const processes: ProcessInput[] = [
      { arrivalTime: 1, burstTime: 5, priority: 3 },
      { arrivalTime: 2, burstTime: 2, priority: 2 },
      { arrivalTime: 3, burstTime: 1, priority: 1 },
      { arrivalTime: 11, burstTime: 2, priority: 2 },
    ]

    const response = simulate({ algorithm: 'preemptive-priority', processes })
    expect(response.timeline).toEqual([
      { processId: null, start: 0, end: 1 },
      { processId: 'P1', start: 1, end: 2 },
      { processId: 'P2', start: 2, end: 3 },
      { processId: 'P3', start: 3, end: 4 },
      { processId: 'P2', start: 4, end: 5 },
      { processId: 'P1', start: 5, end: 9 },
      { processId: null, start: 9, end: 11 },
      { processId: 'P4', start: 11, end: 13 },
    ])
    expect(response.results[0]).toEqual({
      processId: 'P1',
      arrivalTime: 1,
      burstTime: 5,
      completionTime: 9,
      turnaroundTime: 8,
      waitingTime: 3,
      responseTime: 0,
    })
    expect(response.results[1]).toEqual({
      processId: 'P2',
      arrivalTime: 2,
      burstTime: 2,
      completionTime: 5,
      turnaroundTime: 3,
      waitingTime: 1,
      responseTime: 0,
    })
  })
})
