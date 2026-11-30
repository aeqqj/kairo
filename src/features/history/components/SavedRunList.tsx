import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import type { SavedRunSummary } from '../../../../shared/contracts/saved-run'
import { ALGORITHM_LABELS } from '../api'

export interface SavedRunListProps {
  runs: SavedRunSummary[]
  selectedRunId: string | null
  deletingRunId?: string | null
  onSelect: (runId: string) => void
  onDelete: (runId: string) => Promise<void> | void
}

function formatSavedDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function SavedRunList({
  runs,
  selectedRunId,
  deletingRunId = null,
  onSelect,
  onDelete,
}: SavedRunListProps) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null)

  if (runs.length === 0) {
    return (
      <div className="border border-line bg-paper p-5 text-[15px] text-muted">
        No saved runs yet.
      </div>
    )
  }

  return (
    <ul className="divide-y divide-line border border-line bg-paper" aria-label="Saved runs">
      {runs.map((run) => {
        const isSelected = run.runId === selectedRunId
        const isConfirming = confirmingId === run.runId
        const isDeleting = deletingRunId === run.runId
        const processLabel = run.processCount === 1 ? '1 process' : `${run.processCount} processes`

        return (
          <li
            key={run.runId}
            className={`p-4 transition-colors ${isSelected ? 'bg-paper-selected' : 'bg-paper hover:bg-paper-field'}`}
          >
            <div className="flex items-start justify-between gap-3">
              <button
                type="button"
                aria-current={isSelected ? 'true' : undefined}
                className="min-w-0 flex-1 text-left"
                onClick={() => onSelect(run.runId)}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-bold uppercase text-ink">
                    {ALGORITHM_LABELS[run.algorithm]}
                  </span>
                  <span className="border border-line bg-paper-field px-2 py-0.5 text-[13px] text-muted">
                    {processLabel}
                  </span>
                </div>
                <p className="mt-1.5 text-[13px] text-muted">
                  {formatSavedDate(run.createdAt)}
                </p>
                <div className="mt-2 flex flex-wrap gap-4 text-sm text-ink">
                  <span>
                    Avg TAT <span className="font-bold">{run.averages.turnaroundTime.toFixed(2)}</span>
                  </span>
                  <span>
                    Avg WT <span className="font-bold">{run.averages.waitingTime.toFixed(2)}</span>
                  </span>
                </div>
              </button>

              {!isConfirming && (
                <button
                  type="button"
                  aria-label={`Delete ${ALGORITHM_LABELS[run.algorithm]} run from ${formatSavedDate(run.createdAt)}`}
                  disabled={isDeleting}
                  className="grid size-9 shrink-0 place-items-center border border-line bg-paper-field text-muted hover:border-accent hover:text-accent disabled:opacity-40"
                  onClick={() => setConfirmingId(run.runId)}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              )}
            </div>

            {isConfirming && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-sm">
                <span className="font-bold text-accent">Delete this run?</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={isDeleting}
                    className="h-9 border border-line bg-paper-field px-3 font-bold text-ink hover:bg-paper-selected disabled:opacity-40"
                    onClick={() => setConfirmingId(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isDeleting}
                    className="h-9 border border-accent bg-accent px-3 font-bold text-paper-field hover:opacity-90 disabled:opacity-60"
                    onClick={() => {
                      setConfirmingId(null)
                      void onDelete(run.runId)
                    }}
                  >
                    {isDeleting ? 'Deleting…' : 'Confirm'}
                  </button>
                </div>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
