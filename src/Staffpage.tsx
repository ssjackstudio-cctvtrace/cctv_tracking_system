import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from './lib/supabase'
import { TABLES } from './Usetable'
import type { Place, Staff } from './types'
import { DetailList, GENDERS, StatusBadge, orDash } from './Peoplecards'
import { EditIcon, NoticeIcon } from './Companiespage'
import './Members.css'
import './Places.css'
import { tr } from './i18n'

export type StaffRow = Staff & { place: { place_name: string; company: { company_name: string } | null } | null }

// select s.staff_no, s.full_name, s.phone_number, s.email, s.gender, s.dob, s.role, s.status,
//        s.designed_at, s.resigned_at, b.place_name, c.company_name
// from staff s join place b on s.place_id = b.place_id left join company c on b.company_id = c.company_id
export const STAFF_COLUMNS =
  'staff_id, staff_no, full_name, phone_number, email, consent_pdpa, gender, dob, role, status, designed_at, resigned_at, place_id, place!inner(place_name, company(company_name))'
const STATUSES: Staff['status'][] = ['Active', 'Inactive', 'Resigned']

// Reads every staff (pages of 1,000, up to 10,000 rows)
export async function loadStaff(): Promise<StaffRow[]> {
  const out: StaffRow[] = []
  for (let from = 0; from < 10000; from += 1000) {
    const { data, error } = await supabase
      .from(TABLES.staff)
      .select(STAFF_COLUMNS)
      .order('staff_no', { ascending: true })
      .range(from, from + 999)
    if (error) throw new Error(error.message)
    const rows = (data ?? []) as unknown as StaffRow[]
    out.push(...rows)
    if (rows.length < 1000) break
  }
  return out
}

// A Pending account (supabase/account_approval.sql: account_requests).
// new_staff: made by the registration, so there is no staff no. / place yet;
// otherwise this person was already in the staff list.
export type AccountRequest = {
  staff_id: string
  full_name: string
  username: string
  gender: Staff['gender']
  new_staff: boolean
  staff_no: string | null
  place_id: string | null
  role: string | null
  created_at: string
}

// A new password from Password Recovery, waiting for approval (supabase/password_recovery.sql)
type ResetRequest = Pick<AccountRequest, 'staff_id' | 'full_name' | 'username' | 'gender'>

// staff_id → username of the Approved accounts (USER_ACCOUNT itself cannot be read here)
type Usernames = Record<string, string>

// The signed-in user of this tab: their own staff card / details show (YOU)
export type SignedInUser = { username: string; fullName: string }
export const isYou = (me: SignedInUser, username: string | undefined, fullName: string) =>
  !!username && username === me.username && fullName === me.fullName

function StaffCard({ staff, username, you, onView }: { staff: StaffRow; username?: string; you: boolean; onView: () => void }) {
  return (
    <div className="mc">
      <h2 className="mc-title">
        {staff.staff_no}
        {you && ` ${tr('(YOU)')}`}
      </h2>
      <DetailList
        rows={[
          { label: 'Staff Name', value: staff.full_name },
          { label: 'Username', value: orDash(username) },
          { label: 'Gender', value: staff.gender ? tr(staff.gender) : '-' },
          { label: 'Place Worked', value: orDash(staff.place?.place_name) },
          { label: 'Company', value: staff.place?.company?.company_name ?? tr('N/A') },
          { label: 'Role', value: staff.role ? tr(staff.role) : '-' },
          { label: 'Status', value: <StatusBadge status={staff.status} /> },
        ]}
      />
      <div className="mc-actions">
        <button type="button" className="bc-btn bc-btn-view" onClick={onView}>
          <EditIcon />
          {tr("View & Edit")}
        </button>
      </div>
    </div>
  )
}

// Account Request tab: one person waiting for approval
function RequestCard({
  request,
  reset,
  busy,
  onApprove,
  onReject,
}: {
  request: ResetRequest
  reset?: boolean // a password reset, not a new account
  busy: boolean
  onApprove: () => void
  onReject: () => void
}) {
  return (
    <div className="mc">
      <h2 className="mc-title">{request.full_name}</h2>
      <DetailList
        rows={[
          { label: 'Username', value: request.username },
          { label: 'Gender', value: request.gender ? tr(request.gender) : '-' },
          ...(reset ? [{ label: 'Request', value: tr('Password reset') }] : []),
        ]}
      />
      <div className="mc-actions ar-actions">
        <button type="button" className="bc-btn ar-approve" disabled={busy} onClick={onApprove}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
          {tr('Approved')}
        </button>
        <button type="button" className="bc-btn bc-btn-delete" disabled={busy} onClick={onReject}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
          {tr('Rejected')}
        </button>
      </div>
    </div>
  )
}

export default function StaffPage({
  me,
  onView,
  onAdd,
  onApprove,
}: {
  me: SignedInUser
  onView: (staffId: string) => void
  onAdd: () => void
  onApprove: (staffId: string) => void
}) {
  // Tab in the address (?tab=request), so "Back to Staff Menu" returns to the same tab
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'request' ? 'request' : 'approved'
  const [requests, setRequests] = useState<AccountRequest[]>([])
  const [requestsLoading, setRequestsLoading] = useState(true)
  const [requestsError, setRequestsError] = useState('')
  const [toReject, setToReject] = useState<AccountRequest | null>(null)
  const [resets, setResets] = useState<ResetRequest[]>([])
  const [resetsError, setResetsError] = useState('')
  const [toReset, setToReset] = useState<{ request: ResetRequest; approve: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [staff, setStaff] = useState<StaffRow[]>([])
  const [usernames, setUsernames] = useState<Usernames>({})
  const [usernameError, setUsernameError] = useState('')
  const [places, setPlaces] = useState<Pick<Place, 'place_id' | 'place_name'>[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [search, setSearch] = useState('')
  const [place, setPlace] = useState('') // place_id; '' = all places
  const [gender, setGender] = useState('') // '' = all genders
  const [status, setStatus] = useState('') // '' = all statuses

  useEffect(() => {
    let cancelled = false
    Promise.all([
      loadStaff(),
      supabase.from(TABLES.place).select('place_id, place_name').order('place_name', { ascending: true }),
    ])
      .then(([rows, b]) => {
        if (cancelled) return
        setStaff(rows)
        if (b.error) setLoadError(b.error.message)
        else setPlaces((b.data ?? []) as Pick<Place, 'place_id' | 'place_name'>[])
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : tr('Failed to load staff'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    supabase.rpc('staff_usernames').then(({ data, error }) => {
      if (cancelled) return
      if (error) setUsernameError(error.message)
      else setUsernames((data ?? {}) as Usernames)
    })
    supabase.rpc('account_requests').then(({ data, error }) => {
      if (cancelled) return
      if (error) setRequestsError(error.message)
      else setRequests((data ?? []) as AccountRequest[])
      setRequestsLoading(false)
    })
    supabase.rpc('password_reset_requests').then(({ data, error }) => {
      if (cancelled) return
      if (error) setResetsError(error.message)
      else setResets((data ?? []) as ResetRequest[])
    })
    return () => {
      cancelled = true
    }
  }, [])

  // Hide the result message after a few seconds
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(t)
  }, [notice])

  // Rejected: the account is deleted (and the staff record that the registration made)
  async function confirmReject() {
    if (!toReject) return
    const r = toReject
    setBusy(true)
    const { error } = await supabase.rpc('reject_account', { p_staff_id: r.staff_id })
    setBusy(false)
    setToReject(null)
    if (error) {
      setNotice({ type: 'error', text: tr('Failed to reject the account {0}: {1}', r.username, tr(error.message)) })
      return
    }
    setRequests((prev) => prev.filter((x) => x.staff_id !== r.staff_id))
    if (r.new_staff) setStaff((prev) => prev.filter((x) => x.staff_id !== r.staff_id))
    setNotice({ type: 'success', text: tr('The account {0} is rejected and deleted', r.username) })
  }

  // Password reset: approved = the new password works; rejected = the old one stays
  async function confirmReset() {
    if (!toReset) return
    const { request: r, approve } = toReset
    setBusy(true)
    const { error } = await supabase.rpc(approve ? 'approve_password_reset' : 'reject_password_reset', { p_staff_id: r.staff_id })
    setBusy(false)
    setToReset(null)
    if (error) {
      setNotice({ type: 'error', text: tr('Failed to answer the password reset of {0}: {1}', r.username, tr(error.message)) })
      return
    }
    setResets((prev) => prev.filter((x) => x.staff_id !== r.staff_id))
    setNotice({
      type: 'success',
      text: approve
        ? tr('The new password of {0} is approved', r.username)
        : tr('The new password of {0} is rejected. The old password stays.', r.username),
    })
  }

  const [filteredRequests, filteredResets] = useMemo(() => {
    const q = search.trim().toLowerCase()
    const match = (r: ResetRequest) => {
      if (gender && r.gender !== gender) return false
      return !q || [r.full_name, r.username].some((v) => v.toLowerCase().includes(q))
    }
    return [requests.filter(match), resets.filter(match)]
  }, [requests, resets, search, gender])
  const requestCount = requests.length + resets.length

  // Live filtering: runs on every keystroke / filter change
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    // New people waiting for approval are not staff yet: only in Account Request
    const waiting = new Set(requests.filter((r) => r.new_staff).map((r) => r.staff_id))
    return staff.filter((s) => {
      if (waiting.has(s.staff_id)) return false
      if (place && s.place_id !== place) return false
      if (gender && s.gender !== gender) return false
      if (status && s.status !== status) return false
      if (!q) return true
      return [s.staff_no, s.full_name, s.email].some((v) => (v ?? '').toLowerCase().includes(q))
    })
  }, [staff, requests, search, place, gender, status])

  return (
    <>
      <h1>{tr("Staff")}</h1>
      <p className="ds-lead">{tr("Search and view the staff of every place.")}</p>

      {notice && (
        <p className={`bp-notice bp-notice-${notice.type}`} role="status">
          <NoticeIcon ok={notice.type === 'success'} />
          <span>{notice.text}</span>
        </p>
      )}

      <div className="tabs">
        <button type="button" className={tab === 'request' ? 'active' : ''} onClick={() => setParams({ tab: 'request' }, { replace: true })}>
          {tr('Account Request')}
          {requestCount > 0 && ` (${requestCount})`}
        </button>
        <button type="button" className={tab === 'approved' ? 'active' : ''} onClick={() => setParams({}, { replace: true })}>
          {tr('Approved')}
        </button>
      </div>

      {tab === 'request' ? (
      <>
      <div className="mp-toolbar mp-toolbar--request">
        <input
          type="search"
          className="mp-search"
          placeholder={tr("Search name or username")}
          aria-label={tr("Search account request")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className="mp-select" aria-label={tr("Filter by gender")} value={gender} onChange={(e) => setGender(e.target.value)}>
          <option value="">{tr("All genders")}</option>
          {GENDERS.map((g) => (
            <option key={g} value={g}>
              {tr(g)}
            </option>
          ))}
        </select>
      </div>

      {requestsLoading && <p className="ds-empty">{tr("Loading…")}</p>}
      {requestsError && <p className="ds-error">{tr("Failed to load the account requests:")} {requestsError}</p>}
      {resetsError && <p className="ds-error">{tr("Failed to load the password reset requests:")} {resetsError}</p>}
      {!requestsLoading && !requestsError && !resetsError && requestCount === 0 && <p className="ds-empty">{tr("No account requests.")}</p>}
      {requestCount > 0 && filteredRequests.length + filteredResets.length === 0 && <p className="ds-empty">{tr("No account requests match your search.")}</p>}

      <div className="mp-grid">
        {filteredRequests.map((r) => (
          <RequestCard
            key={r.staff_id}
            request={r}
            busy={busy}
            onApprove={() => onApprove(r.staff_id)}
            onReject={() => setToReject(r)}
          />
        ))}
        {filteredResets.map((r) => (
          <RequestCard
            key={`reset-${r.staff_id}`}
            request={r}
            reset
            busy={busy}
            onApprove={() => setToReset({ request: r, approve: true })}
            onReject={() => setToReset({ request: r, approve: false })}
          />
        ))}
      </div>
      </>
      ) : (
      <>
      <div className="mp-toolbar mp-toolbar--staff">
        <input
          type="search"
          className="mp-search"
          placeholder={tr("Search staff no, name or email")}
          aria-label={tr("Search staff")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className="mp-select" aria-label={tr("Filter by place")} value={place} onChange={(e) => setPlace(e.target.value)}>
          <option value="">{tr("All places")}</option>
          {places.map((b) => (
            <option key={b.place_id} value={b.place_id}>
              {b.place_name}
            </option>
          ))}
        </select>
        <select className="mp-select" aria-label={tr("Filter by gender")} value={gender} onChange={(e) => setGender(e.target.value)}>
          <option value="">{tr("All genders")}</option>
          {GENDERS.map((g) => (
            <option key={g} value={g}>
              {tr(g)}
            </option>
          ))}
        </select>
        <select className="mp-select" aria-label={tr("Filter by status")} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{tr("All statuses")}</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {tr(s)}
            </option>
          ))}
        </select>
        <button type="button" className="mc-btn mp-add" onClick={onAdd}>
          {tr("Add Staff")}
        </button>
      </div>

      {loading && <p className="ds-empty">{tr("Loading…")}</p>}
      {loadError && <p className="ds-error">{tr("Failed to load staff:")} {loadError}</p>}
      {usernameError && <p className="ds-error">{tr("Failed to load usernames:")} {usernameError}</p>}
      {requestsError && <p className="ds-error">{tr("Failed to load the account requests:")} {requestsError}</p>}
      {!loading && !loadError && staff.length === 0 && <p className="ds-empty">{tr("No staff found.")}</p>}
      {!loading && staff.length > 0 && filtered.length === 0 && <p className="ds-empty">{tr("No staff match your search.")}</p>}

      <div className="mp-grid">
        {filtered.map((s) => (
          <StaffCard
            key={s.staff_id}
            staff={s}
            username={usernames[s.staff_id]}
            you={isYou(me, usernames[s.staff_id], s.full_name)}
            onView={() => onView(s.staff_id)}
          />
        ))}
      </div>
      </>
      )}

      {toReset && (
        <div className="bp-overlay">
          <div className="bp-dialog" role="alertdialog" aria-modal="true" aria-labelledby="pr-confirm-text">
            <p id="pr-confirm-text">
              {toReset.approve
                ? tr('Approve the new password of {0} ({1})? First check with this staff that they asked for it.', toReset.request.full_name, toReset.request.username)
                : tr('Reject the new password of {0} ({1})? The old password stays.', toReset.request.full_name, toReset.request.username)}
            </p>
            <div className="actions">
              <button className={toReset.approve ? 'bc-btn ar-approve' : 'bc-btn bc-btn-danger'} disabled={busy} onClick={confirmReset}>
                {toReset.approve ? tr('Yes, approve') : tr('Yes, reject')}
              </button>
              <button className="bc-btn" autoFocus disabled={busy} onClick={() => setToReset(null)}>
                {tr('Cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {toReject && (
        <div className="bp-overlay">
          <div className="bp-dialog" role="alertdialog" aria-modal="true" aria-labelledby="ar-confirm-text">
            <p id="ar-confirm-text">
              {tr('Reject and delete the account {0} of {1}? This cannot be undone.', toReject.username, toReject.full_name)}
            </p>
            <div className="actions">
              <button className="bc-btn bc-btn-danger" disabled={busy} onClick={confirmReject}>
                {tr('Yes, reject')}
              </button>
              <button className="bc-btn" autoFocus disabled={busy} onClick={() => setToReject(null)}>
                {tr('Cancel')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
