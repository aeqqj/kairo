import type { Algorithm, ProcessInput } from '../../../shared/contracts/simulation'

export type ProcessField = keyof ProcessInput
export type ProcessDraft = Record<ProcessField, string>

export interface WorkloadDraft {
  processes: ProcessDraft[]
  algorithm: Algorithm
  timeQuantum: string
}

export type FieldErrors = Partial<Record<string, string>>
export type WorkloadPlacement = 'docked' | 'hidden' | 'drawer'
