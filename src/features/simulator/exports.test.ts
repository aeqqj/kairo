// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { createElement } from 'react'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SimulationRequest } from '../../../shared/contracts/simulation'
import { SRTF_FIXTURE } from '../../shared/fixtures/simulation-fixtures'
import { ExportControls } from './components/ExportControls'
import {
  buildExplanationPrompt,
  buildResultsCsv,
  copyExplanationPrompt,
} from './exports'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('buildExplanationPrompt', () => {
  it('includes algorithm name, workload, Idle blocks, metrics, and 2-decimal averages', () => {
    const prompt = buildExplanationPrompt(SRTF_FIXTURE.request, SRTF_FIXTURE.response)

    expect(prompt).toContain('Shortest Remaining Time First')
    expect(prompt).toContain('SRTF')
    expect(prompt).toContain('P1: Arrival = 2, Burst = 6, Priority = 2')
    expect(prompt).toContain('P4: Arrival = 16, Burst = 2, Priority = 2')
    expect(prompt).toContain('0-2: Idle')
    expect(prompt).toContain('14-16: Idle')
    expect(prompt).toContain('P3 | 5 | 4 | 14 | 9 | 5 | 5')
    expect(prompt).toContain('Average Turnaround Time: 5.25')
    expect(prompt).toContain('Average Waiting Time: 1.75')
  })

  it('includes the Round Robin time quantum when algorithm is rr', () => {
    const rrRequest: SimulationRequest = {
      algorithm: 'rr',
      timeQuantum: 3,
      processes: SRTF_FIXTURE.request.processes,
    }

    const prompt = buildExplanationPrompt(rrRequest, SRTF_FIXTURE.response)

    expect(prompt).toContain('Round Robin')
    expect(prompt).toContain('Time Quantum = 3')
  })
})

describe('buildResultsCsv', () => {
  it('outputs header and rows in P1..P4 order with P3 waiting=5 and response=5', () => {
    const csv = buildResultsCsv(SRTF_FIXTURE.response)
    const lines = csv.split('\n')

    expect(lines).toHaveLength(5)
    expect(lines[0]).toBe('Process,Arrival,Burst,Completion,Turnaround,Waiting,Response')
    expect(lines[1]).toBe('P1,2,6,10,8,2,0')
    expect(lines[2]).toBe('P2,4,2,6,2,0,0')
    expect(lines[3]).toBe('P3,5,4,14,9,5,5')
    expect(lines[4]).toBe('P4,16,2,18,2,0,0')
  })
})

describe('copyExplanationPrompt', () => {
  it('writes the generated prompt through the provided clipboard writer', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    await copyExplanationPrompt(SRTF_FIXTURE.request, SRTF_FIXTURE.response, writeText)

    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText.mock.calls[0][0]).toContain('Shortest Remaining Time First')
    expect(writeText.mock.calls[0][0]).toContain('0-2: Idle')
  })
})

describe('ExportControls', () => {
  it('renders Explain this run and Export actions', () => {
    const chartEl = document.createElement('div')
    render(
      createElement(ExportControls, {
        request: SRTF_FIXTURE.request,
        response: SRTF_FIXTURE.response,
        getChartElement: () => chartEl,
      }),
    )

    expect(screen.getByText('Explain')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /copy prompt/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /copy chart image/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^pdf$/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^csv$/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^png$/i })).toBeInTheDocument()
  })

  it('shows which action failed on Copy prompt rejection and allows immediate retry', async () => {
    const user = userEvent.setup()
    const onCopyPrompt = vi
      .fn()
      .mockRejectedValueOnce(new Error('Clipboard permission denied'))
      .mockResolvedValueOnce(undefined)

    render(
      createElement(ExportControls, {
        request: SRTF_FIXTURE.request,
        response: SRTF_FIXTURE.response,
        getChartElement: () => document.createElement('div'),
        onCopyPrompt,
      }),
    )

    const copyPromptBtn = screen.getByRole('button', { name: /copy prompt/i })
    await user.click(copyPromptBtn)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Copy prompt failed: Clipboard permission denied')
    expect(copyPromptBtn).not.toBeDisabled()

    await user.click(copyPromptBtn)

    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
    expect(screen.getByText('Prompt copied to clipboard.')).toBeInTheDocument()
    expect(onCopyPrompt).toHaveBeenCalledTimes(2)
  })

  it('shows which action failed on Copy chart image rejection and allows immediate retry', async () => {
    const user = userEvent.setup()
    const onCopyChartImage = vi
      .fn()
      .mockRejectedValueOnce(new Error('Clipboard write blocked'))
      .mockResolvedValueOnce(undefined)

    render(
      createElement(ExportControls, {
        request: SRTF_FIXTURE.request,
        response: SRTF_FIXTURE.response,
        getChartElement: () => document.createElement('div'),
        onCopyChartImage,
      }),
    )

    const copyImageBtn = screen.getByRole('button', { name: /copy chart image/i })
    await user.click(copyImageBtn)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Copy chart image failed: Clipboard write blocked')
    expect(copyImageBtn).not.toBeDisabled()

    await user.click(copyImageBtn)

    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
    expect(screen.getByText('Chart image copied to clipboard.')).toBeInTheDocument()
    expect(onCopyChartImage).toHaveBeenCalledTimes(2)
  })
})
