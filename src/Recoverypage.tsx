import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from './lib/supabase'
import { Logo } from './dashboard'
import { PasswordInput } from './Registerpage'
import './Login.css'
import { getLang, tr } from './i18n'

// Password Recovery (from "Forgot Password" on the sign-in page):
//   1. username or email → Proceed → the staff's full name
//   2. new password + confirm password → waits for an admin (Admin Panel → Staff → Account
//      Request). Until it is approved, only the old password works.
// Database functions (supabase/password_recovery.sql): recovery_lookup, recovery_request
export default function RecoveryPage({ onSignIn }: { onSignIn: () => void }) {
  const [login, setLogin] = useState('')
  const [fullName, setFullName] = useState('') // found: step 2 is shown
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  // Browser tab title, in the chosen language
  useEffect(() => {
    document.title = tr('Password Recovery | Physical Retail Tracking System')
  }, [getLang()])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  // Another username / email: start again
  function changeLogin(v: string) {
    setLogin(v)
    setFullName('')
    setPassword('')
    setPassword2('')
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!login.trim()) return setError(tr('Enter your username or email.'))
    if (!fullName) {
      setBusy(true)
      const { data, error } = await supabase.rpc('recovery_lookup', { p_login: login.trim() })
      setBusy(false)
      if (error) return setError(tr(error.message))
      const found = data as { full_name: string } | null
      if (!found) return setError(tr('No account has this username or email.'))
      return setFullName(found.full_name)
    }
    if (password.length < 8) return setError(tr('Password: at least 8 characters.'))
    if (password !== password2) return setError(tr('The two passwords are not the same.'))
    setBusy(true)
    const { error } = await supabase.rpc('recovery_request', { p_login: login.trim(), p_password: password })
    setBusy(false)
    if (error) return setError(tr(error.message))
    setPassword('')
    setPassword2('')
    setDone(true)
  }

  return (
    <div className="lg lg-page">
      <div className="lg-banner" aria-hidden="true" />
      <form className="lg-card lg-card--recovery" onSubmit={onSubmit} noValidate>
        <div className="lg-brand">
          <Logo />
          <div>
            <div className="lg-brand-name">{tr('Physical Retail')}</div>
            <div className="lg-brand-sub">{tr('Tracking System')}</div>
          </div>
        </div>

        <h1>{tr('Password Recovery')}</h1>
        {done ? (
          <>
            <p className="lg-ok" role="status">
              {tr('Your new password is waiting for approval. Tell your administrator; you can sign in with it once they approve it.')}
            </p>
            <button type="button" className="lg-submit" onClick={onSignIn}>
              {tr('Back to Sign in')}
            </button>
          </>
        ) : (
          <>
            <p className="lg-lead">{tr('Enter your username or email to set a new password.')}</p>
            {error && (
              <p className="lg-error" role="alert">
                {error}
              </p>
            )}
            <label className="lg-field">
              {tr('Username/Email')}
              <input
                type="text"
                autoComplete="username"
                value={login}
                disabled={busy}
                onChange={(e) => changeLogin(e.target.value)}
              />
            </label>
            {fullName && (
              <div className="lg-reveal">
                <label className="lg-field">
                  {tr('Full name')}
                  <input value={fullName} readOnly disabled />
                </label>
                <label className="lg-field">
                  {tr('New password *')}
                  <PasswordInput value={password} onChange={setPassword} placeholder={tr('At least 8 characters')} />
                </label>
                <label className="lg-field">
                  {tr('Confirm password *')}
                  <PasswordInput value={password2} onChange={setPassword2} />
                </label>
              </div>
            )}
            <button type="submit" className="lg-submit" disabled={busy}>
              {fullName ? tr('Submit new password') : tr('Proceed')}
            </button>
            <button type="button" className="lg-back" onClick={onSignIn} disabled={busy}>
              {tr('Back to Sign in')}
            </button>
          </>
        )}
      </form>
    </div>
  )
}
