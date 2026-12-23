import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from './lib/supabase'
import { Logo } from './dashboard'
import { formatPhone, isFullMobile } from './phone'
import './Login.css'
import { tr } from './i18n'

// Register: a staff without a user account creates one (username + password).
//   Load details clicked   the name is in STAFF: staff no., phone, email, gender and date of
//                          birth are read from STAFF; corrections are saved to STAFF.
//   not clicked            a new staff: the details are typed here and the staff no. stays
//                          empty. An admin assigns it and sets the staff to Active.
// The staff no. can never be typed here: only an admin assigns it.
//
// Database functions (supabase/register_by_name.sql):
//   register_staff_names()        names of Active staff without an account
//   register_lookup(p_full_name)  that staff's details and staff no., or null
//   register_user(...)            updates / adds STAFF, creates USER_ACCOUNT

type Props = {
  onSignIn: () => void // to the sign-in page, after registering
  onBack: () => void // back to the start page
}

type Details = { staff_no: string; full_name: string; phone_number: string | null; email: string | null; gender: string | null; dob: string | null }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const USERNAME_RE = /^[A-Za-z0-9._-]{4,30}$/
const today = () => new Date().toISOString().slice(0, 10)

// Password box with an eye button on the right: press and hold to show, let go to hide
function PasswordInput(props: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const [show, setShow] = useState(false) // true only while the eye is held down
  return (
    <span className="lg-pw">
      <input
        type={show ? 'text' : 'password'}
        autoComplete="new-password"
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        placeholder={props.placeholder}
      />
      <button
        type="button"
        className="lg-eye"
        aria-label={tr('Hold to show password')}
        title={tr('Hold to show password')}
        aria-pressed={show}
        onPointerDown={(e) => {
          e.preventDefault() // keep the cursor in the password box
          setShow(true)
        }}
        onPointerUp={() => setShow(false)}
        onPointerLeave={() => setShow(false)}
        onPointerCancel={() => setShow(false)}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault()
            setShow(true)
          }
        }}
        onKeyUp={() => setShow(false)}
        onBlur={() => setShow(false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
          {!show && <path d="M3 3l18 18" />}
        </svg>
      </button>
    </span>
  )
}

export default function RegisterPage({ onSignIn, onBack }: Props) {
  const [names, setNames] = useState<string[]>([])
  const [fullName, setFullName] = useState('')
  const [staffNo, setStaffNo] = useState('') // only from Load details, never typed
  const [verified, setVerified] = useState(false) // the name is in STAFF: details loaded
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

  // Registered: show the success message, then go to the sign-in page
  useEffect(() => {
    if (!done) return
    const t = window.setTimeout(onSignIn, 5000)
    return () => window.clearTimeout(t)
  }, [done])

  // Full name → read that staff's details (staff no., phone, email, gender, date of birth)
  async function lookUp() {
    setError('')
    if (!fullName.trim()) return setError(tr('Enter your full name.'))
    setChecking(true)
    const { data, error } = await supabase.rpc('register_lookup', { p_full_name: fullName.trim() })
    setChecking(false)
    if (error) return setError(error.message)
    const d = data as Details | null
    if (!d) return setError(tr('No staff details found for this name. Check the name, or fill in your details below and click Register.'))
    setFullName(d.full_name)
    setStaffNo(d.staff_no)
    // what STAFF does not have yet keeps what was typed here
    if (d.phone_number) setPhone(formatPhone(d.phone_number))
    if (d.email) setEmail(d.email)
    if (d.gender) setGender(d.gender)
    if (d.dob) setDob(d.dob)
    setVerified(true)
  }

  // Another name after Load details: the loaded details belong to someone else, so clear them
  function changeName(v: string) {
    setFullName(v)
    if (!verified) return
    setVerified(false)
    setStaffNo('')
    setPhone('')
    setEmail('')
    setGender('')
    setDob('')
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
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
    const { data, error } = await supabase.rpc('register_user', {
      p_staff_no: staffNo || null, // null: new staff, the admin assigns it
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
    setDone(
      (data as { pending?: boolean } | null)?.pending
        ? tr('Your account {0} is registered. You can sign in after your administrator assigns your staff no. and activates it.', username.trim())
        : tr('Your account {0} is ready. Sign in with your username and password.', username.trim()),
    )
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

        <h1>{tr('User Registration')}</h1>
        <p className="lg-lead">{tr('For staff without a user account. Enter your full name, then load your details or fill them in.')}</p>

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
              disabled={checking}
              onChange={(e) => changeName(e.target.value)}
              placeholder={tr('Type your full name')}
            />
            <datalist id="lg-staff-names">
              {/* suggestions only while typing; any other name can be entered too */}
              {fullName.trim() && names.map((n) => <option key={n} value={n} />)}
            </datalist>
          </label>

          <label className="lg-field">
            {tr('Staff No.')}
            <span className="lg-inline">
              <input value={staffNo} disabled placeholder={tr('Assigned by admin')} />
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
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={tr('e.g. name@example.com')}
            />
          </label>
          <p className="lg-hint lg-span2">{tr('Fill in at least one: phone number or email.')}</p>

          <label className="lg-field">
            {tr('Gender')}
            <select value={gender} onChange={(e) => setGender(e.target.value)}>
              <option value="">{tr('Select Gender')}</option>
              <option value="Male">{tr('Male')}</option>
              <option value="Female">{tr('Female')}</option>
            </select>
          </label>

          <label className="lg-field">
            {tr('Date of Birth')}
            <input type="date" min="1900-01-01" max={today()} value={dob} onChange={(e) => setDob(e.target.value)} />
          </label>

          <label className="lg-field">
            {tr('Username *')}
            <input
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={tr('e.g. ali.sales')}
            />
          </label>

          <span className="lg-span2-break" aria-hidden="true" />

          <label className="lg-field">
            {tr('Password *')}
            <PasswordInput value={password} onChange={setPassword} placeholder={tr('At least 8 characters')} />
          </label>

          <label className="lg-field">
            {tr('Confirm password *')}
            <PasswordInput value={password2} onChange={setPassword2} placeholder={tr('Reenter to confirm your password')} />
          </label>
        </div>

        <button type="submit" className="lg-submit" disabled={busy || checking}>
          {busy ? tr('Registering…') : tr('Register')}
        </button>
        <button type="button" className="lg-back" onClick={onBack} disabled={busy}>
          {tr('Go back')}
        </button>
      </form>
    </div>
  )
}
