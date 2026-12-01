import type { SimulationFieldError, SimulationRequest, SimulationResponse } from '../../../shared/contracts/simulation'

export type SimulationClient = (request: SimulationRequest, signal?: AbortSignal) => Promise<SimulationResponse>

class SimulationRequestError extends Error {
  constructor(message: string, readonly errors: SimulationFieldError[] = []) {
    super(message)
  }
}

export const runSimulationRequest: SimulationClient = async (request, signal) => {
  const response = await fetch('/api/simulations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    signal,
  })

  if (!response.ok) {
    const body = await response.json().catch(() => null) as { errors?: SimulationFieldError[] } | null
    const errors = response.status === 400 && Array.isArray(body?.errors) ? body.errors : []
    throw new SimulationRequestError(errors[0]?.message ?? 'The run could not start. Try again.', errors)
  }

  return response.json()
}
