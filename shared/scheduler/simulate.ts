import type {
  Algorithm,
  ProcessInput,
  ProcessResult,
  SimulationRequest,
  SimulationResponse,
  TimelineBlock,
} from '../contracts/simulation'
import {
  compareByArrivalThenIndex,
  fcfsTimeline,
  indexProcesses,
  priorityTimeline,
  sjfTimeline,
  type IndexedProcess,
} from './run-to-completion'

export { fcfsTimeline, priorityTimeline, sjfTimeline }

const MAX_TIMELINE_BLOCKS = 10_000

export class TimelineTooLarge extends Error {}

export type AlgorithmTimeline = (request: SimulationRequest) => TimelineBlock[]

export type AlgorithmRegistry = Record<Algorithm, AlgorithmTimeline>

export function mergeTimeline(blocks: TimelineBlock[]): TimelineBlock[] {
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

export function buildSimulationResponse(
  processes: ProcessInput[],
  rawTimeline: TimelineBlock[],
): SimulationResponse {
  const indexed = indexProcesses(processes)
  const timeline = mergeTimeline(rawTimeline)
  const firstStarts = new Map<string, number>()
  const completionTimes = new Map<string, number>()

  for (const block of timeline) {
    if (block.processId === null) continue
    if (!firstStarts.has(block.processId)) {
      firstStarts.set(block.processId, block.start)
    }
    completionTimes.set(block.processId, block.end)
  }

  const results: ProcessResult[] = indexed.map((p) => {
    const completionTime = completionTimes.get(p.processId) ?? p.arrivalTime
    const firstStart = firstStarts.get(p.processId) ?? p.arrivalTime
    const turnaroundTime = completionTime - p.arrivalTime
    const waitingTime = turnaroundTime - p.burstTime
    const responseTime = firstStart - p.arrivalTime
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
    timeline,
    results,
    averages: {
      turnaroundTime: count > 0 ? totalTurnaround / count : 0,
      waitingTime: count > 0 ? totalWaiting / count : 0,
    },
  }
}

function buildPreemptiveTimeline(
  processes: IndexedProcess[],
  compareMetric: (a: IndexedProcess, b: IndexedProcess, remainingTime: number[]) => number,
): TimelineBlock[] {
  const remainingTime = processes.map((p) => p.burstTime)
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

    const nextArrival = Math.min(...processes.filter((p) => p.arrivalTime > clock).map((p) => p.arrivalTime))
    const duration = Math.min(remainingTime[current.index], nextArrival - clock)
    timeline.push({ processId: current.processId, start: clock, end: clock + duration })
    remainingTime[current.index] -= duration
    clock += duration

    if (remainingTime[current.index] === 0) {
      finishedCount += 1
      current = null
    }
  }

  return mergeTimeline(timeline)
}

function buildRoundRobinTimeline(
  processes: IndexedProcess[],
  rawQuantum: number,
): TimelineBlock[] {
  const quantum = Math.max(1, Math.floor(rawQuantum))
  const remainingTime = processes.map((p) => p.burstTime)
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

    let slice = Math.min(quantum, remainingTime[idx])
    if (readyQueue.length === 0) {
      const nextArrival = Math.min(...processes.filter((proc) => proc.arrivalTime > clock).map((proc) => proc.arrivalTime))
      // A lone process can run uninterrupted through the first quantum ending at or after an arrival.
      const nextBoundary = Math.ceil((nextArrival - clock) / quantum) * quantum
      slice = Math.min(nextBoundary, remainingTime[idx])
    }
    const end = clock + slice
    const previous = timeline.at(-1)
    if (previous?.processId === p.processId) {
      previous.end = end
    } else {
      if (timeline.length >= MAX_TIMELINE_BLOCKS) throw new TimelineTooLarge()
      timeline.push({ processId: p.processId, start: clock, end })
    }
    remainingTime[idx] -= slice

    // New arrivals at or before the quantum boundary join before the expired process requeues.
    enqueueArrivalsThrough(clock, end)
    clock = end

    if (remainingTime[idx] === 0) {
      finishedCount += 1
    } else {
      readyQueue.push(idx)
      inQueue[idx] = true
    }
  }

  return mergeTimeline(timeline)
}

const defaultAlgorithms: AlgorithmRegistry = {
  fcfs: (request) => fcfsTimeline(request.processes),
  sjf: (request) => sjfTimeline(request.processes),
  priority: (request) => priorityTimeline(request.processes),
  srtf: (request) =>
    buildPreemptiveTimeline(
      indexProcesses(request.processes),
      (a, b, rem) => rem[a.index] - rem[b.index],
    ),
  'preemptive-priority': (request) =>
    buildPreemptiveTimeline(
      indexProcesses(request.processes),
      (a, b) => a.priority - b.priority,
    ),
  rr: (request) =>
    buildRoundRobinTimeline(
      indexProcesses(request.processes),
      request.algorithm === 'rr' ? request.timeQuantum : 1,
    ),
}

export function createScheduler(
  algorithms: Partial<AlgorithmRegistry> = {},
): (request: SimulationRequest) => SimulationResponse {
  const registry: AlgorithmRegistry = { ...defaultAlgorithms, ...algorithms }
  return (request) => buildSimulationResponse(request.processes, registry[request.algorithm](request))
}

export const simulate = createScheduler()
