import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { ApiError } from '../lib/api'

export default function InviteForm() {
  const { authFetch } = useAuth()

  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [copied, setCopied] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setResult(null)
    setCopied(false)

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError('Enter a valid email address.')
      return
    }

    setIsSubmitting(true)
    try {
      const data = await authFetch('/invitations', {
        method: 'POST',
        body: JSON.stringify({ email }),
      })
      setResult(data)
      setEmail('')
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setError(err.data?.errors?.email?.[0] ?? 'Enter a valid email address.')
      } else {
        setError('Could not create the invitation. Please try again.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(result.url)
      setCopied(true)
    } catch {
      // Clipboard can be blocked; the link stays selectable in the input.
    }
  }

  return (
    <div className="rounded border border-border bg-canvas p-4">
      <h2 className="text-base font-semibold text-fg">Invite a player</h2>
      <p className="mt-1 text-sm text-fg-muted">
        You get a one-time link, valid for 7 days. Send it to them yourself.
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-2 flex gap-1">
        <label htmlFor="invite-email" className="sr-only">
          Email address
        </label>
        <input
          id="invite-email"
          type="email"
          placeholder="friend@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="min-w-0 flex-1 rounded border border-border px-2 py-1 text-fg outline-none focus:border-accent focus:ring-3 focus:ring-accent"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'invite-error' : undefined}
        />
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded border border-accent bg-accent px-2 py-1 text-sm font-medium text-white shadow-sm hover:bg-accent-hover hover:shadow-btn-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? 'Creating…' : 'Create link'}
        </button>
      </form>

      {error && (
        <p id="invite-error" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}

      {result && (
        <div className="mt-2 rounded border border-border bg-canvas-subtle p-2">
          <p className="text-sm text-fg">
            Link for <span className="font-medium">{result.email}</span>:
          </p>
          <div className="mt-1 flex gap-1">
            <input
              readOnly
              value={result.url}
              onFocus={(event) => event.target.select()}
              aria-label="Invitation link"
              className="min-w-0 flex-1 rounded border border-border bg-canvas px-2 py-1 text-sm text-fg"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="rounded border border-border bg-canvas px-2 py-1 text-sm font-medium text-fg shadow-sm hover:bg-canvas-subtle hover:shadow-btn-hover"
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
