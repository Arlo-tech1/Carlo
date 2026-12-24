import { lazy, Suspense, useEffect, useState } from 'react'
import { Eye, EyeOff, ArrowRight, LockKeyhole } from 'lucide-react'
const StudioWeb = lazy(() => import('./StudioWeb.tsx').then((m) => ({ default: m.StudioWeb })))
import './auth.css'

async function authResponse(response: Response) {
  const unavailable = 'Carlo could not reach its sign-in service. Try again shortly.'
  if (!response.headers.get('Content-Type')?.includes('application/json')) {
    throw Error(response.status === 429 ? 'Too many attempts. Try again later.' : unavailable)
  }
  const data = await response.json()
  if (!response.ok) throw Error(typeof data.error === 'string' ? data.error : unavailable)
  return data
}

export function Auth() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, show] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [account, setAccount] = useState<string>()
  const [error, report] = useState('')
  useEffect(() => {
    const ctl = new AbortController()
    void fetch('/api/auth', { signal: ctl.signal, credentials: 'same-origin', cache: 'no-store' })
      .then(async (r) => {
        const data = await authResponse(r)
        if (!ctl.signal.aborted) setAccount(data.authenticated ? data.email : undefined)
      })
      .catch((e) => {
        if (!ctl.signal.aborted) report(e instanceof Error ? e.message : 'Could not connect.')
      })
      .finally(() => {
        if (!ctl.signal.aborted) setLoading(false)
      })
    return () => ctl.abort()
  }, [])
  async function signOut() {
    try {
      const r = await fetch('/api/auth', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      })
      if (!r.ok) throw Error()
      location.reload()
    } catch {
      window.alert('Could not sign out. Please try again.')
    }
  }
  if (account)
    return (
      <Suspense fallback={<p className="boot">Opening Carlo…</p>}>
        <StudioWeb account={{ email: account, signOut }} />
      </Suspense>
    )
  return (
    <main className="auth-page">
      <a className="auth-brand" href="./" aria-label="Carlo home">
        <span>C</span>carlo<span className="auth-brand-dot">.</span>
      </a>
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-symbol">
          <LockKeyhole size={25} />
        </div>
        <h1 id="auth-title">Your next idea starts here.</h1>
        <p className="auth-intro">Sign in to your Carlo workspace.</p>
        <form
          onSubmit={async (event) => {
            event.preventDefault()
            if (busy || loading) return
            setBusy(true)
            report('')
            try {
              const r = await fetch('/api/auth', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'login', email: email.trim(), password }),
              })
              const data = await authResponse(r)
              if (data.authenticated !== true || typeof data.email !== 'string') {
                throw Error('Carlo could not confirm your sign-in. Try again.')
              }
              setPassword('')
              setAccount(data.email)
            } catch (e) {
              report(e instanceof Error ? e.message : 'Could not connect. Try again.')
            } finally {
              setBusy(false)
            }
          }}
        >
          <label htmlFor="login-email">Email address</label>
          <input
            id="login-email"
            type="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            disabled={busy || loading}
          />
          <label htmlFor="login-password">Password</label>
          <div className="auth-password">
            <input
              id="login-password"
              type={visible ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              disabled={busy || loading}
            />
            <button
              type="button"
              aria-label={visible ? 'Hide password' : 'Show password'}
              aria-pressed={visible}
              onClick={() => show(!visible)}
            >
              {visible ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
          <button className="auth-submit" disabled={busy || loading} type="submit">
            {loading ? 'Opening workspace…' : busy ? 'Signing in…' : 'Sign in'}
            {!loading && !busy && <ArrowRight size={18} />}
          </button>
        </form>
        <p className="auth-footnote">Your projects and media stay on this device.</p>
      </section>
      <footer className="auth-footer">A little imagination. Something worth making.</footer>
    </main>
  )
}
