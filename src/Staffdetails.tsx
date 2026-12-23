import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import { TABLES } from './Usetable'
import { STAFF_ROLES, type Place, type Staff, type StaffEditable } from './types'
import { formatPhone } from './phone'
import { STAFF_COLUMNS, isYou, type SignedInUser, type StaffRow } from './Staffpage'
import { BackButton, GENDERS, StatusBadge } from './Peoplecards'
import { StaffPhotos, photoReady, uploadStaffPhotos, type PendingPhoto } from './Staffphotos'
import './Members.css'
import { tr } from './i18n'
import { useDiscardGuard } from './Discardguard'

// A place and its company (the staff's company comes from their place)
type PlaceOption = Pick<Place, 'place_id' | 'place_name'> & { company: { company_name: string } | null }
type Notice = { type: 'success' | 'error'; text: string }
const STATUSES: Staff['status'][] = ['Active', 'Inactive', 'Resigned']

// Every field as the form edits it (text; '' = empty)
type Form = {
  staff_no: string
  full_name: string
  place_id: string
  role: string
  phone_number: string
  email: string
  gender: string
  dob: string // YYYY-MM-DD
  consent_pdpa: string // 'Yes' | 'No' | ''
  status: string
  designed_at: string // YYYY-MM-DDTHH:mm (local time)
  resigned_at: string
}

// Add Staff: every field empty
const EMPTY: Form = {
  staff_no: '',
  full_name: '',
  place_id: '',
  role: 'Sales',
  phone_number: '',
  email: '',
  gender: '',
  dob: '',
  consent_pdpa: '',
  status: '',
  designed_at: '',
  resigned_at: '',
}

const pad = (n: number) => String(n).padStart(2, '0')
// timestamptz → value of a datetime-local input (local time)
const toLocalInput = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
// datetime-local value → ISO (null when empty)
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null)

// View & Edit: the saved values of this staff
const fromRow = (s: StaffRow): Form => ({
  staff_no: s.staff_no,
  full_name: s.full_name,
  place_id: s.place_id,
  role: s.role ?? '',
  phone_number: s.phone_number ?? '',
  email: s.email ?? '',
  gender: s.gender ?? '',
  dob: s.dob ?? '',
  consent_pdpa: s.consent_pdpa ? 'Yes' : 'No',
  status: s.status,
  designed_at: toLocalInput(s.designed_at),
  resigned_at: toLocalInput(s.resigned_at),
})

// Friendly text for the database's checks
function saveError(message: string, code?: string): string {
  if (code === '23505' && message.includes('staff_no')) return tr('This staff no is already used. Enter another staff no.')
  if (message.includes('staff_resigned_status_check')) return tr('A Resigned staff needs a Resigned at date.')
  if (message.includes('staff_resigned_at_check')) return tr('Resigned at cannot be before Designed at.')
  return message
}

// Add Staff (staffId undefined): empty form. View & Edit (staffId): the staff's saved details, editable.
export default function StaffDetailsPage({
  me,
  staffId,
  onBack,
  onCreated,
}: {
  me: SignedInUser
  staffId?: string
  onBack: () => void
  onCreated?: (staffId: string) => void
}) {
  const isNew = !staffId
  const [places, setPlaces] = useState<PlaceOption[]>([])
  const [staff, setStaff] = useState<StaffRow | null>(null)
  const [username, setUsername] = useState<string>() // of this staff, only to show (YOU)
  const [form, setForm] = useState<Form>(EMPTY)
  const [loading, setLoading] = useState(!isNew)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  // Photos chosen under PDPA consent (uploaded on save), and the reload signal for the saved ones
  const [photos, setPhotos] = useState<PendingPhoto[]>([])
  const [photosReload, setPhotosReload] = useState(0)
  // Add Staff: the staff row was created but some photos failed; Save again only retries the photos
  const [createdId, setCreatedId] = useState<string | null>(null)
  const guard = useDiscardGuard(
    photos.length > 0 || JSON.stringify(form) !== JSON.stringify(staff ? fromRow(staff) : EMPTY),
    isNew
      ? tr('Do you want to discard adding this staff? The details you entered will not be saved.')
      : tr('Do you want to discard editing this staff? Your changes will not be saved.'),
  )

  // Upload the photos that passed the check; keep the failed ones on the page.
  // Returns the error text, or '' when all are uploaded.
  async function savePhotos(id: string): Promise<string> {
    if (form.consent_pdpa !== 'Yes') return ''
    const failed = await uploadStaffPhotos(id, photos)
    const failedKeys = new Set(failed.map((f) => f.key))
    photos.forEach((p) => p.status === 'ok' && !failedKeys.has(p.key) && URL.revokeObjectURL(p.preview))
    setPhotos((prev) =>
      prev
        .filter((p) => p.status !== 'ok' || failedKeys.has(p.key))
        .map((p) => failed.find((f) => f.key === p.key) ?? p),
    )
    setPhotosReload((n) => n + 1)
    return failed.length ? tr("{0} photo(s) could not be uploaded: {1}", failed.length, failed[0].reason) : ''
  }

  const set = (key: keyof Form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))

  // Place choices
  useEffect(() => {
    let cancelled = false
    supabase
      .from(TABLES.place)
      .select('place_id, place_name, company(company_name)')
      .order('place_name', { ascending: true })
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) setError(error.message)
        else setPlaces((data ?? []) as unknown as PlaceOption[])
      })
    return () => {
      cancelled = true
    }
  }, [])

  // select s.* , b.place_name from staff s join place b on s.place_id = b.place_id where s.staff_id = <id>
  useEffect(() => {
    if (!staffId) {
      setStaff(null)
      setForm(EMPTY)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError('')
    supabase
      .from(TABLES.staff)
      .select(STAFF_COLUMNS)
      .eq('staff_id', staffId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) setError(error.message)
        else {
          const row = data as unknown as StaffRow | null
          setStaff(row)
          if (row) setForm(fromRow(row))
        }
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [staffId])

  // Username of this staff (without it, only (YOU) is not shown)
  useEffect(() => {
    if (!staffId) return
    let cancelled = false
    supabase.rpc('staff_usernames').then(({ data }) => {
      if (!cancelled) setUsername((data as Record<string, string> | null)?.[staffId])
    })
    return () => {
      cancelled = true
    }
  }, [staffId])

  async function handleSave() {
    const fail = (text: string) => setNotice({ type: 'error', text })
    setNotice(null)
    const staff_no = form.staff_no.trim()
    const full_name = form.full_name.trim()
    const email = form.email.trim()
    if (!staff_no) return fail(tr('Enter the staff no.'))
    if (!full_name) return fail(tr('Enter the staff name.'))
    if (!form.place_id) return fail(tr('Choose the place.'))
    if (!form.status) return fail(tr('Choose the status.'))
    if (!form.consent_pdpa) return fail(tr('Choose whether the staff gave PDPA consent.'))
    if (form.consent_pdpa === 'Yes' && photos.some((p) => p.status === 'checking'))
      return fail(tr('Wait until every photo has been checked.'))
    if (form.consent_pdpa === 'Yes' && photos.some((p) => p.status === 'ok' && !photoReady(p)))
      return fail(tr('Adjust every photo marked "Draw the boxes and choose the angle" (or remove it) before saving.'))
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(tr('Enter a valid email, or leave it empty.'))
    if (form.dob && (form.dob < '1900-01-01' || form.dob > new Date().toISOString().slice(0, 10)))
      return fail(tr('Enter a valid date of birth.'))
    if (form.status === 'Resigned' && !form.resigned_at) return fail(tr('A Resigned staff needs a Resigned at date.'))
    if (form.designed_at && form.resigned_at && form.resigned_at < form.designed_at)
      return fail(tr('Resigned at cannot be before Designed at.'))

    const values: Partial<StaffEditable> = {
      staff_no,
      full_name,
      place_id: form.place_id,
      role: form.role.trim() || null,
      phone_number: form.phone_number.trim() || null,
      email: email || null,
      gender: (form.gender || null) as Staff['gender'],
      dob: form.dob || null,
      consent_pdpa: form.consent_pdpa === 'Yes',
      status: form.status as Staff['status'],
      resigned_at: fromLocalInput(form.resigned_at),
    }
    // Designed at left empty on a new staff: the database sets it to now
    const designed = fromLocalInput(form.designed_at)
    if (designed) values.designed_at = designed

    setSaving(true)
    if (isNew) {
      // Staff already added on an earlier try: only the photos are left
      let newId = createdId
      if (!newId) {
        const { data, error } = await supabase.from(TABLES.staff).insert(values).select('staff_id').single()
        if (error || !data) {
          setSaving(false)
          return fail(tr("Failed to add the staff {0}: {1}", staff_no, saveError(error?.message ?? tr('no row returned'), error?.code)))
        }
        newId = (data as { staff_id: string }).staff_id
        setCreatedId(newId)
      }
      const photoError = await savePhotos(newId)
      setSaving(false)
      if (photoError)
        return fail(tr("The staff {0} is added, but {1}. Click Save Staff to try the photos again.", staff_no, photoError))
      setNotice({ type: 'success', text: tr("The staff {0} is added successfully", staff_no) })
      guard.allowLeave() // saved: open the new staff without asking
      onCreated?.(newId)
      return
    }
    const { data, error } = await supabase
      .from(TABLES.staff)
      .update(values)
      .eq('staff_id', staffId)
      .select(STAFF_COLUMNS)
    if (error || !data || data.length === 0) setSaving(false)
    if (error) return fail(tr("Failed to update the staff {0}: {1}", staff_no, saveError(error.message, error.code)))
    // RLS can block silently: no error, but zero rows come back
    if (!data || data.length === 0) return fail(tr("Failed to update the staff {0}: permission denied", staff_no))
    const row = data[0] as unknown as StaffRow
    const photoError = await savePhotos(staffId)
    setSaving(false)
    setStaff(row)
    setForm(fromRow(row))
    if (photoError) return fail(tr("The staff {0} is updated, but {1}", staff_no, photoError))
    setNotice({ type: 'success', text: tr("The staff {0} is updated successfully", staff_no) })
  }

  // Company of the chosen place ('' = none: shown as N/A)
  const companyName = places.find((p) => p.place_id === form.place_id)?.company?.company_name ?? ''
  // Roles to choose from (an older role not in the list is kept)
  const roleOptions: string[] = form.role && !(STAFF_ROLES as readonly string[]).includes(form.role)
    ? [...STAFF_ROLES, form.role]
    : [...STAFF_ROLES]

  return (
    <div className="nb-page">
      {guard.dialog}
      <BackButton label={tr("Back to Staff page")} onClick={onBack} />
      <h1>{isNew ? tr('Add Staff') : tr('Staff Details')}</h1>
      <p className="ds-lead">
        {isNew ? tr('Fill in the details of the new staff.') : tr('View and edit the details of this staff.')}
      </p>

      {notice && (
        <p className={notice.type === 'success' ? 'sf-notice sf-notice--ok' : 'ds-error'} role="status">
          {notice.text}
        </p>
      )}
      {loading && <p className="ds-empty">{tr("Loading…")}</p>}
      {error && <p className="ds-error">{tr("Failed to load the staff:")} {error}</p>}
      {!isNew && !loading && !error && !staff && <p className="ds-empty">{tr("This staff was not found.")}</p>}

      {(isNew || staff) && !loading && (
        <>
          <section className="mc pd-card sf-form">
            {!isNew && staff && (
              <h2 className="mc-title sf-title">
                {staff.staff_no}
                {isYou(me, username, staff.full_name) && <span>{tr('(YOU)')}</span>}
                <StatusBadge status={staff.status} />
              </h2>
            )}
            <div className="sf-grid">
              <label className="sf-field">
                <span>{tr("Staff No *")}</span>
                <input value={form.staff_no} onChange={set('staff_no')} placeholder={tr("e.g. JS-0001")} />
              </label>
              <label className="sf-field">
                <span>{tr("Staff Name *")}</span>
                <input value={form.full_name} onChange={set('full_name')} />
              </label>
              <label className="sf-field">
                <span>{tr("Place *")}</span>
                <select value={form.place_id} onChange={set('place_id')}>
                  <option value="">{tr("Select place")}</option>
                  {places.map((b) => (
                    <option key={b.place_id} value={b.place_id}>
                      {b.place_name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sf-field">
                <span>{tr("Company")}</span>
                {/* From the place's company (Admin Panel → Place): cannot be changed here */}
                <input value={companyName || tr('N/A')} readOnly disabled />
              </label>
              <label className="sf-field">
                <span>{tr("Role")}</span>
                <select value={form.role} onChange={set('role')}>
                  <option value="">{tr("Select role")}</option>
                  {roleOptions.map((r) => (
                    <option key={r} value={r}>
                      {tr(r)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sf-field">
                <span>{tr("Phone number")}</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={form.phone_number}
                  onChange={(e) => setForm((f) => ({ ...f, phone_number: formatPhone(e.target.value) }))}
                  placeholder={tr("e.g. 012-345 6789")}
                />
              </label>
              <label className="sf-field">
                <span>{tr("Email")}</span>
                <input type="email" value={form.email} onChange={set('email')} />
              </label>
              <label className="sf-field">
                <span>{tr("Gender")}</span>
                <select value={form.gender} onChange={set('gender')}>
                  <option value="">{tr("Select gender")}</option>
                  {GENDERS.map((g) => (
                    <option key={g} value={g}>
                      {tr(g)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sf-field">
                <span>{tr("Date of birth")}</span>
                <input type="date" value={form.dob} onChange={set('dob')} />
              </label>
              <label className="sf-field">
                <span>{tr("PDPA consent *")}</span>
                <select value={form.consent_pdpa} onChange={set('consent_pdpa')}>
                  <option value="">{tr("Select")}</option>
                  <option value="Yes">{tr("Yes")}</option>
                  <option value="No">{tr("No")}</option>
                </select>
              </label>
              <label className="sf-field">
                <span>{tr("Status *")}</span>
                <select value={form.status} onChange={set('status')}>
                  <option value="">{tr("Select status")}</option>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {tr(s)}
                    </option>
                  ))}
                </select>
              </label>
              {form.consent_pdpa === 'Yes' && (
                <StaffPhotos
                  staffId={staffId ?? createdId ?? undefined}
                  pending={photos}
                  setPending={setPhotos}
                  reloadKey={photosReload}
                  disabled={saving}
                />
              )}
              <label className="sf-field">
                <span>{tr("Designed at")}</span>
                <input type="datetime-local" value={form.designed_at} onChange={set('designed_at')} />
                {isNew && <small>{tr("Leave empty to use the time it is saved.")}</small>}
              </label>
              <label className="sf-field">
                <span>{tr("Resigned at")}</span>
                <input type="datetime-local" value={form.resigned_at} onChange={set('resigned_at')} />
                <small>{tr("Needed when the status is Resigned.")}</small>
              </label>
            </div>
          </section>
        </>
      )}

      {(isNew || staff) && !loading && (
        <div className="sf-footer">
          <button type="button" className="mc-btn sf-save" disabled={saving} onClick={handleSave}>
            {saving ? tr('Saving…') : isNew ? tr('Save Staff') : tr('Update Staff')}
          </button>
        </div>
      )}
    </div>
  )
}
