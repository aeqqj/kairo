import type { Algorithm, ProcessInput, SimulationFieldError, SimulationRequest } from '../../../../shared/contracts/simulation'

const algorithms = new Set<Algorithm>(['fcfs', 'sjf', 'srtf', 'priority', 'rr', 'preemptive-priority'])
const processFields = { arrivalTime: 0, burstTime: 1, priority: 1 } as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isAlgorithm(value: unknown): value is Algorithm {
  return typeof value === 'string' && algorithms.has(value as Algorithm)
}

function wholeNumber(value: unknown, minimum: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum
}

export class InvalidSimulationRequest extends Error {
  constructor(readonly errors: SimulationFieldError[]) {
    super('Check the simulation inputs and try again.')
  }
}

export function parseSimulationRequest(body: unknown): SimulationRequest {
  if (!isRecord(body)) {
    throw new InvalidSimulationRequest([{ path: 'request', message: 'Send a simulation request object.' }])
  }

  const errors: SimulationFieldError[] = []
  const { algorithm, timeQuantum } = body
  if (!isAlgorithm(algorithm)) {
    errors.push({ path: 'algorithm', message: 'Choose a supported scheduling algorithm.' })
  }
  if (algorithm === 'rr' && !wholeNumber(timeQuantum, 1)) {
    errors.push({ path: 'timeQuantum', message: 'Enter a whole number of at least 1.' })
  }

  const processes: ProcessInput[] = []
  if (!Array.isArray(body.processes) || body.processes.length < 1 || body.processes.length > 10) {
    errors.push({ path: 'processes', message: 'Enter between 1 and 10 processes.' })
  } else {
    for (const [index, input] of body.processes.entries()) {
      const process = { arrivalTime: 0, burstTime: 0, priority: 0 }
      for (const field of Object.keys(processFields) as Array<keyof ProcessInput>) {
        const value = isRecord(input) ? input[field] : undefined
        if (wholeNumber(value, processFields[field])) {
          process[field] = value
        } else {
          errors.push({
            path: `processes[${index}].${field}`,
            message: `Enter a whole number of at least ${processFields[field]}.`,
          })
        }
      }
      processes.push(process)
    }
  }

  if (errors.length) throw new InvalidSimulationRequest(errors)

  // Every work-conserving algorithm finishes at the same clock value.
  const arrivals = [...processes].sort((a, b) => a.arrivalTime - b.arrivalTime)
  const completion = arrivals.reduce((clock, p) => Math.max(clock, p.arrivalTime) + p.burstTime, 0)
  if (!Number.isSafeInteger(completion)) {
    throw new InvalidSimulationRequest([{ path: 'processes', message: 'The total simulation time is too large.' }])
  }

  return algorithm === 'rr'
    ? { algorithm, processes, timeQuantum: timeQuantum as number }
    : { algorithm: algorithm as Exclude<Algorithm, 'rr'>, processes }
}
