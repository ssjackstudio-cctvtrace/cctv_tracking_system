import type { ReactNode } from 'react'
import './Tables.css'
import { tr } from './i18n'

export type Column<T> = { header: string; render: (row: T) => ReactNode }

type Props<T> = {
  columns: Column<T>[]
  rows: T[]
  loading: boolean
  error: string
  emptyMessage: string
  rowKey: (row: T) => string
  // 'center': headings and values in the middle of each column (event tables)
  align?: 'left' | 'center'
}

export function Badge({ text }: { text: string }) {
  return <span className={`badge badge-${text.toLowerCase().replace(/\s+/g, '-')}`}>{tr(text)}</span>
}

export default function DataTable<T>({ columns, rows, loading, error, emptyMessage, rowKey, align = 'left' }: Props<T>) {
  if (loading) return <p className="ds-empty">{tr("Loading…")}</p>
  if (error) return <p className="ds-error">{tr("Failed to load:")} {error}</p>
  if (rows.length === 0) return <p className="ds-empty">{tr(emptyMessage)}</p>

  return (
    <div className="table-wrap">
      <table className={align === 'center' ? 'table table--center' : 'table'}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.header}>{tr(c.header)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((c) => (
                <td key={c.header}>{c.render(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}