import type { FastifyInstance } from 'fastify'
import type { SimulationRequest, SimulationResponse } from '../../../../shared/contracts/simulation'
import { parseSimulationRequest } from './schema'

export type Scheduler = (request: SimulationRequest) => SimulationResponse | Promise<SimulationResponse>

export function registerSimulationRoutes(app: FastifyInstance, scheduler: Scheduler) {
  app.post('/api/simulations', async (request) => scheduler(parseSimulationRequest(request.body)))
}
