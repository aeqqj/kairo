import type { ReactNode } from 'react'
import { Header } from './Header'
import { ManualBackground } from './ManualBackground'

export interface PageShellProps {
  children: ReactNode
  sessionControl?: ReactNode
  currentPath?: string
  className?: string
}

export function PageShell({
  children,
  sessionControl,
  currentPath,
  className = '',
}: PageShellProps) {
  return (
    <div className="relative flex min-h-dvh flex-col bg-paper bg-paper-grid font-mono text-ink">
      <ManualBackground />

      <div className="relative z-10 flex min-h-dvh flex-col">
        <Header sessionControl={sessionControl} currentPath={currentPath} />
        <div className={`mx-auto w-full max-w-[1440px] flex-1 px-4 pt-6 pb-10 sm:px-10 ${className}`}>
          {children}
        </div>
      </div>
    </div>
  )
}
