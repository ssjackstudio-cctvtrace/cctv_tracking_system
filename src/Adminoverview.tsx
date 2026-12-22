import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import { TABLES } from './Usetable'
import './Admin.css'
import { tr } from './i18n'

type Totals = { companies: number | null; places: number | null; activeStaff: number | null }

// Admin Panel → Overview: number of companies, places and active staff
export default function AdminOverview({ onOpen }: { onOpen: (section: 'company' | 'place' | 'staff') => void }) {
  const [totals, setTotals] = useState<Totals>({ companies: null, places: null, activeStaff: null })
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    Promise.all([
      supabase.from(TABLES.company).select('company_id', { count: 'exact', head: true }),
      supabase.from(TABLES.place).select('place_id', { count: 'exact', head: true }),
      supabase.from(TABLES.staff).select('staff_id', { count: 'exact', head: true }).eq('status', 'Active'),
    ]).then(([c, p, s]) => {
      if (cancelled) return
      const err = c.error ?? p.error ?? s.error
      if (err) setError(err.message)
      setTotals({ companies: c.count ?? 0, places: p.count ?? 0, activeStaff: s.count ?? 0 })
    })
    return () => {
      cancelled = true
    }
  }, [])

  const cards: { key: 'company' | 'place' | 'staff'; label: string; value: number | null }[] = [
    { key: 'company', label: 'Total Companies', value: totals.companies },
    { key: 'place', label: 'Total Places', value: totals.places },
    { key: 'staff', label: 'Total Active Staff', value: totals.activeStaff },
  ]

  return (
    <>
      <h1>{tr('Overview')}</h1>
      <p className="ds-lead">{tr('Companies, places and staff of the business.')}</p>
      {error && <p className="ds-error">{error}</p>}
      <div className="ap-totals">
        {cards.map((c) => (
          <button type="button" key={c.key} className={`ap-total ap-total--${c.key}`} onClick={() => onOpen(c.key)}>
            <span className="ap-total-label">{tr(c.label)}</span>
            <strong className="ap-total-value">{c.value === null ? '…' : c.value}</strong>
          </button>
        ))}
      </div>
    </>
  )
}
