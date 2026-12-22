import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from './lib/supabase'
import { Logo } from './dashboard'
import { formatPhone, isFullMobile } from './phone'
import './Login.css'
import { tr } from './i18n'

// Register: a staff who is already in the STAFF table but has no user account yet
// creates one (username + password). Their name, phone, email, gender and date of birth
// are read from STAFF and can be corrected here; the changes are saved to STAFF.
//
// The staff no. is asked too: the database only shows a staff's details, and only
// creates the account, when the name AND the staff no. belong to the same Active staff
// without an account. This stops anyone who opens the site from reading another staff's
// phone / email / date of birth, or taking their account (and their role).
//
// Database functions (supabase/place_company_user_account.sql):
//   register_staff_names()                    names of Active staff without an account
//   register_lookup(p_full_name, p_staff_no)  that staff's details, or null
//   register_user(...)                        updates STAFF, creates USER_ACCOUNT

type Props = {
  onSignIn: () => void // to the sign-in page, after registering
  onBack: () => void // back to the start page
}

type Details = { full_name: string; phone_number: string | null; email: string | null; gender: string | null; dob: string | null }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const USERNAME_RE = /^[A-Za-z0-9._-]{4,30}$/
const today = () => new Date().toISOString().slice(0, 10)

export default function RegisterPage({ onSignIn, onBack }: Props) {
  const [names, setNames] = useState<string[]>([])
  const [fullName, setFullName] = useState('')
  const [staffNo, setStaffNo] = useState('')
  const [verified, setVerified] = useState(false) // name + staff no. matched: details loaded
  const [checking, setChecking] = useState(false)
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [gender, setGender] = useState('')
  const [dob, setDob] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  useEffect(() => {
    window.scrollTo(0, 0)
    document.title = tr('Register | Physical Retail Tracking System')
    supabase.rpc('register_staff_names').then(({ data }) => {
      setNames(((data ?? []) as { full_name: string }[]).map((r) => r.full_name))
    })
  }, [])

  // Name + staff no. → read that staff's details (phone, email, gender, date of birth)
  async function lookUp() {
    setError('')
    if (!fullName.trim() || !staffNo.trim()) return setError(tr('Choose your name and enter your staff no.'))
    setChecking(true)
    const { data, error } = await supabase.rpc('register_lookup', { p_full_name: fullName.trim(), p_staff_no: staffNo.trim() })
    setChecking(false)
    if (error) return setError(error.message)
    const d = data as Details | null
    if (!d) return setError(tr('No Active staff without an account has this name and staff no. Check both, or ask your administrator.'))
    setFullName(d.full_name)
    setPhone(d.phone_number ? formatPhone(d.phone_number) : '')
    setEmail(d.email ?? '')
    setGender(d.gender ?? '')
    setDob(d.dob ?? '')
    setVerified(true)
  }

  // Change the name or staff no. after the check: check again
  function changeIdentity(set: (v: string) => void) {
    return (v: string) => {
      set(v)
      if (verified) setVerified(false)
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!verified) return lookUp()
    const p = phone.trim()
    const m = email.trim()
    if (!fullName.trim()) return setError(tr('Enter your full name.'))
    if (!p && !m) return setError(tr('Enter your phone number or email (at least one).'))
    if (p && p.startsWith('01') && !isFullMobile(p)) return setError(tr('Enter the full phone number, e.g. 012-345 6789 or 011-2345 6789.'))
    if (m && !EMAIL_RE.test(m)) return setError(tr('Enter a valid email.'))
    if (dob && (dob < '1900-01-01' || dob > today())) return setError(tr('Enter a valid date of birth.'))
    if (!USERNAME_RE.test(username.trim()))
      return setError(tr('Username: 4 to 30 letters, numbers, dots, dashes or underscores.'))
    if (password.length < 8) return setError(tr('Password: at least 8 characters.'))
    if (password !== password2) return setError(tr('The two passwords are not the same.'))

    setBusy(true)
    const { error } = await supabase.rpc('register_user', {
      p_staff_no: staffNo.trim(),
      p_full_name: fullName.trim(),
      p_phone_number: p || null,
      p_email: m || null,
      p_gender: gender || null,
      p_dob: dob || null,
      p_username: username.trim(),
      p_password: password,
    })
    setBusy(false)
    if (error) return setError(error.message)
    setPassword('')
    setPassword2('')
    setDone(tr('Your account {0} is ready. Sign in with your username and password.', username.trim()))
  }

  if (done) {
    return (
      <div className="lg lg-page">
        <div className="lg-banner" aria-hidden="true" />
        <div className="lg-card">
          <h1>{tr('Register')}</h1>
          <p className="lg-ok" role="status">{done}</p>
          <button type="button" className="lg-submit" onClick={onSignIn}>
            {tr('Sign in')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="lg lg-page">
      <div className="lg-banner" aria-hidden="true" />
      <form className="lg-card lg-card--wide" onSubmit={onSubmit} noValidate>
        <div className="lg-brand">
          <Logo />
          <div>
            <div className="lg-brand-name">{tr('Physical Retail')}</div>
            <div className="lg-brand-sub">{tr('Tracking System')}</div>
          </div>
        </div>

        <h1>{tr('Register')}</h1>
        <p className="lg-lead">{tr('For staff without a user account. Choose your name and enter your staff no. to load your details.')}</p>

        {error && (
          <p className="lg-error" role="alert">
            {error}
          </p>
        )}

        <div className="lg-grid">
          <label className="lg-field">
            {tr('Full name *')}
            <input
              list="lg-staff-names"
              autoComplete="off"
              value={fullName}
              onChange={(e) => changeIdentity(setFullName)(e.target.value)}
              placeholder={tr('Choose or type your name')}
            />
            <datalist id="lg-staff-names">
              {names.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </label>

          <label className="lg-field">
            {tr('Staff No *')}
            <span className="lg-inline">
              <input
                value={staffNo}
                autoComplete="off"
                onChange={(e) => changeIdentity(setStaffNo)(e.target.value)}
                placeholder={tr('e.g. JS-0001')}
              />
              <button type="button" className="lg-small" onClick={lookUp} disabled={checking}>
                {checking ? tr('Checking…') : verified ? tr('Loaded ✓') : tr('Load details')}
              </button>
            </span>
          </label>

          <label className="lg-field">
            {tr('Phone number')}
            <input
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              disabled={!verified}
              value={phone}
              onChange={(e) => setPhone(formatPhone(e.target.value))}
              placeholder={tr('e.g. 012-345 6789')}
            />
          </label>

          <label className="lg-field">
            {tr('Email')}
            <input
              type="email"
              autoComplete="email"
              disabled={!verified}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={tr('e.g. name@example.com')}
            />
          </label>
          <p className="lg-hint lg-span2">{tr('Fill in at least one: phone number or email.')}</p>

          <label className="lg-field">
            {tr('Gender')}
            <select disabled={!verified} value={gender} onChange={(e) => setGender(e.target.value)}>
              <option value="">{tr('Select gender')}</option>
              <option value="Male">{tr('Male')}</option>
              <option value="Female">{tr('Female')}</option>
            </select>
          </label>

          <label className="lg-field">
            {tr('Date of Birth')}
            <input type="date" disabled={!verified} min="1900-01-01" max={today()} value={dob} onChange={(e) => setDob(e.target.value)} />
          </label>

          <label className="lg-field">
            {tr('Username *')}
            <input
              autoComplete="username"
              disabled={!verified}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={tr('e.g. ali.sales')}
            />
          </label>

          <span className="lg-span2-break" aria-hidden="true" />

          <label className="lg-field">
            {tr('Password *')}
            <input
              type="password"
              autoComplete="new-password"
              disabled={!verified}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={tr('At least 8 characters')}
            />
          </label>

          <label className="lg-field">
            {tr('Confirm password *')}
            <input
              type="password"
              autoComplete="new-password"
              disabled={!verified}
              value={password2}
              onChange={(e) => setPassword2(e.target.value)}
            />
          </label>
        </div>

        <button type="submit" className="lg-submit" disabled={busy || checking}>
          {busy ? tr('Registering…') : verified ? tr('Register') : tr('Load details')}
        </button>
        <button type="button" className="lg-back" onClick={onBack} disabled={busy}>
          {tr('Go back')}
        </button>
      </form>
    </div>
  )
}
