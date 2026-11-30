import { toBlob, toPng } from 'html-to-image'
import { jsPDF } from 'jspdf'
import type {
  SimulationRequest,
  SimulationResponse,
  TimelineBlock,
} from '../../../shared/contracts/simulation'
import { algorithms } from './workload'

export type ClipboardWriteText = (text: string) => Promise<void>
export type ClipboardWriteItems = (items: ClipboardItem[]) => Promise<void>

const CHART_EXPORT_OPTIONS = {
  backgroundColor: '#f4efe6',
  pixelRatio: 2,
} as const

function formatBlockLabel(block: TimelineBlock): string {
  const label = block.processId ?? 'Idle'
  return `${block.start}-${block.end}: ${label}`
}

function formatAlgorithmLine(request: SimulationRequest): string {
  const name = algorithms[request.algorithm]
  if (request.algorithm === 'rr') {
    return `${name} (${request.algorithm.toUpperCase()}, Time Quantum = ${request.timeQuantum})`
  }
  return `${name} (${request.algorithm.toUpperCase()})`
}

function triggerDownload(url: string, filename: string): void {
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

function escapeCsvCell(value: string | number): string {
  const str = String(value)
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * Builds a pasteable explanation prompt containing the algorithm, original workload,
 * timeline blocks (including Idle intervals), per-process metrics, and averages.
 */
export function buildExplanationPrompt(
  request: SimulationRequest,
  response: SimulationResponse,
): string {
  const workloadLines = request.processes.map(
    (proc, index) =>
      `- P${index + 1}: Arrival = ${proc.arrivalTime}, Burst = ${proc.burstTime}, Priority = ${proc.priority}`,
  )

  const timelineLines = response.timeline.map(
    (block) => `- ${formatBlockLabel(block)}`,
  )

  const tableHeader = 'Process | Arrival | Burst | Completion | Turnaround | Waiting | Response'
  const tableDivider = '------- | ------- | ----- | ---------- | ---------- | ------- | --------'
  const tableRows = response.results.map((row) =>
    [
      row.processId,
      row.arrivalTime,
      row.burstTime,
      row.completionTime,
      row.turnaroundTime,
      row.waitingTime,
      row.responseTime,
    ].join(' | '),
  )

  const sections = [
    'Explain this CPU scheduling simulation run step by step, including why each dispatch, preemption, or Idle interval occurred and how the turnaround, waiting, and response times were derived.',
    '',
    `Algorithm: ${formatAlgorithmLine(request)}`,
    '',
    'Workload:',
    ...workloadLines,
    '',
    'Timeline:',
    ...timelineLines,
    '',
    'Results:',
    tableHeader,
    tableDivider,
    ...tableRows,
    '',
    'Averages:',
    `- Average Turnaround Time: ${response.averages.turnaroundTime.toFixed(2)}`,
    `- Average Waiting Time: ${response.averages.waitingTime.toFixed(2)}`,
  ]

  return sections.join('\n')
}

/**
 * Builds a CSV string with headers and one row per process in input order.
 */
export function buildResultsCsv(response: SimulationResponse): string {
  const header = 'Process,Arrival,Burst,Completion,Turnaround,Waiting,Response'
  const rows = response.results.map((row) =>
    [
      row.processId,
      row.arrivalTime,
      row.burstTime,
      row.completionTime,
      row.turnaroundTime,
      row.waitingTime,
      row.responseTime,
    ]
      .map(escapeCsvCell)
      .join(','),
  )
  return [header, ...rows].join('\n')
}

export function downloadResultsCsv(
  response: SimulationResponse,
  filename = 'kairo-results.csv',
): void {
  const csv = buildResultsCsv(response)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  try {
    triggerDownload(url, filename)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function exportChartPng(
  element: HTMLElement,
  filename = 'kairo-timeline.png',
): Promise<void> {
  const dataUrl = await toPng(element, CHART_EXPORT_OPTIONS)
  triggerDownload(dataUrl, filename)
}

export async function copyChartImage(
  element: HTMLElement,
  clipboardWrite?: ClipboardWriteItems,
): Promise<void> {
  const blob = await toBlob(element, CHART_EXPORT_OPTIONS)
  if (!blob) {
    throw new Error('Unable to render chart image.')
  }

  if (typeof ClipboardItem === 'undefined') {
    throw new Error('Clipboard image writing is not supported in this browser.')
  }

  const write =
    clipboardWrite ??
    ((items: ClipboardItem[]) => {
      if (!navigator.clipboard || typeof navigator.clipboard.write !== 'function') {
        return Promise.reject(new Error('Clipboard API is unavailable.'))
      }
      return navigator.clipboard.write(items)
    })

  const item = new ClipboardItem({ [blob.type || 'image/png']: blob })
  await write([item])
}

export async function copyExplanationPrompt(
  request: SimulationRequest,
  response: SimulationResponse,
  clipboardWriteText?: ClipboardWriteText,
): Promise<void> {
  const prompt = buildExplanationPrompt(request, response)
  const writeText =
    clipboardWriteText ??
    ((text: string) => {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        return Promise.reject(new Error('Clipboard API is unavailable.'))
      }
      return navigator.clipboard.writeText(text)
    })

  await writeText(prompt)
}

export async function exportResultsPdf(
  request: SimulationRequest,
  response: SimulationResponse,
  chartElement?: HTMLElement | null,
  filename = 'kairo-results.pdf',
): Promise<void> {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const margin = 40
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const contentWidth = pageWidth - margin * 2
  let y = margin

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - margin) {
      doc.addPage()
      y = margin
    }
  }

  doc.setFont('courier', 'bold')
  doc.setFontSize(14)
  doc.text('KAIRO // SIMULATION RESULTS', margin, y)
  y += 20

  doc.setFont('courier', 'normal')
  doc.setFontSize(10)
  doc.text(`Algorithm: ${formatAlgorithmLine(request)}`, margin, y)
  y += 20

  // Workload section
  ensureSpace(24 + request.processes.length * 14)
  doc.setFont('courier', 'bold')
  doc.text('WORKLOAD', margin, y)
  y += 14
  doc.setFont('courier', 'normal')
  for (let i = 0; i < request.processes.length; i++) {
    const p = request.processes[i]
    doc.text(
      `P${i + 1}: Arrival=${p.arrivalTime}  Burst=${p.burstTime}  Priority=${p.priority}`,
      margin,
      y,
    )
    y += 13
  }
  y += 10

  // Optional rendered chart image
  if (chartElement) {
    try {
      const dataUrl = await toPng(chartElement, CHART_EXPORT_OPTIONS)
      const rect = chartElement.getBoundingClientRect()
      const aspect = rect.width > 0 && rect.height > 0 ? rect.height / rect.width : 0.35
      const imgWidth = contentWidth
      const imgHeight = Math.min(220, Math.max(80, imgWidth * aspect))
      ensureSpace(imgHeight + 24)
      doc.setFont('courier', 'bold')
      doc.text('TIMELINE CHART', margin, y)
      y += 10
      doc.addImage(dataUrl, 'PNG', margin, y, imgWidth, imgHeight)
      y += imgHeight + 16
    } catch {
      // Fall back to the explicit text trace below when chart capture fails
    }
  }

  // Explicit trace including Idle gaps
  ensureSpace(24 + response.timeline.length * 14)
  doc.setFont('courier', 'bold')
  doc.text('EXECUTION TRACE', margin, y)
  y += 14
  doc.setFont('courier', 'normal')
  for (const block of response.timeline) {
    ensureSpace(14)
    doc.text(formatBlockLabel(block), margin, y)
    y += 13
  }
  y += 10

  // Results table
  ensureSpace(40 + response.results.length * 14)
  doc.setFont('courier', 'bold')
  doc.text('PROCESS METRICS', margin, y)
  y += 14

  const columns = [
    { label: 'Proc', x: margin },
    { label: 'Arr', x: margin + 60 },
    { label: 'Burst', x: margin + 120 },
    { label: 'Comp', x: margin + 190 },
    { label: 'Turn', x: margin + 260 },
    { label: 'Wait', x: margin + 330 },
    { label: 'Resp', x: margin + 400 },
  ]
  for (const col of columns) {
    doc.text(col.label, col.x, y)
  }
  y += 12
  doc.setFont('courier', 'normal')
  for (const row of response.results) {
    ensureSpace(14)
    const values = [
      row.processId,
      String(row.arrivalTime),
      String(row.burstTime),
      String(row.completionTime),
      String(row.turnaroundTime),
      String(row.waitingTime),
      String(row.responseTime),
    ]
    columns.forEach((col, index) => {
      doc.text(values[index], col.x, y)
    })
    y += 13
  }
  y += 12

  // Averages
  ensureSpace(36)
  doc.setFont('courier', 'bold')
  doc.text(
    `Average Turnaround Time: ${response.averages.turnaroundTime.toFixed(2)}`,
    margin,
    y,
  )
  y += 14
  doc.text(
    `Average Waiting Time: ${response.averages.waitingTime.toFixed(2)}`,
    margin,
    y,
  )

  doc.save(filename)
}
