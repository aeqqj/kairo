import type {
  ProcessInput,
  ProcessResult,
  SimulationRequest,
  SimulationResponse,
  TimelineBlock,
} from '../../../shared/contracts/simulation'
import { FCFS_FIXTURE, SRTF_FIXTURE } from '../fixtures/simulation-fixtures'

export type SimulationClient = (request: SimulationRequest) => Promise<SimulationResponse>

interface IndexedProcess extends ProcessInput {
  index: number
  processId: string
}

function processesMatch(a: ProcessInput[], b: ProcessInput[]): boolean {
  if (a.length !== b.length) return false
  return a.every(
    (p, i) =>
      p.arrivalTime === b[i].arrivalTime &&
      p.burstTime === b[i].burstTime &&
      p.priority === b[i].priority,
  )
}

function mergeTimeline(blocks: TimelineBlock[]): TimelineBlock[] {
  const merged: TimelineBlock[] = []
  for (const block of blocks) {
    if (block.end <= block.start) continue
    const last = merged[merged.length - 1]
    if (last && last.processId === block.processId && last.end === block.start) {
      last.end = block.end
    } else {
      merged.push({ ...block })
    }
  }
  return merged
}

function buildResponse(
  processes: IndexedProcess[],
  timeline: TimelineBlock[],
  completionTimes: number[],
  firstStarts: number[],
): SimulationResponse {
  const results: ProcessResult[] = processes.map((p) => {
    const completionTime = completionTimes[p.index]
    const turnaroundTime = completionTime - p.arrivalTime
    const waitingTime = turnaroundTime - p.burstTime
    const responseTime = firstStarts[p.index] - p.arrivalTime
    return {
      processId: p.processId,
      arrivalTime: p.arrivalTime,
      burstTime: p.burstTime,
      completionTime,
      turnaroundTime,
      waitingTime,
      responseTime,
    }
  })

  const count = results.length
  const totalTurnaround = results.reduce((sum, r) => sum + r.turnaroundTime, 0)
  const totalWaiting = results.reduce((sum, r) => sum + r.waitingTime, 0)

  return {
    timeline: mergeTimeline(timeline),
    results,
    averages: {
      turnaroundTime: count > 0 ? totalTurnaround / count : 0,
      waitingTime: count > 0 ? totalWaiting / count : 0,
    },
  }
}

function compareByArrivalThenIndex(a: IndexedProcess, b: IndexedProcess): number {
  return a.arrivalTime - b.arrivalTime || a.index - b.index
}

function simulateFcfs(processes: IndexedProcess[]): SimulationResponse {
  const ordered = [...processes].sort(compareByArrivalThenIndex)
  const timeline: TimelineBlock[] = []
  const completionTimes = new Array<number>(processes.length).fill(0)
  const firstStarts = new Array<number>(processes.length).fill(0)
  let clock = 0

  for (const p of ordered) {
    if (clock < p.arrivalTime) {
      timeline.push({ processId: null, start: clock, end: p.arrivalTime })
      clock = p.arrivalTime
    }
    firstStarts[p.index] = clock
    const end = clock + p.burstTime
    timeline.push({ processId: p.processId, start: clock, end })
    completionTimes[p.index] = end
    clock = end
  }

  return buildResponse(processes, timeline, completionTimes, firstStarts)
}

function simulateNonPreemptive(
  processes: IndexedProcess[],
  compareCandidates: (a: IndexedProcess, b: IndexedProcess) => number,
): SimulationResponse {
  const remaining = new Set(processes.map((p) => p.index))
  const timeline: TimelineBlock[] = []
  const completionTimes = new Array<number>(processes.length).fill(0)
  const firstStarts = new Array<number>(processes.length).fill(0)
  let clock = 0

  while (remaining.size > 0) {
    const arrived = processes.filter((p) => remaining.has(p.index) && p.arrivalTime <= clock)
    if (arrived.length === 0) {
      const nextArrival = Math.min(
        ...processes.filter((p) => remaining.has(p.index)).map((p) => p.arrivalTime),
      )
      timeline.push({ processId: null, start: clock, end: nextArrival })
      clock = nextArrival
      continue
    }

    arrived.sort((a, b) => compareCandidates(a, b) || compareByArrivalThenIndex(a, b))
    const chosen = arrived[0]
    firstStarts[chosen.index] = clock
    const end = clock + chosen.burstTime
    timeline.push({ processId: chosen.processId, start: clock, end })
    completionTimes[chosen.index] = end
    remaining.delete(chosen.index)
    clock = end
  }

  return buildResponse(processes, timeline, completionTimes, firstStarts)
}

function simulatePreemptive(
  processes: IndexedProcess[],
  compareMetric: (a: IndexedProcess, b: IndexedProcess, remainingTime: number[]) => number,
): SimulationResponse {
  const remainingTime = processes.map((p) => p.burstTime)
  const completionTimes = new Array<number>(processes.length).fill(0)
  const firstStarts = new Array<number>(processes.length).fill(-1)
  const timeline: TimelineBlock[] = []
  let finishedCount = 0
  let clock = 0
  let current: IndexedProcess | null = null

  while (finishedCount < processes.length) {
    const arrived = processes.filter(
      (p) => remainingTime[p.index] > 0 && p.arrivalTime <= clock,
    )

    if (arrived.length === 0) {
      const nextArrival = Math.min(
        ...processes.filter((p) => remainingTime[p.index] > 0).map((p) => p.arrivalTime),
      )
      timeline.push({ processId: null, start: clock, end: nextArrival })
      clock = nextArrival
      current = null
      continue
    }

    arrived.sort(
      (a, b) => compareMetric(a, b, remainingTime) || compareByArrivalThenIndex(a, b),
    )
    const best = arrived[0]

    // Keep the running process on ties; preempt only when a candidate is strictly better.
    if (current === null || remainingTime[current.index] === 0) {
      current = best
    } else if (compareMetric(best, current, remainingTime) < 0) {
      current = best
    }

    if (firstStarts[current.index] === -1) {
      firstStarts[current.index] = clock
    }

    timeline.push({ processId: current.processId, start: clock, end: clock + 1 })
    remainingTime[current.index] -= 1
    clock += 1

    if (remainingTime[current.index] === 0) {
      completionTimes[current.index] = clock
      finishedCount += 1
      current = null
    }
  }

  return buildResponse(processes, timeline, completionTimes, firstStarts)
}

function simulateRoundRobin(
  processes: IndexedProcess[],
  rawQuantum: number,
): SimulationResponse {
  const quantum = Math.max(1, Math.floor(rawQuantum))
  const remainingTime = processes.map((p) => p.burstTime)
  const completionTimes = new Array<number>(processes.length).fill(0)
  const firstStarts = new Array<number>(processes.length).fill(-1)
  const inQueue = new Array<boolean>(processes.length).fill(false)
  const readyQueue: number[] = []
  const timeline: TimelineBlock[] = []
  let finishedCount = 0
  let clock = 0

  const enqueueArrivalsThrough = (fromExclusive: number, toInclusive: number) => {
    const arrivals = processes
      .filter(
        (p) =>
          !inQueue[p.index] &&
          remainingTime[p.index] > 0 &&
          p.arrivalTime > fromExclusive &&
          p.arrivalTime <= toInclusive,
      )
      .sort(compareByArrivalThenIndex)

    for (const p of arrivals) {
      readyQueue.push(p.index)
      inQueue[p.index] = true
    }
  }

  enqueueArrivalsThrough(-1, 0)

  while (finishedCount < processes.length) {
    if (readyQueue.length === 0) {
      const nextArrival = Math.min(
        ...processes.filter((p) => remainingTime[p.index] > 0).map((p) => p.arrivalTime),
      )
      timeline.push({ processId: null, start: clock, end: nextArrival })
      const prevClock = clock
      clock = nextArrival
      enqueueArrivalsThrough(prevClock, clock)
      continue
    }

    const idx = readyQueue.shift()!
    inQueue[idx] = false
    const p = processes[idx]

    if (firstStarts[idx] === -1) {
      firstStarts[idx] = clock
    }

    const slice = Math.min(quantum, remainingTime[idx])
    const end = clock + slice
    timeline.push({ processId: p.processId, start: clock, end })
    remainingTime[idx] -= slice

    // New arrivals at or before the quantum boundary join before the expired process requeues.
    enqueueArrivalsThrough(clock, end)
    clock = end

    if (remainingTime[idx] === 0) {
      completionTimes[idx] = clock
      finishedCount += 1
    } else {
      readyQueue.push(idx)
      inQueue[idx] = true
    }
  }

  return buildResponse(processes, timeline, completionTimes, firstStarts)
}

function runFallbackScheduler(request: SimulationRequest): SimulationResponse {
  const indexed: IndexedProcess[] = request.processes.map((p, index) => ({
    ...p,
    index,
    processId: `P${index + 1}`,
  }))

  switch (request.algorithm) {
    case 'fcfs':
      return simulateFcfs(indexed)
    case 'sjf':
      return simulateNonPreemptive(indexed, (a, b) => a.burstTime - b.burstTime)
    case 'priority':
      return simulateNonPreemptive(indexed, (a, b) => a.priority - b.priority)
    case 'srtf':
      return simulatePreemptive(indexed, (a, b, rem) => rem[a.index] - rem[b.index])
    case 'preemptive-priority':
      return simulatePreemptive(indexed, (a, b) => a.priority - b.priority)
    case 'rr':
      return simulateRoundRobin(indexed, request.timeQuantum)
  }
}

/**
 * Stub simulation client that returns shared fixtures for the default 4-process
 * SRTF/FCFS workloads and computes deterministic fallback results otherwise.
 */
export const runStubSimulation: SimulationClient = async (request) => {
  if (
    request.algorithm === 'srtf' &&
    processesMatch(request.processes, SRTF_FIXTURE.request.processes)
  ) {
    return SRTF_FIXTURE.response
  }

  if (
    request.algorithm === 'fcfs' &&
    processesMatch(request.processes, FCFS_FIXTURE.request.processes)
  ) {
    return FCFS_FIXTURE.response
  }

  return runFallbackScheduler(request)
}
