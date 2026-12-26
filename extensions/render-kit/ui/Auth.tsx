import { lazy, Suspense, useEffect, useState } from 'react'
import { Eye, EyeOff, ArrowRight, LockKeyhole } from 'lucide-react'
import { cloudCurrentUser, cloudSignIn, cloudSignOut, cloudSignUp } from './browserStorage.ts'
const StudioWeb = lazy(() => import('./StudioWeb.tsx').then((m) => ({ default: m.StudioWeb })))
import './auth.css'

export function Auth() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, show] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [account, setAccount] = useState<string>()
  const [creating, setCreating] = useState(false)
  const [error, report] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    void cloudCurrentUser()
      .then((user) => {
        if (active && user) setAccount(user.email)
      })
      .catch((e) => {
        if (active) report(e instanceof Error ? e.message : 'Could not connect to Carlo cloud.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function signOut() {
    try {
      await cloudSignOut()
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
        <p className="auth-intro">
          {creating ? 'Create an account to keep your projects with you.' : 'Sign in to your Carlo workspace.'}
        </p>
        <form
          onSubmit={async (event) => {
            event.preventDefault()
            if (busy || loading) return
            setBusy(true)
            report('')
            setNotice('')
            try {
              const result = creating
                ? await cloudSignUp(email.trim(), password)
                : await cloudSignIn(email.trim(), password)
              if (result?.user.email) {
                setPassword('')
                setAccount(result.user.email)
              } else if (creating) {
                setPassword('')
                setNotice('Check your email to confirm your Carlo account, then sign in.')
                setCreating(false)
              } else {
                throw Error('Carlo could not confirm your sign-in. Try again.')
              }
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
              autoComplete={creating ? 'new-password' : 'current-password'}
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={creating ? 'Create a password' : 'Enter your password'}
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
          {error && <p className="auth-error" role="alert">{error}</p>}
          {notice && <p className="auth-success" role="status">{notice}</p>}
          <button className="auth-submit" disabled={busy || loading} type="submit">
            {loading ? 'Opening workspace…' : busy ? 'Connecting…' : creating ? 'Create account' : 'Sign in'}
            {!loading && !busy && <ArrowRight size={18} />}
          </button>
        </form>
        <button
          className="auth-switch"
          type="button"
          disabled={busy || loading}
          onClick={() => {
            setCreating(!creating)
            report('')
            setNotice('')
          }}
        >
          {creating ? 'Already have an account? Sign in' : 'New to Carlo? Create an account'}
        </button>
        <p className="auth-footnote">Your projects sync to this account so you can continue on another device.</p>
      </section>
      <footer className="auth-footer">A little imagination. Something worth making.</footer>
    </main>
  )
}
