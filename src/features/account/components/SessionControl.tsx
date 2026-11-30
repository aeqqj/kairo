import { LogIn, LogOut } from 'lucide-react'
import { useAuth } from '../api'

export interface SessionControlProps {
  onSignInClick?: () => void
  onSignOutClick?: () => void
  className?: string
}

export function SessionControl({ onSignInClick, onSignOutClick, className = '' }: SessionControlProps) {
  const { status, user, signOut } = useAuth()

  if (status === 'signed-in' && user) {
    return (
      <div className={`flex items-center gap-3 text-[15px] ${className}`}>
        <span className="max-w-[200px] truncate font-medium text-ink" title={user.email}>
          {user.email}
        </span>
        <button
          type="button"
          className="inline-flex h-10 items-center gap-1.5 border border-line bg-paper-field px-3.5 text-[15px] font-bold text-ink hover:bg-paper-selected"
          onClick={() => {
            void signOut().then(() => {
              onSignOutClick?.()
            })
          }}
        >
          <LogOut size={15} aria-hidden="true" />
          Sign out
        </button>
      </div>
    )
  }

  return (
    <div className={`flex items-center ${className}`}>
      <button
        type="button"
        disabled={status === 'pending'}
        className="inline-flex h-10 items-center gap-1.5 border border-line bg-paper-field px-3.5 text-[15px] font-bold text-ink hover:bg-paper-selected disabled:opacity-40"
        onClick={onSignInClick}
      >
        <LogIn size={15} aria-hidden="true" />
        {status === 'pending' ? 'Signing in…' : 'Sign in'}
      </button>
    </div>
  )
}
