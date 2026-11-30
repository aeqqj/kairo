import { useEffect, useRef, useState } from 'react'
import type { SimulationFieldError, SimulationRequest } from '../../../../shared/contracts/simulation'
import type { FieldErrors, WorkloadDraft } from '../types'
import { validateWorkload } from '../workload'

export type RunSimulation<Result> = (request: SimulationRequest, signal: AbortSignal) => Promise<Result>

function isFieldError(value: unknown): value is SimulationFieldError {
  return typeof value === 'object' && value !== null && 'path' in value && 'message' in value
    && typeof value.path === 'string' && typeof value.message === 'string'
}

function readFieldErrors(error: unknown): FieldErrors {
  if (typeof error !== 'object' || error === null || !('errors' in error) || !Array.isArray(error.errors)) {
    return {}
  }
  return Object.fromEntries(error.errors.filter(isFieldError).map(({ path, message }) => [path, message]))
}

export function useSimulation<Result>(runSimulation: RunSimulation<Result>) {
  const active = useRef<AbortController | null>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [requestError, setRequestError] = useState<string | null>(null)

  useEffect(() => () => active.current?.abort(), [])

  async function run(draft: WorkloadDraft) {
    if (active.current) return

    const validation = validateWorkload(draft)
    setRequestError(null)
    setErrors(validation.errors ?? {})
    if (!validation.request) return

    const request = new AbortController()
    active.current = request
    setIsRunning(true)

    try {
      const response = await runSimulation(validation.request, request.signal)
      if (active.current === request) setResult(response)
    } catch (error) {
      if (active.current !== request) return

      const fields = readFieldErrors(error)
      if (Object.keys(fields).length) setErrors(fields)
      else setRequestError('The run could not start. Try again.')
    } finally {
      if (active.current === request) {
        active.current = null
        setIsRunning(false)
      }
    }
  }

  function reset() {
    active.current?.abort()
    active.current = null
    setIsRunning(false)
    setResult(null)
    setErrors({})
    setRequestError(null)
  }

  function clearFieldError(path: string) {
    setErrors((current) => {
      if (current[path] === undefined) return current
      const next = { ...current }
      delete next[path]
      return next
    })
  }

  return { isRunning, result, errors, requestError, run, reset, clearFieldError }
}
