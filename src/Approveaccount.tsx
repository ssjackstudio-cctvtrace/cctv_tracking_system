import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import { TABLES } from './Usetable'
import { STAFF_ROLES, type Place } from './types'
import { loadStaff, type AccountRequest } from './Staffpage'
import { BackButton } from './Peoplecards'
import { NoticeIcon } from './Companiespage'
import './Members.css'
import './Newplace.css'
import './Places.css'
import { tr } from './i18n'
import { useDiscardGuard } from './Discardguard'

// Admin Panel → Staff → Account Request → Approved: the admin gives the staff no., place and
// role; the account becomes Approved and the person can sign in.
// Database functions (supabase/account_approval.sql): account_requests, approve_account

type PlaceOption = Pick<Place, 'place_id' | 'place_name'> & { company: { company_name: string } | null }
type StaffNo = { staff_no: string; full_name: string }
type Notice = { type: 'success' | 'error'; text: string }

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export default function ApproveAccountPage({ staffId, onBack }: { staffId: string; onBack: () => void }) {
  const [request, setRequest] = useState<AccountRequest | null>(null)
  const [places, setPlaces] = useState<PlaceOption[]>([])
  const [existing, setExisting] = useState<StaffNo[]>([]) // staff no. of every other staff
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [staffNo, setStaffNo] = useState('')
  const [typing, setTyping] = useState(false) // cursor in the Staff No box: show the existing ones
  const [placeId, setPlaceId] = useState('')
  const [role, setRole] = useState('')
  const [saving, setSaving] = useState(false)
  const [approved, setApproved] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const guard = useDiscardGuard(
    !approved &&
      !!request &&
      (staffNo !== (request.staff_no ?? '') || placeId !== (request.place_id ?? '') || role !== (request.role ?? '')),
    tr('Do you want to discard approving this account? The details you entered will not be saved.'),
  )

  useEffect(() => {
    let cancelled = false
    Promise.all([
      supabase.rpc('account_requests'),
      supabase
        .from(TABLES.place)
        .select('place_id, place_name, company(company_name)')
        .order('place_name', { ascending: true }),
      loadStaff(),
    ])
      .then(([r, p, staff]) => {
        if (cancelled) return
        if (r.error) throw new Error(r.error.message)
        if (p.error) throw new Error(p.error.message)
        const requests = (r.data ?? []) as AccountRequest[]
        const found = requests.find((x) => x.staff_id === staffId) ?? null
        // Other new requests only have a temporary staff no.: not shown
        const waiting = new Set(requests.filter((x) => x.new_staff).map((x) => x.staff_id))
        setExisting(staff.filter((s) => s.staff_id !== staffId && !waiting.has(s.staff_id)))
        setPlaces((p.data ?? []) as unknown as PlaceOption[])
        setRequest(found)
        setStaffNo(found?.staff_no ?? '')
        setPlaceId(found?.place_id ?? '')
        setRole(found?.role ?? '')
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [staffId])

  const q = staffNo.trim().toLowerCase()
  const matches = q ? existing.filter((s) => s.staff_no.toLowerCase().includes(q)) : []
  const duplicate = !!q && existing.some((s) => same(s.staff_no, staffNo))
  const companyName = places.find((p) => p.place_id === placeId)?.company?.company_name ?? ''
  const roleOptions: string[] =
    role && !(STAFF_ROLES as readonly string[]).includes(role) ? [...STAFF_ROLES, role] : [...STAFF_ROLES]

  async function handleApprove() {
    const fail = (text: string) => setNotice({ type: 'error', text })
    setNotice(null)
    if (!request) return
    if (!staffNo.trim()) return fail(tr('Enter the staff no.'))
    if (duplicate) return fail(tr('This staff no is already used. Enter another staff no.'))
    if (!placeId) return fail(tr('Choose the place.'))
    if (!role) return fail(tr('Choose the role.'))
    setSaving(true)
    const { error } = await supabase.rpc('approve_account', {
      p_staff_id: staffId,
      p_staff_no: staffNo.trim(),
      p_place_id: placeId,
      p_role: role,
    })
    setSaving(false)
    if (error) return fail(tr('Failed to approve the account {0}: {1}', request.username, tr(error.message)))
    setApproved(true)
    setNotice({ type: 'success', text: tr('The account {0} is approved as staff {1}', request.username, staffNo.trim()) })
  }

  return (
    <div className="nb-page">
      {guard.dialog}
      <BackButton label={tr('Back to Staff Menu')} onClick={onBack} />
      <h1>{tr('Approve Account')}</h1>
      <p className="ds-lead">{tr('Assign the staff no., place and role, then approve the staff.')}</p>

      {notice && (
        <p className={`bp-notice bp-notice-${notice.type}`} role="status">
          <NoticeIcon ok={notice.type === 'success'} />
          <span>{notice.text}</span>
        </p>
      )}
      {loading && <p className="ds-empty">{tr('Loading…')}</p>}
      {error && <p className="ds-error">{tr('Failed to load the account requests:')} {error}</p>}
      {!loading && !error && !request && (
        <p className="ds-empty">{tr('This request was not found: it is already approved or rejected.')}</p>
      )}

      {request && !loading && (
        <>
          <section className="mc pd-card sf-form">
            <div className="sf-grid">
              <label className="sf-field aa-no">
                <span>{tr('Staff No *')}</span>
                <input
                  value={staffNo}
                  autoComplete="off"
                  disabled={approved}
                  aria-invalid={duplicate}
                  onChange={(e) => {
                    setStaffNo(e.target.value)
                    setTyping(true)
                  }}
                  onFocus={() => setTyping(true)}
                  onBlur={() => setTyping(false)}
                  placeholder={tr('e.g. JS-0001')}
                />
                {typing && matches.length > 0 && (
                  <div className="aa-list">
                    <span className="aa-list-title">{tr('Existing staff no. (already used)')}</span>
                    {matches.map((s) => (
                      <span key={s.staff_no} className={same(s.staff_no, staffNo) ? 'aa-used' : undefined}>
                        {s.staff_no} – {s.full_name}
                      </span>
                    ))}
                  </div>
                )}
                {duplicate && (
                  <small className="aa-error">{tr('This staff no is already used. Enter another staff no.')}</small>
                )}
                {!request.new_staff && <small>{tr('This person is already in the staff list.')}</small>}
              </label>
              <label className="sf-field">
                <span>{tr('Staff Name')}</span>
                <input value={request.full_name} readOnly disabled />
              </label>
              <label className="sf-field">
                <span>{tr('Username')}</span>
                <input value={request.username} readOnly disabled />
              </label>
              <label className="sf-field">
                <span>{tr('Gender')}</span>
                <input value={request.gender ? tr(request.gender) : '-'} readOnly disabled />
              </label>
              <label className="sf-field">
                <span>{tr('Place *')}</span>
                <select value={placeId} disabled={approved} onChange={(e) => setPlaceId(e.target.value)}>
                  <option value="">{tr('Select place')}</option>
                  {places.map((p) => (
                    <option key={p.place_id} value={p.place_id}>
                      {p.place_name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sf-field">
                <span>{tr('Company')}</span>
                {/* From the chosen place's company: cannot be changed here */}
                <input value={placeId ? companyName || tr('N/A') : ''} readOnly disabled />
              </label>
              <label className="sf-field">
                <span>{tr('Role *')}</span>
                <select value={role} disabled={approved} onChange={(e) => setRole(e.target.value)}>
                  <option value="">{tr('Select role')}</option>
                  {roleOptions.map((r) => (
                    <option key={r} value={r}>
                      {tr(r)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>
          <div className="sf-footer">
            <button type="button" className="mc-btn sf-save" disabled={saving || approved} onClick={handleApprove}>
              {saving ? tr('Saving…') : tr('Approve Staff')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
