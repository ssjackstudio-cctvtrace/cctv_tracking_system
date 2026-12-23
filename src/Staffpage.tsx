import { useEffect, useMemo, useState } from 'react'
import { supabase } from './lib/supabase'
import { TABLES } from './Usetable'
import type { Place, Staff } from './types'
import { DetailList, GENDERS, StatusBadge, orDash } from './Peoplecards'
import { EditIcon } from './Companiespage'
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
async function loadStaff(): Promise<StaffRow[]> {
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

// staff_id → username (supabase/staff_usernames.sql: USER_ACCOUNT itself cannot be read here)
type Usernames = Record<string, string>

function StaffCard({ staff, username, onView }: { staff: StaffRow; username?: string; onView: () => void }) {
  return (
    <div className="mc">
      <h2 className="mc-title">{staff.staff_no}</h2>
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

export default function StaffPage({ onView, onAdd }: { onView: (staffId: string) => void; onAdd: () => void }) {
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
    return () => {
      cancelled = true
    }
  }, [])

  // Live filtering: runs on every keystroke / filter change
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return staff.filter((s) => {
      if (place && s.place_id !== place) return false
      if (gender && s.gender !== gender) return false
      if (status && s.status !== status) return false
      if (!q) return true
      return [s.staff_no, s.full_name, s.email].some((v) => (v ?? '').toLowerCase().includes(q))
    })
  }, [staff, search, place, gender, status])

  return (
    <>
      <h1>{tr("Staff")}</h1>
      <p className="ds-lead">{tr("Search and view the staff of every place.")}</p>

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
      {!loading && !loadError && staff.length === 0 && <p className="ds-empty">{tr("No staff found.")}</p>}
      {!loading && staff.length > 0 && filtered.length === 0 && <p className="ds-empty">{tr("No staff match your search.")}</p>}

      <div className="mp-grid">
        {filtered.map((s) => (
          <StaffCard key={s.staff_id} staff={s} username={usernames[s.staff_id]} onView={() => onView(s.staff_id)} />
        ))}
      </div>
    </>
  )
}
