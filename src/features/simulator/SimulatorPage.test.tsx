// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { simulate } from '../../../server/src/features/simulations/scheduler/simulate'
import type { SimulationRequest } from '../../../shared/contracts/simulation'
import { SRTF_FIXTURE } from '../../shared/fixtures/simulation-fixtures'
import { AuthProvider, createStubAuthClient } from '../account/api'
import { SignInPage } from '../account/SignInPage'
import { SAMPLE_SAVED_RUNS } from '../history/api'
import { SimulatorPage } from './SimulatorPage'

const fetchSimulation = vi.fn(async (_url: string, init: RequestInit) => {
  const request: SimulationRequest = JSON.parse(String(init.body))
  return Response.json(simulate(request))
})

beforeEach(() => {
  fetchSimulation.mockClear()
  vi.stubGlobal('fetch', fetchSimulation)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function CompareProbe() {
  const location = useLocation()
  const state = location.state as { request?: SimulationRequest } | null
  return (
    <div data-testid="compare-probe">
      {state?.request?.algorithm}:{state?.request?.processes.length}
    </div>
  )
}

function renderSimulator(initialEntries: Array<string | { pathname: string; state?: unknown }> = ['/'], initialUser: { id: string; email: string } | null = null) {
  const client = createStubAuthClient()
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider client={client} initialUser={initialUser}>
        <Routes>
          <Route path="/" element={<SimulatorPage />} />
          <Route path="/compare" element={<CompareProbe />} />
          <Route
            path="/sign-in"
            element={<SignInPage />}
          />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('SimulatorPage integration', () => {
  it('hides docked workload during running playback and restores it with results and exports when completed', async () => {
    const user = userEvent.setup()
    renderSimulator()

    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Run simulation' }))

    await waitFor(() => {
      expect(screen.getByTestId('trace-panel')).toHaveAttribute('data-phase', 'running')
    })

    expect(screen.getByTestId('live-status-panels')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Run simulation' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('results-panel')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Skip to end' }))

    await waitFor(() => {
      expect(screen.getByTestId('trace-panel')).toHaveAttribute('data-phase', 'completed')
    })

    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeInTheDocument()
    expect(screen.getByTestId('results-panel')).toBeInTheDocument()
    expect(screen.getByTestId('export-controls')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Compare' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save run' })).toBeInTheDocument()
    expect(screen.getByTestId('avg-turnaround')).toHaveTextContent('5.25')
    expect(screen.getByTestId('avg-waiting')).toHaveTextContent('1.75')
  })

  it('navigates to /compare with the submitted request even after editing the draft', async () => {
    const user = userEvent.setup()
    renderSimulator()

    await user.click(screen.getByRole('button', { name: 'Run simulation' }))
    await waitFor(() => {
      expect(screen.getByTestId('trace-panel')).toHaveAttribute('data-phase', 'running')
    })
    await user.click(screen.getByRole('button', { name: 'Skip to end' }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Compare' })).toBeInTheDocument()
    })

    // Edit draft algorithm after run completed
    await user.selectOptions(screen.getByLabelText('Algorithm'), 'fcfs')
    await user.click(screen.getByRole('button', { name: 'Compare' }))

    expect(screen.getByTestId('compare-probe')).toHaveTextContent('srtf:4')
  })

  it('posts an FCFS run once and retries a failed request without losing the draft', async () => {
    const user = userEvent.setup()
    fetchSimulation.mockRejectedValueOnce(new Error('Offline'))
    renderSimulator()
    await user.selectOptions(screen.getByLabelText('Algorithm'), 'fcfs')
    await user.click(screen.getByRole('button', { name: 'Run simulation' }))
    expect(await screen.findByText('The run could not start. Try again.')).toBeInTheDocument()
    expect(screen.getByLabelText('Algorithm')).toHaveValue('fcfs')
    expect(fetchSimulation).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByRole('button', { name: 'Skip to end' })
    await user.click(screen.getByRole('button', { name: 'Skip to end' }))
    expect(await screen.findByTestId('avg-turnaround')).toHaveTextContent('5.75')
    expect(fetchSimulation).toHaveBeenCalledTimes(2)
    expect(fetchSimulation.mock.calls[1][0]).toBe('/api/simulations')
    expect(JSON.parse(String(fetchSimulation.mock.calls[1][1].body))).toEqual({
      ...SRTF_FIXTURE.request,
      algorithm: 'fcfs',
    })
  })

  it('clears results on Reset even if a previous response arrives later', async () => {
    const user = userEvent.setup()
    let finish: (response: Response) => void = () => undefined
    fetchSimulation.mockImplementationOnce(() => new Promise<Response>((resolve) => {
      finish = resolve
    }))
    renderSimulator()
    await user.click(screen.getByRole('button', { name: 'Run simulation' }))
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(fetchSimulation.mock.calls[0][1].signal?.aborted).toBe(true)
    await act(async () => finish(Response.json(SRTF_FIXTURE.response)))
    expect(screen.getByTestId('trace-panel')).toHaveAttribute('data-phase', 'setup')
    expect(screen.queryByTestId('results-panel')).not.toBeInTheDocument()
  })

  it('redirects guests to /sign-in on Save run and saves directly when signed in', async () => {
    const user = userEvent.setup()
    renderSimulator(['/'], { id: 'u1', email: 'student@kairo.dev' })

    await user.click(screen.getByRole('button', { name: 'Run simulation' }))
    await waitFor(() => {
      expect(screen.getByTestId('trace-panel')).toHaveAttribute('data-phase', 'running')
    })
    await user.click(screen.getByRole('button', { name: 'Skip to end' }))

    await user.click(screen.getByRole('button', { name: 'Save run' }))

    await waitFor(() => {
      expect(screen.getByText('Run saved to history.')).toBeInTheDocument()
    })
  })

  it('sends guest to /sign-in when clicking Save run', async () => {
    const user = userEvent.setup()
    renderSimulator()

    await user.click(screen.getByRole('button', { name: 'Run simulation' }))
    await waitFor(() => {
      expect(screen.getByTestId('trace-panel')).toHaveAttribute('data-phase', 'running')
    })
    await user.click(screen.getByRole('button', { name: 'Skip to end' }))

    await user.click(screen.getByRole('button', { name: 'Save run' }))

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    })
    expect(screen.getByText('Sign in to save your completed run.')).toBeInTheDocument()
  })

  it('loads a savedRun from location state directly into the completed view', async () => {
    const savedRun = SAMPLE_SAVED_RUNS[0]
    renderSimulator([{ pathname: '/', state: { savedRun } }])

    await waitFor(() => {
      expect(screen.getByTestId('trace-panel')).toHaveAttribute('data-phase', 'completed')
    })

    expect(screen.getByTestId('results-panel')).toBeInTheDocument()
    expect(screen.getByTestId('avg-turnaround')).toHaveTextContent(
      SRTF_FIXTURE.response.averages.turnaroundTime.toFixed(2),
    )
    expect(screen.getByTestId('avg-waiting')).toHaveTextContent(
      SRTF_FIXTURE.response.averages.waitingTime.toFixed(2),
    )
  })
})
