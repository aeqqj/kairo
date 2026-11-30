export type Algorithm = 'fcfs' | 'sjf' | 'srtf' | 'priority' | 'rr' | 'preemptive-priority'

export interface ProcessInput {
  arrivalTime: number
  burstTime: number
  priority: number
}

export type SimulationRequest = { processes: ProcessInput[] } & (
  | { algorithm: 'rr'; timeQuantum: number }
  | { algorithm: Exclude<Algorithm, 'rr'> }
)

export interface TimelineBlock {
  processId: string | null
  start: number
  end: number
}

export interface ProcessResult extends Omit<ProcessInput, 'priority'> {
  processId: string
  completionTime: number
  turnaroundTime: number
  waitingTime: number
  responseTime: number
}

export interface SimulationResponse {
  timeline: TimelineBlock[]
  results: ProcessResult[]
  averages: { turnaroundTime: number; waitingTime: number }
}

export interface SimulationFieldError {
  path: string
  message: string
}
