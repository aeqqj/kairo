import type { Algorithm, SimulationRequest, SimulationResponse } from './simulation'

export const SNAPSHOT_VERSION = 1 as const

export interface SavedRunSnapshot {
  runId: string
  createdAt: string
  snapshotVersion: number
  request: SimulationRequest
  response: SimulationResponse
}

export interface SavedRunSummary {
  runId: string
  createdAt: string
  snapshotVersion: number
  algorithm: Algorithm
  processCount: number
  averages: SimulationResponse['averages']
}

export interface SaveRunRequest {
  request: SimulationRequest
}

export type SaveRunResponse = SavedRunSnapshot

export interface ListSavedRunsResponse {
  runs: SavedRunSummary[]
}

export type GetSavedRunResponse = SavedRunSnapshot
