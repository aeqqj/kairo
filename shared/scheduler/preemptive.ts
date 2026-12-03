import type { ProcessInput, TimelineBlock } from '../contracts/simulation'

const MAX_TIMELINE_BLOCKS = 10_000

export class TimelineTooLarge extends Error {}

export interface IndexedProcess extends ProcessInput {
  index: number
  processId: string
}

export function indexProcesses(processes: ProcessInput[]): IndexedProcess[] {
  return processes.map((p, index) => ({
    ...p,
    index,
    processId: `P${index + 1}`,
  }))
}

export function compareByArrivalThenIndex(a: IndexedProcess, b: IndexedProcess): number {
  return a.arrivalTime - b.arrivalTime || a.index - b.index
}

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

function buildPreemptiveTimeline(
  processes: ProcessInput[],
  compareMetric: (a: IndexedProcess, b: IndexedProcess, remainingTime: number[]) => number,
): TimelineBlock[] {
  const indexed = indexProcesses(processes)
  const remainingTime = indexed.map((p) => p.burstTime)
  const timeline: TimelineBlock[] = []
  let finishedCount = 0
  let clock = 0
  let current: IndexedProcess | null = null

  while (finishedCount < indexed.length) {
    const arrived = indexed.filter(
      (p) => remainingTime[p.index] > 0 && p.arrivalTime <= clock,
    )

    if (arrived.length === 0) {
      const nextArrival = Math.min(
        ...indexed.filter((p) => remainingTime[p.index] > 0).map((p) => p.arrivalTime),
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

    const nextArrival = Math.min(
      ...indexed.filter((p) => p.arrivalTime > clock).map((p) => p.arrivalTime),
    )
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

export function srtfTimeline(processes: ProcessInput[]): TimelineBlock[] {
  return buildPreemptiveTimeline(processes, (a, b, rem) => rem[a.index] - rem[b.index])
}

export function preemptivePriorityTimeline(processes: ProcessInput[]): TimelineBlock[] {
  return buildPreemptiveTimeline(processes, (a, b) => a.priority - b.priority)
}

export function roundRobinTimeline(
  processes: ProcessInput[],
  timeQuantum: number,
): TimelineBlock[] {
  if (!Number.isSafeInteger(timeQuantum) || timeQuantum < 1) {
    throw new RangeError('Time quantum must be a positive whole number.')
  }

  const indexed = indexProcesses(processes)
  const remainingTime = indexed.map((p) => p.burstTime)
  const inQueue = new Array<boolean>(indexed.length).fill(false)
  const readyQueue: number[] = []
  const timeline: TimelineBlock[] = []
  let finishedCount = 0
  let clock = 0

  const enqueueArrivalsThrough = (fromExclusive: number, toInclusive: number) => {
    const arrivals = indexed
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

  while (finishedCount < indexed.length) {
    if (readyQueue.length === 0) {
      const nextArrival = Math.min(
        ...indexed.filter((p) => remainingTime[p.index] > 0).map((p) => p.arrivalTime),
      )
      timeline.push({ processId: null, start: clock, end: nextArrival })
      const prevClock = clock
      clock = nextArrival
      enqueueArrivalsThrough(prevClock, clock)
      continue
    }

    const idx = readyQueue.shift()!
    inQueue[idx] = false
    const p = indexed[idx]

    let slice = Math.min(timeQuantum, remainingTime[idx])
    if (readyQueue.length === 0) {
      const nextArrival = Math.min(
        ...indexed.filter((proc) => proc.arrivalTime > clock).map((proc) => proc.arrivalTime),
      )
      // A lone process can run uninterrupted through the first quantum ending at or after an arrival.
      const nextBoundary = Math.ceil((nextArrival - clock) / timeQuantum) * timeQuantum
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

    // New arrivals at or before the quantum boundary join in process order before the expired process requeues.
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
