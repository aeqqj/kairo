import { useState } from 'react'
import { Copy, Download, FileSpreadsheet, FileText, Image as ImageIcon } from 'lucide-react'
import type { SimulationRequest, SimulationResponse } from '../../../../shared/contracts/simulation'
import {
  copyChartImage,
  copyExplanationPrompt,
  downloadResultsCsv,
  exportChartPng,
  exportResultsPdf,
} from '../exports'

type ExportAction = 'prompt' | 'chart-image' | 'pdf' | 'csv' | 'png'

export interface ExportControlsProps {
  request: SimulationRequest
  response: SimulationResponse
  getChartElement: () => HTMLElement | null
  onCopyPrompt?: (request: SimulationRequest, response: SimulationResponse) => Promise<void>
  onCopyChartImage?: (element: HTMLElement) => Promise<void>
  onExportPdf?: (
    request: SimulationRequest,
    response: SimulationResponse,
    chartElement: HTMLElement | null,
  ) => Promise<void>
  onExportCsv?: (response: SimulationResponse) => void | Promise<void>
  onExportPng?: (element: HTMLElement) => Promise<void>
}

const actionBtn =
  'inline-flex h-9 items-center gap-1.5 border border-line bg-paper-field px-3.5 text-sm font-bold text-ink hover:bg-paper-selected disabled:opacity-40'

function formatErrorMessage(actionLabel: string, err: unknown): string {
  const detail = err instanceof Error && err.message ? err.message : 'Unexpected error.'
  return `${actionLabel} failed: ${detail}`
}

export function ExportControls({
  request,
  response,
  getChartElement,
  onCopyPrompt,
  onCopyChartImage,
  onExportPdf,
  onExportCsv,
  onExportPng,
}: ExportControlsProps) {
  const [pendingAction, setPendingAction] = useState<ExportAction | null>(null)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  async function runAction(
    action: ExportAction,
    actionLabel: string,
    successText: string,
    fn: () => void | Promise<void>,
  ) {
    setErrorMessage(null)
    setStatusMessage(null)
    setPendingAction(action)
    try {
      await fn()
      setStatusMessage(successText)
    } catch (err) {
      setErrorMessage(formatErrorMessage(actionLabel, err))
    } finally {
      setPendingAction(null)
    }
  }

  const handleCopyPrompt = () =>
    runAction('prompt', 'Copy prompt', 'Prompt copied to clipboard.', () =>
      onCopyPrompt ? onCopyPrompt(request, response) : copyExplanationPrompt(request, response),
    )

  const handleCopyChartImage = () =>
    runAction('chart-image', 'Copy chart image', 'Chart image copied to clipboard.', () => {
      const element = getChartElement()
      if (!element) {
        throw new Error('Timeline chart is not available.')
      }
      return onCopyChartImage ? onCopyChartImage(element) : copyChartImage(element)
    })

  const handleExportPdf = () =>
    runAction('pdf', 'Export PDF', 'PDF exported.', () => {
      const element = getChartElement()
      return onExportPdf
        ? onExportPdf(request, response, element)
        : exportResultsPdf(request, response, element)
    })

  const handleExportCsv = () =>
    runAction('csv', 'Export CSV', 'CSV exported.', () =>
      onExportCsv ? onExportCsv(response) : downloadResultsCsv(response),
    )

  const handleExportPng = () =>
    runAction('png', 'Export PNG', 'PNG exported.', () => {
      const element = getChartElement()
      if (!element) {
        throw new Error('Timeline chart is not available.')
      }
      return onExportPng ? onExportPng(element) : exportChartPng(element)
    })

  const isBusy = pendingAction !== null

  return (
    <div className="flex flex-col gap-4 font-mono text-ink" data-testid="export-controls">
      <div className="space-y-2">
        <div className="text-[13px] font-bold uppercase text-muted">Explain</div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={actionBtn}
            onClick={handleCopyPrompt}
            disabled={isBusy}
          >
            <Copy size={15} aria-hidden="true" />
            <span>Copy prompt</span>
          </button>
          <button
            type="button"
            className={actionBtn}
            onClick={handleCopyChartImage}
            disabled={isBusy}
          >
            <ImageIcon size={15} aria-hidden="true" />
            <span>Copy chart image</span>
          </button>
        </div>
      </div>

      <div className="space-y-2 border-t border-line pt-3">
        <div className="text-[13px] font-bold uppercase text-muted">Export</div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={actionBtn}
            onClick={handleExportPdf}
            disabled={isBusy}
          >
            <FileText size={15} aria-hidden="true" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            className={actionBtn}
            onClick={handleExportCsv}
            disabled={isBusy}
          >
            <FileSpreadsheet size={15} aria-hidden="true" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            className={actionBtn}
            onClick={handleExportPng}
            disabled={isBusy}
          >
            <Download size={15} aria-hidden="true" />
            <span>PNG</span>
          </button>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="border border-accent bg-paper-selected px-3 py-2 text-sm font-bold text-accent"
        >
          {errorMessage}
        </div>
      )}

      {statusMessage && !errorMessage && (
        <div
          aria-live="polite"
          className="border border-line bg-paper-field px-3 py-2 text-sm text-muted"
        >
          {statusMessage}
        </div>
      )}
    </div>
  )
}
