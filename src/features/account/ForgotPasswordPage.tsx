import { useId, useState, type FormEvent } from 'react'
import { useAuth } from './api'

export interface ForgotPasswordPageProps {
  onBackToSignIn?: () => void
  onOpenReset?: () => void
}

export function ForgotPasswordPage({ onBackToSignIn, onOpenReset }: ForgotPasswordPageProps) {
  const id = useId()
  const { requestPasswordReset, error, clearError } = useAuth()
  const [email, setEmail] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)

  const formError = localError ?? error

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setLocalError(null)
    clearError()

    if (!email.trim()) {
      setLocalError('Enter your email address.')
      return
    }

    setIsSubmitting(true)
    try {
      await requestPasswordReset({ email })
      setSentTo(email.trim())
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
          Request reset link
        </h1>
      </div>

      {sentTo ? (
        <div className="mt-5 space-y-4">
          <div className="border border-line bg-paper-selected p-4 text-[15px] text-ink">
            {onOpenReset ? (
              <>Reset link prepared for <span className="font-bold">{sentTo}</span>.</>
            ) : (
              <>If an account exists for <span className="font-bold">{sentTo}</span>, you’ll receive a reset link by email.</>
            )}
          </div>
          <div className="flex flex-wrap gap-3 text-[15px]">
            <button
              type="button"
              className="h-11 border border-line bg-paper-field px-4 font-bold text-ink hover:bg-paper-selected"
              onClick={onBackToSignIn}
            >
              Back to sign in
            </button>
            {onOpenReset && (
              <button
                type="button"
                className="h-11 border border-ink bg-ink px-4 font-bold text-paper-field hover:opacity-85"
                onClick={onOpenReset}
              >
                Set a new password
              </button>
            )}
          </div>
        </div>
      ) : (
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
              disabled={isSubmitting}
              aria-invalid={Boolean(formError)}
              className="mt-1.5 h-11 w-full min-w-0 border border-line bg-paper-field px-3 text-[15px] text-ink aria-invalid:border-accent aria-invalid:bg-paper-selected disabled:opacity-60"
              onChange={(event) => {
                setLocalError(null)
                clearError()
                setEmail(event.target.value)
              }}
            />
          </div>

          {formError && (
            <p role="alert" className="border border-accent bg-paper-selected px-3 py-2 text-sm text-accent">
              {formError}
            </p>
          )}

          <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 pt-1 text-[15px]">
            <button
              type="button"
              disabled={isSubmitting}
              className="h-11 border border-line bg-paper-field px-4 font-bold text-ink hover:bg-paper-selected disabled:opacity-40"
              onClick={onBackToSignIn}
            >
              Back
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-11 border border-ink bg-ink px-4 font-bold text-paper-field hover:opacity-85 disabled:opacity-60"
            >
              {isSubmitting ? 'Sending…' : 'Request reset link'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
