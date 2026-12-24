import { useEffect, useState, type FormEvent } from 'react'
import { Logo } from './dashboard'
import './Login.css'
import { getLang, tr } from './i18n'

// Sign-in for every staff with a user account (public.user_account). Staff without
// an account create one on the Register page. Only Active staff can sign in.
type Props = {
  onSignIn: (name: string, password: string) => Promise<string | null>
  notice?: string // e.g. "Your session has ended…"
  onBack: () => void // back to the start page
  onForgot: () => void // to the Password Recovery page
}

export default function LoginPage({ onSignIn, notice, onBack, onForgot }: Props) {
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false) // true only while the eye is held down
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Browser tab title, in the chosen language
  useEffect(() => {
    document.title = tr('Login | Physical Retail Tracking System')
  }, [getLang()])
  // Start at the top even if the start page was scrolled
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const err = await onSignIn(name.trim(), password)
    if (err) {
      setError(err)
      setBusy(false)
    }
  }

  return (
    <div className="lg lg-page">
      <div className="lg-banner" aria-hidden="true" />
      <form className="lg-card" onSubmit={onSubmit}>
        <div className="lg-brand">
          <Logo />
          <div>
            <div className="lg-brand-name">{tr("Physical Retail")}</div>
            <div className="lg-brand-sub">{tr("Tracking System")}</div>
          </div>
        </div>

        <h1>{tr("Sign in")}</h1>
        <p className="lg-lead">{tr("Sign in with your user account to continue.")}</p>

        {!error && notice && (
          <p className="lg-error" role="alert">
            {tr(notice)}
          </p>
        )}

        {error && (
          <p className="lg-error" role="alert">
            {error}
          </p>
        )}

        <label className="lg-field">
          {tr("Username/Email")}
          <input
            type="text"
            autoComplete="username"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={tr("e.g: cctvadmin")}
          />
        </label>

        <label className="lg-field">
          {tr("Password")}
          <span className="lg-pw">
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={tr("e.g: abc123")}
            />
            {/* Press and hold to show the password; let go to hide it again */}
            <button
              type="button"
              className="lg-eye"
              aria-label={tr("Hold to show password")}
              title={tr("Hold to show password")}
              aria-pressed={showPassword}
              onPointerDown={(e) => {
                e.preventDefault() // keep the cursor in the password box
                setShowPassword(true)
              }}
              onPointerUp={() => setShowPassword(false)}
              onPointerLeave={() => setShowPassword(false)}
              onPointerCancel={() => setShowPassword(false)}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault()
                  setShowPassword(true)
                }
              }}
              onKeyUp={() => setShowPassword(false)}
              onBlur={() => setShowPassword(false)}
              onContextMenu={(e) => e.preventDefault()}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                <circle cx="12" cy="12" r="3" />
                {!showPassword && <path d="M3 3l18 18" />}
              </svg>
            </button>
          </span>
        </label>

        <button type="submit" className="lg-submit" disabled={busy}>
          {busy ? tr('Signing in…') : tr('Sign in')}
        </button>
        <button type="button" className="lg-back lg-forgot" onClick={onForgot} disabled={busy}>
          {tr("Forgot Password")}
        </button>
        <button type="button" className="lg-back" onClick={onBack} disabled={busy}>
          {tr("Go back")}
        </button>
      </form>
    </div>
  )
}