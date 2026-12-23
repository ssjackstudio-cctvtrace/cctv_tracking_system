import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import { TABLES } from './Usetable'
import type { Company } from './types'
import { NoticeIcon } from './Companiespage'
import './Places.css'
import './Newplace.css'
import './Admin.css'
import { tr } from './i18n'
import { useDiscardGuard } from './Discardguard'

type Notice = { type: 'success' | 'error'; text: string }

function ArrowLeftIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  )
}

// Friendly text for the database's checks
function saveError(message: string, code?: string) {
  if (code === '23505') return tr('This company registration number is already used.')
  return message
}

// New Company (no companyId) or Edit Company (companyId): registration number + name
export default function CompanyFormPage({ companyId, onBack }: { companyId?: string; onBack: () => void }) {
  const isNew = !companyId
  const [regNo, setRegNo] = useState('')
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(!isNew)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [stored, setStored] = useState({ regNo: '', name: '' }) // as last loaded / saved
  const guard = useDiscardGuard(
    !saved && (regNo !== stored.regNo || name !== stored.name),
    isNew
      ? tr('Do you want to discard adding this company? The details you entered will not be saved.')
      : tr('Do you want to discard editing this company? Your changes will not be saved.'),
  )

  useEffect(() => {
    if (!companyId) return
    supabase
      .from(TABLES.company)
      .select('company_id, company_reg_no, company_name')
      .eq('company_id', companyId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) setLoadError(error.message)
        else if (!data) setLoadError(tr('Company not found. It may have been deleted.'))
        else {
          const c = data as Company
          setRegNo(c.company_reg_no)
          setName(c.company_name)
          setStored({ regNo: c.company_reg_no, name: c.company_name })
        }
        setLoading(false)
      })
  }, [companyId])

  // After adding a company, go back to the company list
  useEffect(() => {
    if (!saved) return
    const t = setTimeout(onBack, 1500)
    return () => clearTimeout(t)
  }, [saved, onBack])

  async function handleSave() {
    setNotice(null)
    const company_reg_no = regNo.trim()
    const company_name = name.trim()
    const fail = (text: string) => setNotice({ type: 'error', text })
    if (!company_reg_no) return fail(tr('Enter the company registration number.'))
    if (!company_name) return fail(tr('Enter the company name.'))

    setSaving(true)
    if (isNew) {
      const { error } = await supabase.from(TABLES.company).insert({ company_reg_no, company_name })
      setSaving(false)
      if (error) return fail(tr('Failed to save the company {0}: {1}', company_name, saveError(error.message, error.code)))
      setSaved(true)
      setNotice({ type: 'success', text: tr('The company {0} is saved successfully', company_name) })
      return
    }
    const { data, error } = await supabase
      .from(TABLES.company)
      .update({ company_reg_no, company_name })
      .eq('company_id', companyId)
      .select('company_id')
    setSaving(false)
    if (error) return fail(tr('Failed to update the company {0}: {1}', company_name, saveError(error.message, error.code)))
    if (!data || data.length === 0) return fail(tr('Failed to update the company {0}: {1}', company_name, tr('permission denied')))
    setStored({ regNo, name })
    setNotice({ type: 'success', text: tr('The company {0} is updated successfully', company_name) })
  }

  return (
    <div className="nb-page">
      {guard.dialog}
      <button type="button" className="bc-btn nb-back" onClick={onBack}>
        <ArrowLeftIcon />
        {tr('Back to Company Menu')}
      </button>

      <h1>{isNew ? tr('New Company') : tr('Edit Company')}</h1>
      <p className="ds-lead">
        {isNew ? tr('Enter the registered company details.') : tr('View and edit this company.')}
      </p>

      {notice && (
        <p className={`bp-notice bp-notice-${notice.type}`} role="status">
          <NoticeIcon ok={notice.type === 'success'} />
          <span>{notice.text}</span>
        </p>
      )}
      {loading && <p className="ds-empty">{tr('Loading…')}</p>}
      {loadError && <p className="ds-error">{loadError}</p>}

      {!loading && !loadError && (
        <>
          <section className="ds-panel nb-panel">
            <div className="nb-grid">
              <label className="nb-field">
                <span>{tr('Company Registration Number')}</span>
                <input value={regNo} onChange={(e) => setRegNo(e.target.value)} placeholder={tr('e.g. 202301012345 (1501234-A)')} />
              </label>
              <label className="nb-field">
                <span>{tr('Company Name')}</span>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr('e.g. Jack Studio Sdn. Bhd.')} />
              </label>
            </div>
          </section>
          <div className="nb-footer">
            <button type="button" className="nb-save" disabled={saving || saved} onClick={handleSave}>
              {saving ? tr('Saving…') : isNew ? tr('Save company') : tr('Update company')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
