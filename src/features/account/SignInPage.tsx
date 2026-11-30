import { useId, useState, type FormEvent } from 'react'
import { useAuth } from './api'
import { PasswordField } from './components/PasswordField'
import type { PendingResumeAction } from './types'

export interface SignInPageProps {
  onSuccess?: (resumedAction: PendingResumeAction | null) => void
  onCancel?: () => void
  onForgotPassword?: () => void
  onCreateAccount?: () => void
}

function describePendingAction(action: PendingResumeAction | null): string | null {
  if (!action) return null
  if (action.label) return action.label
  if (action.type === 'save-run') return 'Sign in to save your completed run.'
  if (action.type === 'open-history') return 'Sign in to view your saved run history.'
  return null
}

export function SignInPage({ onSuccess, onCancel, onForgotPassword, onCreateAccount }: SignInPageProps) {
  const id = useId()
  const { signIn, status, error, clearError, pendingAction, consumePendingAction } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)

  const isPending = status === 'pending'
  const formError = localError ?? error
  const resumeNotice = describePendingAction(pendingAction)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setLocalError(null)
    clearError()

    if (!email.trim()) {
      setLocalError('Enter your email address.')
      return
    }
    if (!password) {
      setLocalError('Enter your password.')
      return
    }

    try {
      await signIn({ email, password })
      const resumed = consumePendingAction()
      if (resumed && 'onResume' in resumed && resumed.onResume) {
        resumed.onResume()
      }
      onSuccess?.(resumed)
    } catch {
      // Error is stored in AuthProvider and displayed on the form.
    }
  }

  return (
    <section aria-labelledby={`${id}-title`} className="mx-auto w-full max-w-[460px] border border-line bg-paper p-6 text-[15px] sm:p-8">
      <div className="border-b border-line pb-4">
        <h1 id={`${id}-title`} className="text-3xl font-bold uppercase text-ink sm:text-4xl">
          Sign in
        </h1>
        {resumeNotice && (
          <p className="mt-2 text-[15px] text-muted">
            {resumeNotice}
          </p>
        )}
      </div>

      <form noValidate className="mt-5 space-y-4" onSubmit={(event) => void handleSubmit(event)}>
        <div>
          <label htmlFor={`${id}-email`} className="block text-[15px] text-muted">
            Email address
          </label>
          <input
            id={`${id}-email`}
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            disabled={isPending}
            aria-invalid={Boolean(formError)}
            className="mt-1.5 h-11 w-full min-w-0 border border-line bg-paper-field px-3 text-[15px] text-ink aria-invalid:border-accent aria-invalid:bg-paper-selected disabled:opacity-60"
            onChange={(event) => {
              setLocalError(null)
              clearError()
              setEmail(event.target.value)
            }}
          />
        </div>

        <PasswordField
          id={`${id}-password`}
          name="password"
          label="Password"
          value={password}
          disabled={isPending}
          autoComplete="current-password"
          error={null}
          onChange={(value) => {
            setLocalError(null)
            clearError()
            setPassword(value)
          }}
        />

        {formError && (
          <p role="alert" className="border border-accent bg-paper-selected px-3 py-2 text-sm text-accent">
            {formError}
          </p>
        )}

        <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 pt-1 text-[15px]">
          <button
            type="button"
            disabled={isPending}
            className="h-11 border border-line bg-paper-field px-4 font-bold text-ink hover:bg-paper-selected disabled:opacity-40"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="h-11 border border-ink bg-ink px-4 font-bold text-paper-field hover:opacity-85 disabled:opacity-60"
          >
            {isPending ? 'Signing in…' : 'Sign in'}
          </button>
        </div>
      </form>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-[15px]">
        <button
          type="button"
          className="font-bold text-ink underline underline-offset-4 hover:text-accent"
          onClick={onForgotPassword}
        >
          Forgot password
        </button>
        <button
          type="button"
          className="font-bold text-ink underline underline-offset-4 hover:text-accent"
          onClick={onCreateAccount}
        >
          Create an account
        </button>
      </div>
    </section>
  )
}
