import type {
  ProcessInput,
  SimulationRequest,
  SimulationResponse,
} from '../../../shared/contracts/simulation'

export interface SimulationFixture {
  request: SimulationRequest
  response: SimulationResponse
}

const SHARED_PROCESSES: ProcessInput[] = [
  { arrivalTime: 2, burstTime: 6, priority: 2 },
  { arrivalTime: 4, burstTime: 2, priority: 1 },
  { arrivalTime: 5, burstTime: 4, priority: 3 },
  { arrivalTime: 16, burstTime: 2, priority: 2 },
]

export const SRTF_FIXTURE: SimulationFixture = {
  request: {
    algorithm: 'srtf',
    processes: SHARED_PROCESSES,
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
      {
        processId: 'P1',
        arrivalTime: 2,
        burstTime: 6,
        completionTime: 10,
        turnaroundTime: 8,
        waitingTime: 2,
        responseTime: 0,
      },
      {
        processId: 'P2',
        arrivalTime: 4,
        burstTime: 2,
        completionTime: 6,
        turnaroundTime: 2,
        waitingTime: 0,
        responseTime: 0,
      },
      {
        processId: 'P3',
        arrivalTime: 5,
        burstTime: 4,
        completionTime: 14,
        turnaroundTime: 9,
        waitingTime: 5,
        responseTime: 5,
      },
      {
        processId: 'P4',
        arrivalTime: 16,
        burstTime: 2,
        completionTime: 18,
        turnaroundTime: 2,
        waitingTime: 0,
        responseTime: 0,
      },
    ],
    averages: {
      turnaroundTime: 5.25,
      waitingTime: 1.75,
    },
  },
}

export const FCFS_FIXTURE: SimulationFixture = {
  request: {
    algorithm: 'fcfs',
    processes: SHARED_PROCESSES,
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
      {
        processId: 'P1',
        arrivalTime: 2,
        burstTime: 6,
        completionTime: 8,
        turnaroundTime: 6,
        waitingTime: 0,
        responseTime: 0,
      },
      {
        processId: 'P2',
        arrivalTime: 4,
        burstTime: 2,
        completionTime: 10,
        turnaroundTime: 6,
        waitingTime: 4,
        responseTime: 4,
      },
      {
        processId: 'P3',
        arrivalTime: 5,
        burstTime: 4,
        completionTime: 14,
        turnaroundTime: 9,
        waitingTime: 5,
        responseTime: 5,
      },
      {
        processId: 'P4',
        arrivalTime: 16,
        burstTime: 2,
        completionTime: 18,
        turnaroundTime: 2,
        waitingTime: 0,
        responseTime: 0,
      },
    ],
    averages: {
      turnaroundTime: 5.75,
      waitingTime: 2.25,
    },
  },
}
