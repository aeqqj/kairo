import Fastify from 'fastify'
import type { VerifySession } from './features/auth/session'
import { registerSavedRunRoutes } from './features/saved-runs/routes'
import type { SavedRunStore } from './features/saved-runs/store'
import { registerSimulationRoutes, type Scheduler } from './features/simulations/routes'
import { InvalidSimulationRequest } from './features/simulations/schema'
import { simulate, TimelineTooLarge } from './features/simulations/scheduler/simulate'

interface AppOptions {
  scheduler?: Scheduler
  savedRuns?: SavedRunStore
  verifySession?: VerifySession
}

export function buildApp({ scheduler = simulate, savedRuns, verifySession = async () => null }: AppOptions = {}) {
  const app = Fastify()
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof InvalidSimulationRequest) {
      return reply.code(400).send({ errors: error.errors })
    }
    if (error instanceof TimelineTooLarge) {
      return reply.code(400).send({ errors: [{
        path: 'timeQuantum',
        message: 'This run produces too many timeline blocks. Increase the time quantum or reduce burst times.',
      }] })
    }
    if (error instanceof Error && 'statusCode' in error && error.statusCode === 400) {
      return reply.code(400).send({ errors: [{ path: 'request', message: 'Send valid JSON.' }] })
    }
    if (error instanceof Error && 'statusCode' in error && typeof error.statusCode === 'number' && error.statusCode < 500) {
      return reply.code(error.statusCode).send({ message: error.message })
    }
    request.log.error(error)
    return reply.code(500).send({ message: 'The server could not complete the request. Try again.' })
  })
  registerSimulationRoutes(app, scheduler)
  if (savedRuns) registerSavedRunRoutes(app, { store: savedRuns, scheduler, verifySession })
  return app
}
