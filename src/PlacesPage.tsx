import { useEffect, useMemo, useState } from 'react'
import { supabase } from './lib/supabase'
import type { PlaceRow } from './PlaceCard'
import PlaceCard from './PlaceCard'
import './Places.css'
import { tr } from './i18n'

const COLUMNS =
  'place_id, place_name, place_type, company_id, company(company_name), house_unit, street, township, formatted_address, postal_code, city, state, country, google_place_id, latitude, longitude, created_at'

// Fields the search box looks through
const SEARCH_FIELDS = [
  'place_name',
  'formatted_address',
  'house_unit',
  'street',
  'township',
  'postal_code',
  'city',
  'state',
  'country',
] as const

type Props = {
  onAdd: () => void
  onManage: (placeId: string) => void
}

type Notice = { type: 'success' | 'error'; text: string }

function TickIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="m7.5 12.5 3 3 6-7" />
    </svg>
  )
}

function CrossIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="m8.5 8.5 7 7M15.5 8.5l-7 7" />
    </svg>
  )
}

export default function PlacesPage({ onAdd, onManage }: Props) {
  const [places, setPlaces] = useState<PlaceRow[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)

  const [search, setSearch] = useState('')
  const [stateFilter, setStateFilter] = useState('') // '' = all states

  const [toDelete, setToDelete] = useState<PlaceRow | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)

  // Load places once when the page opens
  useEffect(() => {
    supabase
      .from('place')
      .select(COLUMNS)
      .order('place_name', { ascending: true })
      .then(({ data, error }) => {
        if (error) setLoadError(error.message)
        else setPlaces(data as unknown as PlaceRow[])
        setLoading(false)
      })
  }, [])

  // Hide the result message after a few seconds
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(t)
  }, [notice])

  // Distinct states found in the place table
  const states = useMemo(
    () =>
      Array.from(new Set(places.map((b) => b.state).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b),
      ),
    [places],
  )

  // Live filtering: runs on every keystroke / state change
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return places.filter((b) => {
      if (stateFilter && b.state !== stateFilter) return false
      if (!q) return true
      return SEARCH_FIELDS.some((f) => (b[f] ?? '').toLowerCase().includes(q))
    })
  }, [places, search, stateFilter])

  async function confirmDelete() {
    if (!toDelete) return
    const place = toDelete

    const fail = (reason: string) =>
      setNotice({ type: 'error', text: tr("Failed to delete the place {0}: {1}", place.place_name, reason) })

    setBusy(true)


    const { data, error } = await supabase
      .from('place')
      .delete()
      .eq('place_id', place.place_id)
      .select('place_id')
    setBusy(false)
    setToDelete(null)

    if (error) {
      console.error('Delete place failed:', error)
      fail(error.message)
      return
    }
    // RLS can block silently: no error, but zero rows come back
    if (!data || data.length === 0) {
      fail(tr('permission denied (check the delete policy on the place table)'))
      return
    }

    const remaining = places.filter((b) => b.place_id !== place.place_id)
    setPlaces(remaining)
    // if the selected state no longer exists, go back to "All states"
    setStateFilter((prev) => (prev && !remaining.some((b) => b.state === prev) ? '' : prev))
    setNotice({ type: 'success', text: tr("The place {0} is deleted successfully", place.place_name) })
  }

  return (
    <>
      <h1>{tr("Place")}</h1>
      <p className="ds-lead">{tr("Search, view and manage your places.")}</p>

      {notice && (
        <p className={`bp-notice bp-notice-${notice.type}`} role="status">
          {notice.type === 'success' ? <TickIcon /> : <CrossIcon />}
          <span>{notice.text}</span>
        </p>
      )}

      <div className="bp-toolbar">
        <input
          type="search"
          className="bp-search"
          placeholder={tr("Search place")}
          aria-label={tr("Search place")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="bp-select"
          aria-label={tr("Filter by state")}
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
        >
          <option value="">{tr("All states")}</option>
          {states.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <button type="button" className="bp-add" onClick={onAdd}>
          {tr("+ Add place")}
        </button>
      </div>

      {loading && <p className="ds-empty">{tr("Loading…")}</p>}
      {loadError && <p className="ds-error">{tr("Failed to load places:")} {loadError}</p>}
      {!loading && !loadError && places.length === 0 && <p className="ds-empty">{tr("No places found.")}</p>}
      {!loading && places.length > 0 && filtered.length === 0 && (
        <p className="ds-empty">{tr("No places match your search.")}</p>
      )}

      <div className="bp-grid">
        {filtered.map((b) => (
          <PlaceCard
            key={b.place_id}
            place={b}
            busy={busy}
            onManage={onManage}
            onDelete={setToDelete}
          />
        ))}
      </div>

      {toDelete && (
        <div className="bp-overlay">
          <div className="bp-dialog" role="alertdialog" aria-modal="true" aria-labelledby="bp-confirm-text">
            <p id="bp-confirm-text">{tr("Are you sure want to delete the place")} {toDelete.place_name}?</p>
            <div className="actions">
              <button className="bc-btn bc-btn-danger" disabled={busy} onClick={confirmDelete}>
                {tr("Yes, delete")}
              </button>
              <button className="bc-btn" autoFocus disabled={busy} onClick={() => setToDelete(null)}>
                {tr("Cancel")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}