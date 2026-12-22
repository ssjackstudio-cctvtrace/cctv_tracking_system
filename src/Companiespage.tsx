import { useEffect, useMemo, useState } from 'react'
import { supabase } from './lib/supabase'
import { TABLES } from './Usetable'
import type { Company } from './types'
import './Places.css'
import './Admin.css'
import { tr } from './i18n'

type Notice = { type: 'success' | 'error'; text: string }

export function EditIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
    </svg>
  )
}

export function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  )
}

export function NoticeIcon({ ok }: { ok: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      {ok ? <path d="m7.5 12.5 3 3 6-7" /> : <path d="m8.5 8.5 7 7M15.5 8.5l-7 7" />}
    </svg>
  )
}

// One company: registration number as the title, then label : value rows
function CompanyCard({
  company,
  busy,
  onEdit,
  onDelete,
}: {
  company: Company
  busy: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <div className="card bc">
      <h2 className="bc-title">{company.company_reg_no}</h2>
      <div className="bc-details">
        <div className="bc-row">
          <span className="bc-label">{tr('Company Name')}</span>
          <span className="bc-colon">:</span>
          <span className="bc-value">{company.company_name}</span>
        </div>
      </div>
      <div className="actions">
        <button className="bc-btn bc-btn-view" disabled={busy} onClick={onEdit}>
          <EditIcon />
          {tr('View & Edit')}
        </button>
        <button className="bc-btn bc-btn-delete" disabled={busy} onClick={onDelete}>
          <TrashIcon />
          {tr('Delete')}
        </button>
      </div>
    </div>
  )
}

// Admin Panel → Company: search by registration number or name, add, view & edit, delete
export default function CompaniesPage({ onAdd, onEdit }: { onAdd: () => void; onEdit: (companyId: string) => void }) {
  const [companies, setCompanies] = useState<Company[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [toDelete, setToDelete] = useState<Company | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)

  useEffect(() => {
    supabase
      .from(TABLES.company)
      .select('company_id, company_reg_no, company_name, created_at')
      .order('company_name', { ascending: true })
      .then(({ data, error }) => {
        if (error) setLoadError(error.message)
        else setCompanies((data ?? []) as Company[])
        setLoading(false)
      })
  }, [])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(t)
  }, [notice])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return companies
    return companies.filter(
      (c) => c.company_reg_no.toLowerCase().includes(q) || c.company_name.toLowerCase().includes(q),
    )
  }, [companies, search])

  async function confirmDelete() {
    if (!toDelete) return
    const c = toDelete
    setBusy(true)
    const { data, error } = await supabase
      .from(TABLES.company)
      .delete()
      .eq('company_id', c.company_id)
      .select('company_id')
    setBusy(false)
    setToDelete(null)
    if (error) {
      setNotice({ type: 'error', text: tr('Failed to delete the company {0}: {1}', c.company_name, error.message) })
      return
    }
    if (!data || data.length === 0) {
      setNotice({ type: 'error', text: tr('Failed to delete the company {0}: {1}', c.company_name, tr('permission denied')) })
      return
    }
    setCompanies((prev) => prev.filter((x) => x.company_id !== c.company_id))
    setNotice({ type: 'success', text: tr('The company {0} is deleted successfully', c.company_name) })
  }

  return (
    <>
      <h1>{tr('Company')}</h1>
      <p className="ds-lead">{tr('Search, view and manage the registered companies.')}</p>

      {notice && (
        <p className={`bp-notice bp-notice-${notice.type}`} role="status">
          <NoticeIcon ok={notice.type === 'success'} />
          <span>{notice.text}</span>
        </p>
      )}

      <div className="bp-toolbar">
        <input
          type="search"
          className="bp-search"
          placeholder={tr('Search company registration number or name')}
          aria-label={tr('Search company')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button type="button" className="bp-add" onClick={onAdd}>
          {tr('+ Add Company')}
        </button>
      </div>

      {loading && <p className="ds-empty">{tr('Loading…')}</p>}
      {loadError && <p className="ds-error">{tr('Failed to load the companies:')} {loadError}</p>}
      {!loading && !loadError && companies.length === 0 && <p className="ds-empty">{tr('No companies yet.')}</p>}
      {!loading && companies.length > 0 && filtered.length === 0 && (
        <p className="ds-empty">{tr('No companies match your search.')}</p>
      )}

      <div className="ap-grid">
        {filtered.map((c) => (
          <CompanyCard
            key={c.company_id}
            company={c}
            busy={busy}
            onEdit={() => onEdit(c.company_id)}
            onDelete={() => setToDelete(c)}
          />
        ))}
      </div>

      {toDelete && (
        <div className="bp-overlay">
          <div className="bp-dialog" role="alertdialog" aria-modal="true" aria-labelledby="cp-confirm-text">
            <p id="cp-confirm-text">
              {tr('Are you sure want to delete the company')} {toDelete.company_name}?
            </p>
            <p className="ap-muted">{tr('Places of this company are kept; their company becomes N/A.')}</p>
            <div className="actions">
              <button className="bc-btn bc-btn-danger" disabled={busy} onClick={confirmDelete}>
                {tr('Yes, delete')}
              </button>
              <button className="bc-btn" autoFocus disabled={busy} onClick={() => setToDelete(null)}>
                {tr('Cancel')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
