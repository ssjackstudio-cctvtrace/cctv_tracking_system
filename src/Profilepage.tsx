import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import { formatPhone, isFullMobile } from './phone'
import { GENDERS } from './Peoplecards'
import { NoticeIcon } from './Companiespage'
import './Members.css'
import './Newplace.css'
import './Places.css'
import { tr } from './i18n'
import { useDiscardGuard } from './Discardguard'

// Profile Details (sidebar → settings icon): the signed-in user's own staff record.
// Staff no., place, company, role and status are only shown: an admin changes them.
// Database functions (supabase/my_profile.sql): my_profile, update_my_profile
type Profile = {
  staff_no: string
  full_name: string
  username: string
  gender: string | null
  place_name: string | null
  company_name: string | null
  email: string | null
  phone_number: string | null
  dob: string | null
  role: string | null
  status: string
}
type Form = Record<'full_name' | 'username' | 'gender' | 'dob' | 'email' | 'phone_number', string>
type Notice = { type: 'success' | 'error'; text: string }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const USERNAME_RE = /^[A-Za-z0-9._-]{4,30}$/
const formOf = (p: Profile): Form => ({
  full_name: p.full_name,
  username: p.username,
  gender: p.gender ?? '',
  dob: p.dob ?? '',
  email: p.email ?? '',
  phone_number: p.phone_number ?? '',
})

export default function ProfilePage({ onSaved }: { onSaved: (username: string, fullName: string) => void }) {
  const [profile, setProfile] = useState<Profile | null>(null) // as saved
  const [form, setForm] = useState<Form | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const guard = useDiscardGuard(
    !!profile && JSON.stringify(form) !== JSON.stringify(formOf(profile)),
    tr('Do you want to discard editing your profile? Your changes will not be saved.'),
  )

  useEffect(() => {
    let cancelled = false
    supabase.rpc('my_profile').then(({ data, error }) => {
      if (cancelled) return
      if (error) return setError(error.message)
      const p = data as Profile | null
      if (!p) return setError(tr('Your session has ended. Sign in again.'))
      setProfile(p)
      setForm(formOf(p))
    })
    return () => {
      cancelled = true
    }
  }, [])

  const set = (key: keyof Form) => (e: { target: { value: string } }) => {
    const value = key === 'phone_number' ? formatPhone(e.target.value) : e.target.value
    setForm((f) => f && { ...f, [key]: value })
  }

  async function handleSave() {
    if (!form || !profile) return
    const fail = (text: string) => setNotice({ type: 'error', text })
    setNotice(null)
    const username = form.username.trim()
    const email = form.email.trim()
    const phone = form.phone_number.trim()
    if (!form.full_name.trim()) return fail(tr('Enter your full name.'))
    if (username !== profile.username && !USERNAME_RE.test(username))
      return fail(tr('Username: 4 to 30 letters, numbers, dots, dashes or underscores.'))
    if (email && !EMAIL_RE.test(email)) return fail(tr('Enter a valid email.'))
    if (phone !== (profile.phone_number ?? '') && phone.startsWith('01') && !isFullMobile(phone))
      return fail(tr('Enter the full phone number, e.g. 012-345 6789 or 011-2345 6789.'))
    if (form.dob && (form.dob < '1900-01-01' || form.dob > new Date().toISOString().slice(0, 10)))
      return fail(tr('Enter a valid date of birth.'))

    setSaving(true)
    const { data, error } = await supabase.rpc('update_my_profile', {
      p_full_name: form.full_name.trim(),
      p_username: username,
      p_gender: form.gender || null,
      p_dob: form.dob || null,
      p_email: email || null,
      p_phone_number: phone || null,
    })
    setSaving(false)
    if (error) return fail(tr('Failed to save your profile: {0}', tr(error.message)))
    const p = data as Profile
    setProfile(p)
    setForm(formOf(p))
    onSaved(p.username, p.full_name) // the sidebar shows the new name at once
    setNotice({ type: 'success', text: tr('Your profile is saved successfully') })
  }

  // Shown only
  const fixed = (label: string, value: string) => (
    <label className="sf-field">
      <span>{tr(label)}</span>
      <input value={value} readOnly disabled />
    </label>
  )

  return (
    <div className="nb-page">
      {guard.dialog}
      <h1>{tr('Profile Details')}</h1>
      <p className="ds-lead">{tr('View and edit your own details.')}</p>

      {notice && (
        <p className={`bp-notice bp-notice-${notice.type}`} role="status">
          <NoticeIcon ok={notice.type === 'success'} />
          <span>{notice.text}</span>
        </p>
      )}
      {!profile && !error && <p className="ds-empty">{tr('Loading…')}</p>}
      {error && <p className="ds-error">{tr('Failed to load your profile:')} {error}</p>}

      {profile && form && (
        <>
          <section className="mc pd-card sf-form">
            <div className="sf-grid pf-grid">
              {fixed('Staff No.', profile.staff_no)}
              <label className="sf-field">
                <span>{tr('Full name *')}</span>
                <input value={form.full_name} disabled={saving} onChange={set('full_name')} />
              </label>
              <label className="sf-field">
                <span>{tr('Username *')}</span>
                <input value={form.username} disabled={saving} autoComplete="username" onChange={set('username')} />
              </label>
              <label className="sf-field">
                <span>{tr('Gender')}</span>
                <select value={form.gender} disabled={saving} onChange={set('gender')}>
                  <option value="">{tr('Select gender')}</option>
                  {GENDERS.map((g) => (
                    <option key={g} value={g}>
                      {tr(g)}
                    </option>
                  ))}
                </select>
              </label>
              {fixed('Place', profile.place_name ?? '-')}
              {fixed('Company', profile.company_name ?? tr('N/A'))}
              <label className="sf-field">
                <span>{tr('Email')}</span>
                <input type="email" value={form.email} disabled={saving} onChange={set('email')} />
              </label>
              <label className="sf-field">
                <span>{tr('Phone number')}</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={form.phone_number}
                  disabled={saving}
                  onChange={set('phone_number')}
                  placeholder={tr('e.g. 012-345 6789')}
                />
              </label>
              <label className="sf-field">
                <span>{tr('Date of birth')}</span>
                <input type="date" value={form.dob} disabled={saving} onChange={set('dob')} />
              </label>
              {fixed('Role', profile.role ? tr(profile.role) : '-')}
              {fixed('Status', tr(profile.status))}
            </div>
          </section>
          <div className="sf-footer">
            <button type="button" className="mc-btn sf-save" disabled={saving} onClick={handleSave}>
              {saving ? tr('Saving…') : tr('Save Profile')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
