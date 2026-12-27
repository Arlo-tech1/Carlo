import { useOnline } from './preferences.ts'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Eye, EyeOff, ArrowRight } from 'lucide-react'
import { cloudCurrentUser, cloudSignIn, cloudSignOut, cloudSignUp } from './browserStorage.ts'
const StudioWeb = lazy(() => import('./StudioWeb.tsx').then((m) => ({ default: m.StudioWeb })))
import { Brand } from './Brand.tsx'
import velocity from './velocity.webp'
import './auth.css'

export function Auth() {
  const online = useOnline()
  const [caps, lock] = useState(false)
  useEffect(() => {
    const hide = () => {
      if (document.hidden) show(false)
    }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [])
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
      <div className="auth-form">
        <Brand />
        <section className="auth-card" aria-labelledby="auth-title">
          <h1 id="auth-title">{creating ? 'Create your account' : 'Welcome back'}</h1>
          <p className="auth-intro">
            {creating ? 'Save your work and edit across devices.' : 'Sign in to your Carlo workspace.'}
          </p>
          {!online && (
            <p className="auth-error" role="status">
              You’re offline. Reconnect to sign in. Your entries will stay here.
            </p>
          )}
          <form
            aria-busy={loading || busy}
            onSubmit={async (event) => {
              event.preventDefault()
              if (busy || loading || !online) return
              show(false)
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
              name="email"
              enterKeyHint="next"
              inputMode="email"
              onChange={(e) => {
                setEmail(e.target.value.trim())
                report('')
                setNotice('')
              }}
              placeholder="you@example.com"
              disabled={busy || loading}
            />
            <label htmlFor="login-password">Password</label>
            <div className="auth-password">
              <input
                id="login-password"
                type={visible ? 'text' : 'password'}
                autoComplete={creating ? 'new-password' : 'current-password'}
                minLength={creating ? 8 : undefined}
                required
                value={password}
                name="password"
                enterKeyHint="go"
                autoCapitalize="none"
                spellCheck={false}
                aria-describedby="password-hints"
                onKeyUp={(e) => lock(e.getModifierState('CapsLock'))}
                onBlur={() => lock(false)}
                onChange={(e) => {
                  setPassword(e.target.value)
                  report('')
                }}
                placeholder={creating ? 'At least 8 characters' : 'Enter your password'}
                disabled={busy || loading}
              />
              <button
                type="button"
                aria-label={visible ? 'Hide password' : 'Show password'}
                aria-pressed={visible}
                disabled={loading || busy}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => show(!visible)}
              >
                {visible ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
            <div id="password-hints" role="status">
              {caps && <small>Caps Lock is on</small>}
              {creating && (
                <small>
                  {password.length < 8
                    ? 8 -
                      password.length +
                      ' more character' +
                      (password.length === 7 ? '' : 's') +
                      ' required'
                    : '✓ Minimum length met'}
                </small>
              )}
            </div>
            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p className="auth-success" role="status">
                {notice}
              </p>
            )}
            <button className="auth-submit" disabled={busy || loading || !online} type="submit">
              {loading
                ? 'Opening workspace…'
                : busy
                  ? 'Connecting…'
                  : creating
                    ? 'Create account'
                    : 'Sign in'}
              {!loading && !busy && <ArrowRight size={18} />}
            </button>
          </form>
          <button
            className="auth-switch"
            type="button"
            disabled={busy || loading}
            onClick={() => {
              setCreating(!creating)
              requestAnimationFrame(() =>
                document.getElementById(email ? 'login-password' : 'login-email')?.focus(),
              )
              show(false)
              setPassword('')
              report('')
              setNotice('')
            }}
          >
            {creating ? 'Already have an account?' : 'New to Carlo?'}{' '}
            <strong>{creating ? 'Sign in' : 'Create an account'}</strong>
          </button>
        </section>
      </div>
      <div className="auth-cover" aria-hidden="true">
        <img src={velocity} alt="" />
        <div className="cover-type">
          <div className="cover-title">Velocity</div>
          <div className="cover-line">
            <span>Lagos Track Club</span>
            <span>Run Series / 01</span>
          </div>
        </div>
      </div>
    </main>
  )
}
