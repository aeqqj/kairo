import type { SavedRunSnapshot, SavedRunSummary } from '../../../../shared/contracts/saved-run'

export interface SavedRunStore {
  findByKey(ownerId: string, key: string): Promise<SavedRunSnapshot | null>
  save(ownerId: string, key: string, snapshot: SavedRunSnapshot): Promise<SavedRunSnapshot>
  list(ownerId: string): Promise<SavedRunSummary[]>
  get(ownerId: string, runId: string): Promise<SavedRunSnapshot | null>
  delete(ownerId: string, runId: string): Promise<boolean>
}
