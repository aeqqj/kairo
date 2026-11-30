import { useId, useState } from 'react'

export interface PasswordFieldProps {
  id?: string
  label: string
  value: string
  onChange: (value: string) => void
  error?: string | null
  disabled?: boolean
  autoComplete?: string
  placeholder?: string
  name?: string
}

export function PasswordField({
  id: providedId,
  label,
  value,
  onChange,
  error,
  disabled = false,
  autoComplete = 'current-password',
  placeholder,
  name,
}: PasswordFieldProps) {
  const generatedId = useId()
  const inputId = providedId ?? generatedId
  const errorId = `${inputId}-error`
  const [visible, setVisible] = useState(false)

  return (
    <div>
      <label htmlFor={inputId} className="block text-[15px] text-muted">
        {label}
      </label>
      <div className="mt-1.5 flex">
        <input
          id={inputId}
          name={name}
          type={visible ? 'text' : 'password'}
          value={value}
          disabled={disabled}
          autoComplete={autoComplete}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className="h-11 w-full min-w-0 border border-line bg-paper-field px-3 text-[15px] text-ink aria-invalid:border-accent aria-invalid:bg-paper-selected disabled:opacity-60"
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          disabled={disabled}
          aria-pressed={visible}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          className="h-11 shrink-0 border border-l-0 border-line bg-paper-field px-3.5 text-[15px] font-bold text-ink hover:bg-paper-selected disabled:opacity-40"
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-1.5 text-sm text-accent">
          {error}
        </p>
      )}
    </div>
  )
}
