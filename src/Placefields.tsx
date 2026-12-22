import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import { TABLES } from './Usetable'
import { PLACE_TYPES, type Company, type PlaceType } from './types'
import { tr } from './i18n'

type CompanyOption = Pick<Company, 'company_id' | 'company_reg_no' | 'company_name'>

// Companies for the "Company" select (Admin Panel → Company)
export function useCompanies() {
  const [companies, setCompanies] = useState<CompanyOption[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    let cancelled = false
    supabase
      .from(TABLES.company)
      .select('company_id, company_reg_no, company_name')
      .order('company_name', { ascending: true })
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) setError(error.message)
        else setCompanies((data ?? []) as CompanyOption[])
      })
    return () => {
      cancelled = true
    }
  }, [])
  return { companies, error }
}

type Props = {
  placeType: PlaceType
  setPlaceType: (v: PlaceType) => void
  companyId: string // '' = no company
  setCompanyId: (v: string) => void
}

// New Place / Edit Place: the type of place and its company (optional)
export default function PlaceTypeCompanyFields({ placeType, setPlaceType, companyId, setCompanyId }: Props) {
  const { companies, error } = useCompanies()
  return (
    <>
      <label className="nb-field">
        <span>{tr('Place type')}</span>
        <select value={placeType} onChange={(e) => setPlaceType(e.target.value as PlaceType)}>
          {PLACE_TYPES.map((t) => (
            <option key={t} value={t}>
              {tr(t)}
            </option>
          ))}
        </select>
      </label>

      <label className="nb-field">
        <span>
          {tr('Company')}
          {tr(' (optional)')}
        </span>
        <select value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
          <option value="">{tr('N/A')}</option>
          {companies.map((c) => (
            <option key={c.company_id} value={c.company_id}>
              {c.company_name} ({c.company_reg_no})
            </option>
          ))}
        </select>
        {error && <small className="ds-error">{tr('Failed to load the companies:')} {error}</small>}
      </label>
    </>
  )
}
