import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyReply } from 'fastify'
import { SNAPSHOT_VERSION } from '../../../../shared/contracts/saved-run'
import { verifiedIdentity, type VerifiedIdentity, type VerifySession } from '../auth/session'
import type { Scheduler } from '../simulations/routes'
import { parseSimulationRequest } from '../simulations/schema'
import type { SavedRunStore } from './store'

declare module 'fastify' {
  interface FastifyRequest {
    savedRunIdentity?: VerifiedIdentity | null
  }
}

function notFound(reply: FastifyReply) {
  return reply.code(404).send({ message: 'This saved run could not be found.' })
}

export function registerSavedRunRoutes(
  app: FastifyInstance,
  { store, scheduler, verifySession }: { store: SavedRunStore; scheduler: Scheduler; verifySession: VerifySession },
) {
  app.register(async (routes) => {
    routes.decorateRequest('savedRunIdentity', null)
    routes.addHook('onRequest', async (request, reply) => {
      request.savedRunIdentity = await verifiedIdentity(request.headers.authorization, verifySession)
      reply.header('Cache-Control', 'no-store')
      if (!request.savedRunIdentity) {
        return reply.code(401).send({ message: 'Sign in to access saved runs.' })
      }
    })

    routes.post('/api/runs', async (request, reply) => {
      const ownerId = request.savedRunIdentity!.ownerId
      const key = request.headers['idempotency-key']
      if (typeof key !== 'string' || !/^[a-zA-Z0-9._-]{1,128}$/.test(key)) {
        return reply.code(400).send({ message: 'Provide an Idempotency-Key header of 1 to 128 characters.' })
      }
      const existing = await store.findByKey(ownerId, key)
      if (existing) return reply.code(201).send(existing)

      const workload = parseSimulationRequest(request.body)
      const response = await scheduler(workload)
      const saved = await store.save(ownerId, key, {
        runId: randomUUID(),
        createdAt: new Date().toISOString(),
        snapshotVersion: SNAPSHOT_VERSION,
        request: workload,
        response,
      })
      return reply.code(201).send(saved)
    })

    routes.get('/api/runs', async (request) => ({
      runs: await store.list(request.savedRunIdentity!.ownerId),
    }))

    routes.get<{ Params: { runId: string } }>('/api/runs/:runId', async (request, reply) => {
      const saved = await store.get(request.savedRunIdentity!.ownerId, request.params.runId)
      return saved ?? notFound(reply)
    })

    routes.delete<{ Params: { runId: string } }>('/api/runs/:runId', async (request, reply) => {
      const deleted = await store.delete(request.savedRunIdentity!.ownerId, request.params.runId)
      return deleted ? reply.code(204).send() : notFound(reply)
    })
  })
}
