// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SimulationRequest, SimulationResponse } from '../../../../shared/contracts/simulation'
import { derivePlaybackState, usePlayback } from './usePlayback'

const srtfRequest: SimulationRequest = {
  algorithm: 'srtf',
  processes: [
    { arrivalTime: 2, burstTime: 6, priority: 2 },
    { arrivalTime: 4, burstTime: 2, priority: 1 },
    { arrivalTime: 5, burstTime: 4, priority: 3 },
    { arrivalTime: 16, burstTime: 2, priority: 2 },
  ],
}

const srtfResponse: SimulationResponse = {
  timeline: [
    { processId: null, start: 0, end: 2 },
    { processId: 'P1', start: 2, end: 4 },
    { processId: 'P2', start: 4, end: 6 },
    { processId: 'P1', start: 6, end: 10 },
    { processId: 'P3', start: 10, end: 14 },
    { processId: null, start: 14, end: 16 },
    { processId: 'P4', start: 16, end: 18 },
  ],
  results: [
    { processId: 'P1', arrivalTime: 2, burstTime: 6, completionTime: 10, turnaroundTime: 8, waitingTime: 2, responseTime: 0 },
    { processId: 'P2', arrivalTime: 4, burstTime: 2, completionTime: 6, turnaroundTime: 2, waitingTime: 0, responseTime: 0 },
    { processId: 'P3', arrivalTime: 5, burstTime: 4, completionTime: 14, turnaroundTime: 9, waitingTime: 5, responseTime: 5 },
    { processId: 'P4', arrivalTime: 16, burstTime: 2, completionTime: 18, turnaroundTime: 2, waitingTime: 0, responseTime: 0 },
  ],
  averages: { turnaroundTime: 5.25, waitingTime: 1.75 },
}

describe('derivePlaybackState', () => {
  it('shows Idle, empty ready queue, and next arrival at t=0', () => {
    const state = derivePlaybackState(srtfRequest, srtfResponse, 0)
    expect(state.onCpu).toBeNull()
    expect(state.readyQueue).toEqual([])
    expect(state.nextArrival).toEqual({ time: 2, processIds: ['P1'] })
  })

  it('shows P2 preempting P1 at t=4 with P1 in ready queue and P3 as next arrival', () => {
    const state = derivePlaybackState(srtfRequest, srtfResponse, 4)
    expect(state.onCpu).toEqual({ processId: 'P2', remaining: 2, start: 4, end: 6 })
    expect(state.readyQueue.map((r) => [r.processId, r.remaining])).toEqual([['P1', 4]])
    expect(state.nextArrival).toEqual({ time: 5, processIds: ['P3'] })
  })

  it('shows P1 resumed at t=6 with P3 waiting in ready queue', () => {
    const state = derivePlaybackState(srtfRequest, srtfResponse, 6)
    expect(state.onCpu).toEqual({ processId: 'P1', remaining: 4, start: 6, end: 10 })
    expect(state.readyQueue.map((r) => [r.processId, r.remaining])).toEqual([['P3', 4]])
    expect(state.nextArrival).toEqual({ time: 16, processIds: ['P4'] })
  })

  it('clears onCpu, readyQueue, and nextArrival at completion t=18', () => {
    const state = derivePlaybackState(srtfRequest, srtfResponse, 18)
    expect(state.onCpu).toBeNull()
    expect(state.readyQueue).toEqual([])
    expect(state.nextArrival).toBeNull()
  })
})

describe('usePlayback', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('starts in setup phase when no simulation is provided', () => {
    const { result } = renderHook(() => usePlayback(null, null))
    expect(result.current.phase).toBe('setup')
    expect(result.current.currentTime).toBe(0)
    expect(result.current.isPlaying).toBe(false)
  })

  it('supports stepping forward/back, jumping to end, and replaying from completed', () => {
    const { result } = renderHook(() =>
      usePlayback(srtfRequest, srtfResponse, { autoPlay: false }),
    )

    expect(result.current.phase).toBe('running')
    expect(result.current.totalTime).toBe(18)

    act(() => result.current.stepForward())
    expect(result.current.currentTime).toBe(1)

    act(() => result.current.stepBack())
    expect(result.current.currentTime).toBe(0)

    act(() => result.current.jumpToEnd())
    expect(result.current.currentTime).toBe(18)
    expect(result.current.phase).toBe('completed')
    expect(result.current.isPlaying).toBe(false)

    // Stepping back from completed returns to running
    act(() => result.current.stepBack())
    expect(result.current.currentTime).toBe(17)
    expect(result.current.phase).toBe('running')

    // Jumping to end then pressing play restarts from 0
    act(() => result.current.jumpToEnd())
    act(() => result.current.play())
    expect(result.current.currentTime).toBe(0)
    expect(result.current.isPlaying).toBe(true)
  })

  it('advances time automatically while playing and stops at totalTime', () => {
    const { result } = renderHook(() =>
      usePlayback(srtfRequest, srtfResponse, { autoPlay: true, initialSpeed: 4 }),
    )

    expect(result.current.isPlaying).toBe(true)
    expect(result.current.phase).toBe('running')

    act(() => {
      vi.advanceTimersByTime(5000)
    })

    expect(result.current.currentTime).toBe(18)
    expect(result.current.phase).toBe('completed')
    expect(result.current.isPlaying).toBe(false)
  })
})
