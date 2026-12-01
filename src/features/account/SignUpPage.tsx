import { useId, useState, type FormEvent } from 'react'
import { useAuth } from './api'
import { PasswordField } from './components/PasswordField'
import type { PendingResumeAction } from './types'

export interface SignUpPageProps {
  onSuccess?: (resumedAction: PendingResumeAction | null) => void
  onCancel?: () => void
  onSignIn?: () => void
}

export function SignUpPage({ onSuccess, onCancel, onSignIn }: SignUpPageProps) {
  const id = useId()
  const { signUp, status, error, clearError, consumePendingAction } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)
  const [confirmationSent, setConfirmationSent] = useState(false)

  const isPending = status === 'pending'
  const formError = localError ?? error

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setLocalError(null)
    clearError()

    if (!email.trim()) {
      setLocalError('Enter an email address.')
      return
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.')
      return
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.')
      return
    }

    try {
      const user = await signUp({ email, password })
      if (!user) {
        setConfirmationSent(true)
        setPassword('')
        setConfirmPassword('')
        return
      }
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
          Create account
        </h1>
      </div>

      {confirmationSent && (
        <p role="status" className="mt-5 border border-line bg-paper-selected p-4 text-ink">
          Check your email for a confirmation link, then sign in.
        </p>
      )}
      <form hidden={confirmationSent} noValidate className="mt-5 space-y-4" onSubmit={(event) => void handleSubmit(event)}>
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
          autoComplete="new-password"
          onChange={(value) => {
            setLocalError(null)
            clearError()
            setPassword(value)
          }}
        />

        <PasswordField
          id={`${id}-confirm-password`}
          name="confirmPassword"
          label="Confirm password"
          value={confirmPassword}
          disabled={isPending}
          autoComplete="new-password"
          onChange={(value) => {
            setLocalError(null)
            clearError()
            setConfirmPassword(value)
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
            {isPending ? 'Creating…' : 'Create account'}
          </button>
        </div>
      </form>

      <div className="mt-5 border-t border-line pt-4 text-[15px] text-muted">
        Already have an account?{' '}
        <button
          type="button"
          className="font-bold text-ink underline underline-offset-4 hover:text-accent"
          onClick={onSignIn}
        >
          Sign in
        </button>
      </div>
    </section>
  )
}
