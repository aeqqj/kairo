import { useId, useState, type FormEvent } from 'react'
import { useAuth } from './api'
import { PasswordField } from './components/PasswordField'
import type { ResetPasswordInput } from './types'

export interface ResetPasswordPageProps {
  recoverySession?: ResetPasswordInput['recoverySession']
  missingLink?: boolean
  onRequestLink?: () => void
  onSuccess?: () => void
  onCancel?: () => void
}

export function ResetPasswordPage({ recoverySession, missingLink, onRequestLink, onSuccess, onCancel }: ResetPasswordPageProps) {
  const id = useId()
  const { resetPassword, error, clearError } = useAuth()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [completed, setCompleted] = useState(false)

  const formError = localError ?? error

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setLocalError(null)
    clearError()

    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.')
      return
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.')
      return
    }

    setIsSubmitting(true)
    try {
      await resetPassword({ recoverySession, password })
      setCompleted(true)
    } catch {
      // Error is stored in AuthProvider and displayed on the form.
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section aria-labelledby={`${id}-title`} className="mx-auto w-full max-w-[460px] border border-line bg-paper p-6 text-[15px] sm:p-8">
      <div className="border-b border-line pb-4">
        <h1 id={`${id}-title`} className="text-3xl font-bold uppercase text-ink sm:text-4xl">
          Set a new password
        </h1>
      </div>

      {completed ? (
        <div className="mt-5 space-y-4">
          <div className="border border-line bg-paper-selected p-4 text-[15px] text-ink">
            Password updated.
          </div>
          <button
            type="button"
            className="h-11 w-full border border-ink bg-ink px-4 text-[15px] font-bold text-paper-field hover:opacity-85"
            onClick={onSuccess}
          >
            Back to sign in
          </button>
        </div>
      ) : missingLink ? (
        <div className="mt-5 space-y-4">
          <p>Open the password reset link from your email.</p>
          <button
            type="button"
            className="h-11 w-full border border-ink bg-ink px-4 text-[15px] font-bold text-paper-field hover:opacity-85"
            onClick={onRequestLink}
          >
            Request a reset link
          </button>
        </div>
      ) : (
        <form noValidate className="mt-5 space-y-4" onSubmit={(event) => void handleSubmit(event)}>
          <PasswordField
            id={`${id}-password`}
            name="newPassword"
            label="New password"
            value={password}
            disabled={isSubmitting}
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
            label="Confirm new password"
            value={confirmPassword}
            disabled={isSubmitting}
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
              disabled={isSubmitting}
              className="h-11 border border-line bg-paper-field px-4 font-bold text-ink hover:bg-paper-selected disabled:opacity-40"
              onClick={onCancel}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-11 border border-ink bg-ink px-4 font-bold text-paper-field hover:opacity-85 disabled:opacity-60"
            >
              {isSubmitting ? 'Saving…' : 'Set a new password'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
