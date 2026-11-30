import { useCallback, useEffect, useMemo, useState } from 'react'
import type { SimulationRequest, SimulationResponse } from '../../../../shared/contracts/simulation'

export type PlaybackPhase = 'setup' | 'running' | 'completed'

export const PLAYBACK_SPEEDS = [0.5, 1, 2, 4] as const
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number]

export interface ActiveCpuProcess {
  processId: string
  remaining: number
  start: number
  end: number
}

export interface ReadyQueueEntry {
  processId: string
  remaining: number
  arrivalTime: number
  priority: number
}

export interface NextArrivalInfo {
  time: number
  processIds: string[]
}

export interface PlaybackSnapshot {
  onCpu: ActiveCpuProcess | null
  readyQueue: ReadyQueueEntry[]
  nextArrival: NextArrivalInfo | null
}

export interface UsePlaybackOptions {
  autoPlay?: boolean
  initialSpeed?: PlaybackSpeed
}

export interface UsePlaybackResult {
  phase: PlaybackPhase
  currentTime: number
  totalTime: number
  isPlaying: boolean
  speed: PlaybackSpeed
  snapshot: PlaybackSnapshot
  play: () => void
  pause: () => void
  togglePlay: () => void
  stepForward: () => void
  stepBack: () => void
  jumpToEnd: () => void
  seek: (time: number) => void
  setSpeed: (speed: PlaybackSpeed) => void
}

const EMPTY_SNAPSHOT: PlaybackSnapshot = {
  onCpu: null,
  readyQueue: [],
  nextArrival: null,
}

function executedTimeBefore(
  response: SimulationResponse,
  processId: string,
  time: number,
): number {
  let executed = 0
  for (const block of response.timeline) {
    if (block.processId !== processId) continue
    if (block.start >= time) continue
    executed += Math.min(block.end, time) - block.start
  }
  return executed
}

function lastPreemptedEndBefore(
  response: SimulationResponse,
  processId: string,
  time: number,
): number | null {
  let lastEnd: number | null = null
  for (const block of response.timeline) {
    if (block.processId === processId && block.end <= time) {
      lastEnd = block.end
    }
  }
  return lastEnd
}

export function derivePlaybackState(
  request: SimulationRequest,
  response: SimulationResponse,
  time: number,
): PlaybackSnapshot {
  const totalTime = response.timeline.reduce((max, b) => Math.max(max, b.end), 0)
  const clampedTime = Math.max(0, Math.min(time, totalTime))

  // Next arrival strictly after clampedTime
  let minNextArrival = Infinity
  for (const p of request.processes) {
    if (p.arrivalTime > clampedTime && p.arrivalTime < minNextArrival) {
      minNextArrival = p.arrivalTime
    }
  }

  const nextArrival: NextArrivalInfo | null =
    minNextArrival < Infinity
      ? {
          time: minNextArrival,
          processIds: request.processes
            .map((p, i) => ({ arrivalTime: p.arrivalTime, id: `P${i + 1}` }))
            .filter((p) => p.arrivalTime === minNextArrival)
            .map((p) => p.id),
        }
      : null

  if (clampedTime >= totalTime) {
    return { onCpu: null, readyQueue: [], nextArrival }
  }

  const activeBlock = response.timeline.find(
    (b) => b.start <= clampedTime && clampedTime < b.end,
  )

  let onCpu: ActiveCpuProcess | null = null
  if (activeBlock && activeBlock.processId !== null) {
    const idx = Number(activeBlock.processId.slice(1)) - 1
    const proc = request.processes[idx]
    const burst = proc ? proc.burstTime : 0
    const executed = executedTimeBefore(response, activeBlock.processId, clampedTime)
    onCpu = {
      processId: activeBlock.processId,
      remaining: Math.max(0, burst - executed),
      start: activeBlock.start,
      end: activeBlock.end,
    }
  }

  const readyEntries: Array<
    ReadyQueueEntry & { index: number; queueTime: number; queueSubOrder: number }
  > = []

  request.processes.forEach((proc, index) => {
    const processId = `P${index + 1}`
    if (proc.arrivalTime > clampedTime) return
    if (onCpu?.processId === processId) return

    const executed = executedTimeBefore(response, processId, clampedTime)
    const remaining = proc.burstTime - executed
    if (remaining <= 0) return

    const lastEnd =
      request.algorithm === 'rr'
        ? lastPreemptedEndBefore(response, processId, clampedTime)
        : null

    readyEntries.push({
      processId,
      remaining,
      arrivalTime: proc.arrivalTime,
      priority: proc.priority,
      index,
      queueTime: lastEnd !== null ? lastEnd : proc.arrivalTime,
      queueSubOrder: lastEnd !== null ? 1 : 0,
    })
  })

  readyEntries.sort((a, b) => {
    switch (request.algorithm) {
      case 'fcfs':
        return a.arrivalTime - b.arrivalTime || a.index - b.index
      case 'sjf':
        return (
          a.remaining - b.remaining ||
          a.arrivalTime - b.arrivalTime ||
          a.index - b.index
        )
      case 'srtf':
        return (
          a.remaining - b.remaining ||
          a.arrivalTime - b.arrivalTime ||
          a.index - b.index
        )
      case 'priority':
      case 'preemptive-priority':
        return (
          a.priority - b.priority ||
          a.arrivalTime - b.arrivalTime ||
          a.index - b.index
        )
      case 'rr':
        return (
          a.queueTime - b.queueTime ||
          a.queueSubOrder - b.queueSubOrder ||
          a.index - b.index
        )
    }
  })

  const readyQueue: ReadyQueueEntry[] = readyEntries.map(
    ({ processId, remaining, arrivalTime, priority }) => ({
      processId,
      remaining,
      arrivalTime,
      priority,
    }),
  )

  return { onCpu, readyQueue, nextArrival }
}

export function usePlayback(
  request: SimulationRequest | null,
  response: SimulationResponse | null,
  options: UsePlaybackOptions = {},
): UsePlaybackResult {
  const { autoPlay = true, initialSpeed = 1 } = options

  const totalTime = useMemo(() => {
    if (!response) return 0
    return response.timeline.reduce((max, b) => Math.max(max, b.end), 0)
  }, [response])

  const [currentTime, setCurrentTime] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [speed, setSpeed] = useState<PlaybackSpeed>(initialSpeed)

  // Reset playback whenever a new simulation response arrives or is cleared.
  useEffect(() => {
    if (!request || !response) {
      setCurrentTime(0)
      setIsPlaying(false)
      return
    }
    setCurrentTime(0)
    setIsPlaying(autoPlay && totalTime > 0)
  }, [request, response, autoPlay, totalTime])

  // Advance playhead while playing.
  useEffect(() => {
    if (!isPlaying || !response || totalTime <= 0) return

    const intervalMs = Math.max(80, Math.round(700 / speed))
    const id = window.setInterval(() => {
      setCurrentTime((prev) => {
        if (prev + 1 >= totalTime) {
          setIsPlaying(false)
          return totalTime
        }
        return prev + 1
      })
    }, intervalMs)

    return () => window.clearInterval(id)
  }, [isPlaying, response, totalTime, speed])

  const phase: PlaybackPhase = useMemo(() => {
    if (!request || !response) return 'setup'
    if (currentTime >= totalTime) return 'completed'
    return 'running'
  }, [request, response, currentTime, totalTime])

  const snapshot = useMemo(() => {
    if (!request || !response) return EMPTY_SNAPSHOT
    return derivePlaybackState(request, response, currentTime)
  }, [request, response, currentTime])

  const play = useCallback(() => {
    if (!response || totalTime <= 0) return
    setCurrentTime((prev) => (prev >= totalTime ? 0 : prev))
    setIsPlaying(true)
  }, [response, totalTime])

  const pause = useCallback(() => {
    setIsPlaying(false)
  }, [])

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      pause()
    } else {
      play()
    }
  }, [isPlaying, pause, play])

  const stepForward = useCallback(() => {
    if (!response) return
    setIsPlaying(false)
    setCurrentTime((prev) => Math.min(totalTime, prev + 1))
  }, [response, totalTime])

  const stepBack = useCallback(() => {
    if (!response) return
    setIsPlaying(false)
    setCurrentTime((prev) => Math.max(0, prev - 1))
  }, [response])

  const jumpToEnd = useCallback(() => {
    if (!response) return
    setIsPlaying(false)
    setCurrentTime(totalTime)
  }, [response, totalTime])

  const seek = useCallback(
    (time: number) => {
      if (!response) return
      setIsPlaying(false)
      setCurrentTime(Math.max(0, Math.min(totalTime, time)))
    },
    [response, totalTime],
  )

  return {
    phase,
    currentTime,
    totalTime,
    isPlaying,
    speed,
    snapshot,
    play,
    pause,
    togglePlay,
    stepForward,
    stepBack,
    jumpToEnd,
    seek,
    setSpeed,
  }
}
