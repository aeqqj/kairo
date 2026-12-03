import type {
  ProcessResult,
  SimulationRequest,
  SimulationResponse,
  TimelineBlock,
} from '../contracts/simulation'
import {
  compareByArrivalThenIndex,
  indexProcesses,
  mergeTimeline,
  preemptivePriorityTimeline,
  roundRobinTimeline,
  srtfTimeline,
  TimelineTooLarge,
  type IndexedProcess,
} from './preemptive'

export {
  preemptivePriorityTimeline,
  roundRobinTimeline,
  srtfTimeline,
  TimelineTooLarge,
}

function buildResponse(
  processes: IndexedProcess[],
  rawTimeline: TimelineBlock[],
): SimulationResponse {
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

  const results: ProcessResult[] = processes.map((p) => {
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

function simulateFcfs(processes: IndexedProcess[]): TimelineBlock[] {
  const ordered = [...processes].sort(compareByArrivalThenIndex)
  const timeline: TimelineBlock[] = []
  let clock = 0

  for (const p of ordered) {
    if (clock < p.arrivalTime) {
      timeline.push({ processId: null, start: clock, end: p.arrivalTime })
      clock = p.arrivalTime
    }
    const end = clock + p.burstTime
    timeline.push({ processId: p.processId, start: clock, end })
    clock = end
  }

  return timeline
}

function simulateNonPreemptive(
  processes: IndexedProcess[],
  compareCandidates: (a: IndexedProcess, b: IndexedProcess) => number,
): TimelineBlock[] {
  const remaining = new Set(processes.map((p) => p.index))
  const timeline: TimelineBlock[] = []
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
    const end = clock + chosen.burstTime
    timeline.push({ processId: chosen.processId, start: clock, end })
    remaining.delete(chosen.index)
    clock = end
  }

  return timeline
}

export function simulate(request: SimulationRequest): SimulationResponse {
  const indexed = indexProcesses(request.processes)

  let timeline: TimelineBlock[]
  switch (request.algorithm) {
    case 'fcfs':
      timeline = simulateFcfs(indexed)
      break
    case 'sjf':
      timeline = simulateNonPreemptive(indexed, (a, b) => a.burstTime - b.burstTime)
      break
    case 'priority':
      timeline = simulateNonPreemptive(indexed, (a, b) => a.priority - b.priority)
      break
    case 'srtf':
      timeline = srtfTimeline(request.processes)
      break
    case 'preemptive-priority':
      timeline = preemptivePriorityTimeline(request.processes)
      break
    case 'rr':
      timeline = roundRobinTimeline(request.processes, request.timeQuantum)
      break
  }

  return buildResponse(indexed, timeline)
}
