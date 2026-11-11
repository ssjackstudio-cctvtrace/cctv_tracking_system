import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type UIEvent } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from './lib/supabase'
import { TABLES } from './Usetable'
import { MATCH_SELECT_NO, matchedNo, type RecognitionMatch } from './Recognition'
import BranchesPage from './BranchesPage'
import EditBranchPage from './Editbranch'
import CameraPage from './Camerapage'
import EdgeDevicePage from './Edgedevicepage'
import { EditEdgeDevicePage, NewEdgeDevicePage } from './Edgedeviceform'
import EventsPage, { type EventTab } from './Eventspage'
import MemberPage from './Memberpage'
import MemberDetailsPage from './Memberdetails'
import StaffPage from './Staffpage'
import StaffDetailsPage from './Staffdetails'
import TransactionsPage from './Transactionspage'
import DataTable, { Badge } from './Datatable'
import NewBranchPage from './Newbranchpage'
import { OPEN_MINUTES, closeMinutes } from './shopHours'
import { CustomersLineChart, SLOT_MINUTES, type TimelineSlot } from './Cameradetails'
import logoUrl from './assets/logo.png'
import './dashboard.css'
import { LANGS, getLang, setLang, tr, useLang, dateLocale, timeLocale } from './i18n'

// Each sidebar page has its own web address, e.g. /camera
type PageKey = 'dashboard' | 'branch' | 'camera' | 'edge-device' | 'eventhistory' | 'staff' | 'members' | 'transactions'

// Titles for sub-pages (the sidebar keeps the parent page highlighted on these)
const SUB_TITLES: { match: RegExp; title: string }[] = [
  { match: /^\/branch\/new$/, title: 'Add Branch' },
  { match: /^\/branch\/[^/]+\/edit$/, title: 'Edit Branch' },
  { match: /^\/camera\/new$/, title: 'Add Camera' },
  { match: /^\/camera\/[^/]+$/, title: 'Camera Details' },
  { match: /^\/camera\/[^/]+\/edit$/, title: 'Edit Camera' },
  { match: /^\/edge-device\/new$/, title: 'New AI Edge Box' },
  { match: /^\/edge-device\/[^/]+\/edit$/, title: 'Edit AI Edge Box' },
  { match: /^\/staff\/new$/, title: 'Add Staff' },
  { match: /^\/staff\/[^/]+$/, title: 'Staff Details' },
  { match: /^\/members\/[^/]+$/, title: 'Member Details' },
]

const NAV: { key: PageKey; label: string; icon: ReactNode }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: <path d="M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z" /> },
  { key: 'branch', label: 'Branch', icon: <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" /> },
  { key: 'edge-device', label: 'AI Edge Device', icon: <path d="M6 6h12v12H6zM9.5 9.5h5v5h-5zM9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" /> },
  { key: 'camera', label: 'Camera', icon: <path d="M3 7h4l2-3h6l2 3h4v13H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" /> },
  { key: 'eventhistory', label: 'Event History', icon: <path d="M13 2 4 14h7l-1 8 9-12h-7z" /> },
  { key: 'staff', label: 'Staff', icon: <path d="M9 2h6v4H9zM5 4h4M15 4h4v18H5V4M12 14a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8 19c.6-1.8 2.2-2.7 4-2.7s3.4.9 4 2.7" /> },
  { key: 'members', label: 'Member', icon: <path d="M3 5h18v14H3zM8 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5 16c.5-1.7 1.8-2.5 3-2.5s2.5.8 3 2.5M14 9h4M14 13h4" /> },
  { key: 'transactions', label: 'Transaction', icon: <path d="M3 7h16l-4-4M21 17H5l4 4" /> },
]

export function Logo() {
  // Decorative: the "JackStudio" name always sits next to it
  return <img className="ds-logo" src={logoUrl} alt="" />
}

type BranchOption = { branch_id: string; branch_name: string }
type Range = readonly [string, string] | null

type LatestEvent = {
  cctv_event_id: string
  direction: string
  track_region: string | null
  confidence: number
  event_time: string
  camera: { camera_name: string } | null
  visit: { visit_type: string; est_gender: string; est_age: number | null; branch: { branch_name: string } | null } | null
}

type LatestRecognition = {
  recognition_event_id: string
  match_score: number
  result: string
  event_time: string
  camera: { camera_name: string } | null
  visit: { est_gender: string; est_age: number | null; branch: { branch_name: string } | null } | null
} & RecognitionMatch // matched by body parts (body_template), a member OR a staff

type Counts = {
  passedCount: number | null
  passedMale: number | null
  passedFemale: number | null
  passedUnknown: number | null
  inCount: number | null
  inMale: number | null
  inFemale: number | null
  inUnknown: number | null
  dealed: number | null
}

type Tally = { all: number; male: number; female: number; unknown: number }

// One finished stay in the shop (Top 5 Longest Stay)
// fullName: the member's / staff's name (null for a Guest)
type Stay = { trackId: string; visitType: string; fullName: string | null; gender: string; seconds: number }

// One stay in ONE track region (Top 5 Longest Stay for Track Region)
// memberName: the member's full name (null unless visit_type is 'Member')
type RegionStay = {
  trackId: string
  visitType: string
  memberName: string | null
  region: string
  gender: string
  seconds: number
}
const STAY_REGIONS = ['Purchasing', 'Counter'] // track regions inside the shop

const pad = (n: number) => String(n).padStart(2, '0')
// Local calendar day of a timestamp, e.g. 2026-09-30
const dateKey = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
// DD Month YYYY, e.g. 05 March 2026
const fmtDate = (d: Date) =>
  d.toLocaleDateString(dateLocale(), { day: '2-digit', month: 'long', year: 'numeric' })
// DD Month YYYY hh:mm:ss AM/PM, e.g. 05 March 2026 03:45:12 PM (event time)
const fmtDateTime = (iso: string) => {
  const d = new Date(iso)
  return `${fmtDate(d)} ${d.toLocaleTimeString(timeLocale(), { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}`
}
// [start of the day, start of the next day] as ISO strings, for one date (YYYY-MM-DD)
const dayRange = (day: string): Range => {
  if (!day) return null
  const start = new Date(`${day}T00:00:00`)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  return [start.toISOString(), end.toISOString()]
}
const todayKey = () => dateKey(new Date().toISOString())
// True when the event happened while the shop was open (shopHours.ts):
// 10:00 AM – 10:00 PM Sun–Thu, 10:00 AM – 10:30 PM Fri–Sat (closing time itself excluded).
// JackStudio OS counts Passed By / Walk-in with the same rule (src/lib/store-hours.ts there).
const inOpenHours = (iso: string) => {
  const d = new Date(iso)
  const minutes = d.getHours() * 60 + d.getMinutes()
  return minutes >= OPEN_MINUTES && minutes < closeMinutes(d)
}

// Passed By / Walk-in count customers only: visit_type Guest or Member (a member is a customer;
// 'Customer' is listed too in case that value is added later). Staff are never counted.
// MUST stay the same as counted_visit_types in supabase/store_analytics_api.sql (JackStudio OS).
export const COUNTED_VISIT_TYPES = ['Guest', 'Member', 'Customer']
const isCounted = (visitType: string | undefined) => COUNTED_VISIT_TYPES.includes(visitType ?? 'Guest')

// One row per cctv_event: the visit (person, track_id) it belongs to, its direction and time
type PersonEvent = {
  visit_id: string
  direction: string
  track_region: string | null
  event_time: string
  visit: {
    est_gender: string
    track_id: string
    visit_type: string
    member: { full_name: string } | null
    staff: { full_name: string } | null
  } | null
}

// All cctv_event rows of the branch in the date range, oldest first
// (read in pages of 1,000, up to 50,000 rows)
async function loadPersonEvents(branch: string, range: Range): Promise<PersonEvent[]> {
  const out: PersonEvent[] = []
  for (let from = 0; from < 50000; from += 1000) {
    let q = supabase
      .from(TABLES.cctvEvent)
      .select(
        'visit_id, direction, track_region, event_time, camera!inner(edge_device!inner(branch_id)), visit!inner(est_gender, track_id, visit_type, member(full_name), staff(full_name))',
      )
    if (branch) q = q.eq('camera.edge_device.branch_id', branch)
    if (range) q = q.gte('event_time', range[0]).lt('event_time', range[1])
    const { data, error } = await q.order('event_time', { ascending: true }).range(from, from + 999)
    if (error) throw new Error(error.message)
    const rows = (data ?? []) as unknown as PersonEvent[]
    out.push(...rows)
    if (rows.length < 1000) break
  }
  return out
}

// People, not events: one person (one track_id) can be seen going In by several
// cameras and walk into several areas, so each number counts distinct track_ids.
//   Only events of a Guest / Member visit count (COUNTED_VISIT_TYPES); Staff are left out.
//   People Passed By = distinct track_ids with a Passed By event in track_region Traffic, during opening hours
//   People Walk-in = distinct track_ids with an In event in track_region Counter or Purchasing, during opening hours
//     (one track_id with In rows in several areas / from several cameras is one person)
//   (Male + Female + Unknown = the total)
// Time in the shop, per track_id: from an In (Purchasing / Counter) until the
// next Passed By (walked onto the Traffic walkway) or Out; a person who comes
// back in later adds that stay too. A stay that has not ended yet is left out.
export function countPeople(events: PersonEvent[]) {
  const people = new Map<
    string,
    {
      gender: string
      visitType: string
      fullName: string | null
      wentIn: boolean
      passedBy: boolean
      since: number | null
      seconds: number
      ended: boolean
    }
  >()
  // Per track_id: the track region they are in now (since an In there) and their longest region stay
  const regionStays = new Map<
    string,
    { region: string | null; since: number | null; best: RegionStay | null }
  >()
  for (const e of events) {
    // events come oldest first
    const key = e.visit?.track_id ?? e.visit_id
    const p = people.get(key) ?? {
      gender: e.visit?.est_gender ?? 'Unknown',
      visitType: e.visit?.visit_type ?? 'Guest',
      fullName: e.visit?.staff?.full_name ?? e.visit?.member?.full_name ?? null,
      wentIn: false,
      passedBy: false,
      since: null,
      seconds: 0,
      ended: false,
    }
    // counts: opening hours AND a customer visit (Guest / Member), see COUNTED_VISIT_TYPES
    const open = inOpenHours(e.event_time) && isCounted(e.visit?.visit_type)
    if (open && e.direction === 'Passed By' && e.track_region === 'Traffic') p.passedBy = true
    const t = new Date(e.event_time).getTime()
    if (e.direction === 'In') {
      if (open && (e.track_region === 'Counter' || e.track_region === 'Purchasing')) p.wentIn = true
      if (p.since === null) p.since = t // came into the shop (another In while inside = moved to another area)
    } else if ((e.direction === 'Passed By' || e.direction === 'Out') && p.since !== null) {
      p.seconds += Math.max(0, (t - p.since) / 1000)
      p.since = null
      p.ended = true
    }
    people.set(key, p)

    // Time in a track region = from the In record there until the NEXT record of the same
    // track_id (an In to the other region, Passed By or Out). Another In to the same region
    // (e.g. seen by another camera) continues the same stay. A stay not ended yet is left out.
    const r = regionStays.get(key) ?? { region: null, since: null, best: null }
    if (r.region !== null && r.since !== null && !(e.direction === 'In' && e.track_region === r.region)) {
      const seconds = Math.round(Math.max(0, (t - r.since) / 1000))
      if (seconds >= 1 && (!r.best || seconds > r.best.seconds)) {
        r.best = {
          trackId: key,
          visitType: p.visitType,
          memberName: p.visitType === 'Member' ? (e.visit?.member?.full_name ?? null) : null,
          region: r.region,
          gender: p.gender,
          seconds,
        }
      }
      r.region = null
      r.since = null
    }
    if (e.direction === 'In' && e.track_region && STAY_REGIONS.includes(e.track_region) && r.region === null) {
      r.region = e.track_region
      r.since = t
    }
    regionStays.set(key, r)
  }
  const tally = (list: { gender: string }[]): Tally => {
    const male = list.filter((p) => p.gender === 'Male').length
    const female = list.filter((p) => p.gender === 'Female').length
    return { all: list.length, male, female, unknown: list.length - male - female }
  }
  const walkIn = tally([...people.values()].filter((p) => p.wentIn))
  const passedBy = tally([...people.values()].filter((p) => p.passedBy))
  // Customers only (visit_type Guest / Member, COUNTED_VISIT_TYPES): Staff stays are left out of
  // Top 5 Customer Longest Stay and the Average Daily Time Taken
  const stays: Stay[] = [...people.entries()]
    .filter(([, p]) => p.ended && p.seconds >= 1 && isCounted(p.visitType))
    .map(([trackId, p]) => ({
      trackId,
      visitType: p.visitType,
      fullName: p.visitType === 'Guest' ? null : p.fullName,
      gender: p.gender,
      seconds: Math.round(p.seconds),
    }))
    .sort((x, y) => y.seconds - x.seconds)
  const longest = stays.slice(0, 5)
  // Average time in the shop of every customer with a finished stay on the day (null = no finished stays)
  const averageStay = stays.length ? Math.round(stays.reduce((sum, s) => sum + s.seconds, 0) / stays.length) : null
  // Each track_id once, with its longest stay in one track region (customers only: no Staff)
  const regionLongest = [...regionStays.values()]
    .flatMap((r) => (r.best && isCounted(r.best.visitType) ? [r.best] : []))
    .sort((x, y) => y.seconds - x.seconds)
    .slice(0, 5)
  return { in: walkIn, passedBy, longest, averageStay, stayCount: stays.length, regionLongest }
}

// Line graph of the Dashboard: Passed By / Walk-in per 30 minutes of one day (day = YYYY-MM-DD),
// opening to closing time. Same rule as the Passed By / Walk-in cards (countPeople): customers only,
// opening hours, Passed By = a Passed By event in Traffic, Walk-in = an In event in Counter / Purchasing;
// each track_id counted once per direction, in the 30 minutes of its first such event.
// So the points of each line add up to the number on its card.
function customerSlots(events: PersonEvent[], day: string): TimelineSlot[] {
  const now = new Date()
  const dayDate = new Date(`${day}T00:00:00`)
  const open = new Date(dayDate)
  open.setHours(0, OPEN_MINUTES, 0, 0)
  const count = (closeMinutes(dayDate) - OPEN_MINUTES) / SLOT_MINUTES
  const slots: TimelineSlot[] = Array.from({ length: count }, (_, i) => ({
    start: new Date(open.getTime() + i * SLOT_MINUTES * 60_000),
    passedBy: 0,
    in: 0,
  }))
  const seen = { passedBy: new Set<string>(), in: new Set<string>() }
  for (const e of events) {
    // events come oldest first
    if (!inOpenHours(e.event_time) || !isCounted(e.visit?.visit_type)) continue
    const dir =
      e.direction === 'Passed By' && e.track_region === 'Traffic'
        ? 'passedBy'
        : e.direction === 'In' && (e.track_region === 'Counter' || e.track_region === 'Purchasing')
          ? 'in'
          : null
    if (!dir) continue
    const key = e.visit?.track_id ?? e.visit_id
    if (seen[dir].has(key)) continue
    seen[dir].add(key)
    const i = Math.floor((new Date(e.event_time).getTime() - open.getTime()) / (SLOT_MINUTES * 60_000))
    if (i >= 0 && i < count) slots[i][dir] += 1
  }
  // Only up to now: the rest of today has not happened yet (a past day shows every slot)
  return slots.filter((s) => s.start <= now)
}

// 4354 s → "1 hr 12 min 34 sec", 754 s → "12 min 34 sec", 45 s → "45 sec"
const fmtStay = (seconds: number) => {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (seconds >= 3600) return tr('{0} hr {1} min {2} sec', h, pad(m), pad(s))
  if (seconds >= 60) return tr('{0} min {1} sec', m, pad(s))
  return tr('{0} sec', s)
}

// Average Daily Time Taken: average stay of everyone who finished a stay on the day
function AverageStay({
  branchName,
  seconds,
  count,
  loading,
}: {
  branchName: string
  seconds: number | null
  count: number | null
  loading: boolean
}) {
  return (
    <section className="ds-panel ds-avgstay">
      <h2>{tr("Average Daily Time Taken Customer Staying in")} {branchName || '—'}</h2>
      <p className="ds-stay-note">
        {tr("Average time from walking in until Passed By, over every customer (Guest / Member) with a finished stay on this day. Staff are not counted.")}
      </p>
      {loading && seconds === null ? (
        <p className="ds-empty">{tr("Loading…")}</p>
      ) : seconds === null ? (
        <p className="ds-empty">{tr("No finished stays on this day yet.")}</p>
      ) : (
        <div className="ds-avgstay-value">
          <strong>{fmtStay(seconds)}</strong>
          <span>
            {tr(count === 1 ? 'Based on {0} person' : 'Based on {0} people', count)}
          </span>
        </div>
      )}
    </section>
  )
}

// Top 5 Longest Stay: podium for the top 3 (2nd, 1st, 3rd), then 4th and 5th as rows
function LongestStay({ branchName, stays, loading }: { branchName: string; stays: Stay[] | null; loading: boolean }) {
  const podium = stays ? [stays[1], stays[0], stays[2]] : []
  const places = [2, 1, 3]
  return (
    <section className="ds-panel ds-stay">
      <h2>{tr("Top 5 Customer Longest Stay in")} {branchName || '—'}</h2>
      <p className="ds-stay-note">{tr("Time from walking in (Purchasing / Counter) until Passed By on the Traffic walkway.")}</p>
      {loading && !stays ? (
        <p className="ds-empty">{tr("Loading…")}</p>
      ) : !stays || stays.length === 0 ? (
        <p className="ds-empty">{tr("No finished stays on this day yet.")}</p>
      ) : (
        <>
          <div className="ds-podium">
            {podium.map((s, i) =>
              s ? (
                <div className={`ds-podium-card ds-podium-card--${places[i]}`} key={s.trackId}>
                  <span className="ds-podium-rank">{places[i]}</span>
                  <dl>
                    <dt>{tr("Track_Id")}</dt>
                    <dd className="ds-podium-track">{s.trackId}</dd>
                    {s.visitType !== 'Guest' && (
                      <>
                        <dt>{tr("Full Name")}</dt>
                        <dd>{s.fullName ?? '-'}</dd>
                      </>
                    )}
                    <dt>{tr("Visit Type")}</dt>
                    <dd>{tr(s.visitType)}</dd>
                    <dt>{tr("Gender")}</dt>
                    <dd>{tr(s.gender)}</dd>
                    <dt>{tr("Time Taken")}</dt>
                    <dd className="ds-podium-time">{fmtStay(s.seconds)}</dd>
                  </dl>
                </div>
              ) : (
                <div className={`ds-podium-card ds-podium-card--${places[i]} ds-podium-card--empty`} key={`empty-${places[i]}`}>
                  <span className="ds-podium-rank">{places[i]}</span>
                  <p>—</p>
                </div>
              ),
            )}
          </div>
          {stays.length > 3 && (
            // 4th and 5th: one row each, no heading; scrolls sideways when it does not fit
            <div className="ds-stay-rows">
              <table>
                <tbody>
                  {stays.slice(3).map((s, i) => (
                    <tr key={s.trackId}>
                      <td className="ds-stay-rank">{i + 4}</td>
                      <td className="ds-stay-track">{s.trackId}</td>
                      <td>{s.visitType === 'Guest' ? '-' : s.fullName ?? '-'}</td>
                      <td>{tr(s.visitType)}</td>
                      <td>{tr(s.gender)}</td>
                      <td className="ds-stay-time">{fmtStay(s.seconds)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  )
}

// Top 5 Longest Stay for Track Region: like Top 5 Longest Stay, one stay in ONE track region each
function RegionLongestStay({
  branchName,
  stays,
  loading,
}: {
  branchName: string
  stays: RegionStay[] | null
  loading: boolean
}) {
  const podium = stays ? [stays[1], stays[0], stays[2]] : []
  const places = [2, 1, 3]
  return (
    <section className="ds-panel ds-stay">
      <h2>{tr("Top 5 Customer Longest Stay for Track Region in")} {branchName || '—'}</h2>
      <p className="ds-stay-note">
        {tr("Time in one track region (Purchasing / Counter): from the record there until the next record of the same track_id.")}
      </p>
      {loading && !stays ? (
        <p className="ds-empty">{tr("Loading…")}</p>
      ) : !stays || stays.length === 0 ? (
        <p className="ds-empty">{tr("No finished track region stays on this day yet.")}</p>
      ) : (
        <>
          <div className="ds-podium">
            {podium.map((s, i) =>
              s ? (
                <div className={`ds-podium-card ds-podium-card--${places[i]}`} key={s.trackId}>
                  <span className="ds-podium-rank">{places[i]}</span>
                  <dl>
                    <dt>{tr("Track_Id")}</dt>
                    <dd className="ds-podium-track">{s.trackId}</dd>
                    <dt>{tr("Visit Type")}</dt>
                    <dd>{tr(s.visitType)}</dd>
                    <dt>{tr("Track Region")}</dt>
                    <dd>{tr(s.region)}</dd>
                    <dt>{tr("Gender")}</dt>
                    <dd>{tr(s.gender)}</dd>
                    <dt>{tr("Time Taken")}</dt>
                    <dd className="ds-podium-time">{fmtStay(s.seconds)}</dd>
                  </dl>
                </div>
              ) : (
                <div className={`ds-podium-card ds-podium-card--${places[i]} ds-podium-card--empty`} key={`empty-${places[i]}`}>
                  <span className="ds-podium-rank">{places[i]}</span>
                  <p>—</p>
                </div>
              ),
            )}
          </div>
          {stays.length > 3 && (
            // 4th and 5th: rank, track_id, full name (members only), visit type, track region, gender, time taken
            <div className="ds-stay-rows">
              <table>
                <tbody>
                  {stays.slice(3).map((s, i) => (
                    <tr key={s.trackId}>
                      <td className="ds-stay-rank">{i + 4}</td>
                      <td className="ds-stay-track">{s.trackId}</td>
                      <td>{s.visitType === 'Member' ? s.memberName ?? '-' : '-'}</td>
                      <td>{tr(s.visitType)}</td>
                      <td>{tr(s.region)}</td>
                      <td>{tr(s.gender)}</td>
                      <td className="ds-stay-time">{fmtStay(s.seconds)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  )
}

// Number of transactions with status 'Dealed' (branch = branch of the matched event's camera's edge box)
function dealedCount(branch: string, range: Range) {
  let q = supabase
    .from(TABLES.transaction)
    .select('transaction_id, cctv_event!inner(camera!inner(edge_device!inner(branch_id)))', { count: 'exact', head: true })
    .eq('status', 'Dealed')
  if (branch) q = q.eq('cctv_event.camera.edge_device.branch_id', branch)
  if (range) q = q.gte('transaction_date', range[0]).lt('transaction_date', range[1])
  return q
}

// select ca.camera_name, cc.direction, cc.track_region, b.branch_name, cc.confidence, v.visit_type, v.est_gender, v.est_age, cc.event_time
// from cctv_event cc join camera ca on cc.camera_id = ca.camera_id join visit v on cc.visit_id = v.visit_id
// join branch b on v.branch_id = b.branch_id  (latest 50)
function latestEvents(branch: string, range: Range) {
  let q = supabase
    .from(TABLES.cctvEvent)
    .select(
      'cctv_event_id, direction, track_region, confidence, event_time, camera!inner(camera_name, edge_device!inner(branch_id)), visit!inner(visit_type, est_gender, est_age, branch(branch_name))',
    )
  if (branch) q = q.eq('camera.edge_device.branch_id', branch)
  if (range) q = q.gte('event_time', range[0]).lt('event_time', range[1])
  return q.order('event_time', { ascending: false }).limit(50)
}

// select ca.camera_name, b.branch_name, coalesce(m.member_no, s.staff_no), v.est_gender, v.est_age, re.match_score, re.result, re.event_time
// from recognition_event re join camera ca on re.camera_id = ca.camera_id
// left join body_template bt on re.body_template_id = bt.body_template_id
// left join member m on bt.member_id = m.member_id left join staff s on bt.staff_id = s.staff_id
// join visit v on re.visit_id = v.visit_id join branch b on v.branch_id = b.branch_id  (latest 50)
function latestRecognitions(branch: string, range: Range) {
  let q = supabase
    .from(TABLES.recognitionEvent)
    .select(
      'recognition_event_id, match_score, result, event_time, camera!inner(camera_name, edge_device!inner(branch_id)), visit!inner(est_gender, est_age, branch(branch_name)), ' + MATCH_SELECT_NO,
    )
  if (branch) q = q.eq('camera.edge_device.branch_id', branch)
  if (range) q = q.gte('event_time', range[0]).lt('event_time', range[1])
  return q.order('event_time', { ascending: false }).limit(50)
}

function Overview({ onMoreEvents }: { onMoreEvents: (tab: EventTab, day: string) => void }) {
  const [branches, setBranches] = useState<BranchOption[]>([])
  const [branch, setBranch] = useState('') // set to the first branch once the branches are loaded
  // One date (YYYY-MM-DD); starts on today
  const [day, setDay] = useState(todayKey)

  const [counts, setCounts] = useState<Counts>({
    passedCount: null,
    passedMale: null,
    passedFemale: null,
    passedUnknown: null,
    inCount: null,
    inMale: null,
    inFemale: null,
    inUnknown: null,
    dealed: null,
  })
  const [longest, setLongest] = useState<Stay[] | null>(null)
  const [regionLongest, setRegionLongest] = useState<RegionStay[] | null>(null)
  const [averageStay, setAverageStay] = useState<{ seconds: number | null; count: number } | null>(null)
  // Passed By / Walk-in per 30 minutes (line graph below the 3 cards)
  const [timeline, setTimeline] = useState<{ slots: TimelineSlot[]; error: string }>({ slots: [], error: '' })
  const [events, setEvents] = useState<LatestEvent[]>([])
  const [recognitions, setRecognitions] = useState<LatestRecognition[]>([])
  const [eventTab, setEventTab] = useState<EventTab>('cctv')
  const [loading, setLoading] = useState(true)
  const [filterError, setFilterError] = useState('')
  const [error, setError] = useState('')

  // Options for the branch filter (the date range accepts any dates)
  useEffect(() => {
    let cancelled = false
    Promise.resolve(
      supabase.from(TABLES.branch).select('branch_id, branch_name').order('branch_name', { ascending: true }),
    )
      .then((b) => {
        if (cancelled) return
        if (b.error) setFilterError(b.error.message)
        else {
          const list = (b.data ?? []) as BranchOption[]
          setBranches(list)
          if (list.length) setBranch((cur) => cur || list[0].branch_id)
          else setLoading(false)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setFilterError(err instanceof Error ? err.message : tr('Failed to load the filters'))
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Numbers + latest events, reloaded whenever a filter changes
  useEffect(() => {
    if (!branch) return // wait until a branch is selected
    let cancelled = false
    setLoading(true)
    setError('')
    const range = dayRange(day)

    Promise.all([
      loadPersonEvents(branch, range).then(
        (rows) => ({ people: countPeople(rows), slots: customerSlots(rows, day), error: null }),
        (err: unknown) => ({
          people: null,
          slots: [] as TimelineSlot[],
          error: { message: err instanceof Error ? err.message : String(err) },
        }),
      ),
      dealedCount(branch, range),
      latestEvents(branch, range),
      latestRecognitions(branch, range),
    ]).then(([peopleRes, dealRes, evRes, recRes]) => {
      if (cancelled) return
      const failed = [peopleRes, dealRes, evRes, recRes].find((r) => r.error)
      if (failed?.error) setError(failed.error.message)
      const p = peopleRes.people
      setCounts({
        passedCount: p ? p.passedBy.all : null,
        passedMale: p ? p.passedBy.male : null,
        passedFemale: p ? p.passedBy.female : null,
        passedUnknown: p ? p.passedBy.unknown : null,
        inCount: p ? p.in.all : null,
        inMale: p ? p.in.male : null,
        inFemale: p ? p.in.female : null,
        inUnknown: p ? p.in.unknown : null,
        dealed: dealRes.error ? null : dealRes.count,
      })
      setLongest(p ? p.longest : null)
      setRegionLongest(p ? p.regionLongest : null)
      setAverageStay(p ? { seconds: p.averageStay, count: p.stayCount } : null)
      setTimeline({ slots: peopleRes.slots, error: peopleRes.error?.message ?? '' })
      setEvents(evRes.error ? [] : ((evRes.data ?? []) as unknown as LatestEvent[]))
      setRecognitions(recRes.error ? [] : ((recRes.data ?? []) as unknown as LatestRecognition[]))
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [branch, day])

  const stats: {
    label: string
    value: number | null
    male?: number | null
    female?: number | null
    unknown?: number | null
    tone?: 'in' | 'passed'
  }[] = [
    {
      label: 'Passed By',
      value: counts.passedCount,
      male: counts.passedMale,
      female: counts.passedFemale,
      unknown: counts.passedUnknown,
      tone: 'passed',
    },
    {
      label: tr('Walk-in'),
      value: counts.inCount,
      male: counts.inMale,
      female: counts.inFemale,
      unknown: counts.inUnknown,
      tone: 'in',
    },
    { label: tr('Transactions Dealed'), value: counts.dealed },
  ]

  return (
    <>
      <h1>{tr("Dashboard")}</h1>
      <p className="ds-lead">{tr("Overview of your branches and cameras.")}</p>

      <div className="ds-filters">
        <select aria-label={tr("Filter by branch")} value={branch} onChange={(e) => setBranch(e.target.value)}>
          {branches.map((b) => (
            <option key={b.branch_id} value={b.branch_id}>
              {b.branch_name}
            </option>
          ))}
        </select>
        <div className="ds-datefilter">
          <label className="ds-datefilter-field">
            {tr("Date")}
            <input
              type="date"
              aria-label={tr("Date")}
              value={day}
              required
              onChange={(e) => setDay(e.target.value || todayKey())}
            />
          </label>
          <span className="ds-datefilter-label">{fmtDate(new Date(`${day}T00:00:00`))}</span>
          {day !== todayKey() && (
            <button type="button" className="ds-datefilter-clear" onClick={() => setDay(todayKey())}>
              {tr("Today")}
            </button>
          )}
        </div>
      </div>

      {filterError && <p className="ds-error">{tr("Some filters failed to load:")} {filterError}</p>}
      {error && <p className="ds-error">{tr("Some numbers failed to load:")} {error}</p>}

      <section className="ds-stats ds-stats--three">
        {stats.map((s) => (
          <div className={s.tone ? `ds-stat ds-stat--${s.tone}` : 'ds-stat'} key={s.label}>
            <div className="ds-stat-row">
              <small>{tr(s.label)}</small>
              <strong>{s.value ?? '—'}</strong>
            </div>
            {s.tone && (
              <>
                <div className="ds-stat-sub">
                  <span>{tr("Male:")}</span>
                  <span>{s.male ?? '—'}</span>
                </div>
                <div className="ds-stat-sub">
                  <span>{tr("Female:")}</span>
                  <span>{s.female ?? '—'}</span>
                </div>
                <div className="ds-stat-sub">
                  <span>{tr("Unknown:")}</span>
                  <span>{s.unknown ?? '—'}</span>
                </div>
              </>
            )}
          </div>
        ))}
      </section>

      {/* Below the 3 cards: under the row of 3 when the sidebar is expanded, under the full-width
          Transactions Dealed card when it is collapsed (the cards are then 2 + 1) */}
      <CustomersLineChart
        title={tr("Customers Counted by this camera on {0}", fmtDate(new Date(`${day}T00:00:00`)))}
        day={day}
        slots={timeline.slots}
        error={timeline.error}
      />

      <div className="ds-stay-pair">
        <LongestStay
          branchName={branches.find((b) => b.branch_id === branch)?.branch_name ?? ''}
          stays={longest}
          loading={loading}
        />
        <AverageStay
          branchName={branches.find((b) => b.branch_id === branch)?.branch_name ?? ''}
          seconds={averageStay?.seconds ?? null}
          count={averageStay?.count ?? null}
          loading={loading}
        />
      </div>

      {/* Below both panels above (side by side when the sidebar is expanded, one under the other when collapsed) */}
      <RegionLongestStay
        branchName={branches.find((b) => b.branch_id === branch)?.branch_name ?? ''}
        stays={regionLongest}
        loading={loading}
      />

      <section className="ds-panel">
        <h2>{tr("Latest events (top 50)")}</h2>
        <div className="ds-tabbar">
          <div className="tabs">
            <button className={eventTab === 'cctv' ? 'active' : ''} onClick={() => setEventTab('cctv')}>
              {tr("CCTV Event")}
            </button>
            <button className={eventTab === 'recognition' ? 'active' : ''} onClick={() => setEventTab('recognition')}>
              {tr("Recognition Event")}
            </button>
          </div>
          <button type="button" className="ds-more" onClick={() => onMoreEvents(eventTab, day)}>
            {eventTab === 'cctv' ? tr('Click for more CCTV events') : tr('Click for more recognition events')}
          </button>
        </div>

        <div className="event-log-scroll">
          {eventTab === 'cctv' ? (
            <DataTable
              rows={events}
              loading={loading}
              error=""
              emptyMessage={tr("No CCTV events found.")}
              align="center"
              rowKey={(r) => r.cctv_event_id}
              columns={[
                { header: 'Camera', render: (r) => r.camera?.camera_name ?? '—' },
                { header: 'Direction', render: (r) => <Badge text={r.direction} /> },
                { header: 'Track region', render: (r) => tr(r.track_region ?? '—') },
                { header: 'Branch', render: (r) => r.visit?.branch?.branch_name ?? '—' },
                { header: 'Confidence', render: (r) => `${Number(r.confidence).toFixed(2)}%` },
                { header: 'Visit type', render: (r) => (r.visit ? <Badge text={r.visit.visit_type} /> : '—') },
                { header: 'Gender (est.)', render: (r) => tr(r.visit?.est_gender ?? '—') },
                { header: 'Age (est.)', render: (r) => r.visit?.est_age ?? '—' },
                { header: 'Event time', render: (r) => fmtDateTime(r.event_time) },
              ]}
            />
          ) : (
            <DataTable
              rows={recognitions}
              loading={loading}
              error=""
              emptyMessage={tr("No recognition events found.")}
              align="center"
              rowKey={(r) => r.recognition_event_id}
              columns={[
                { header: 'Camera', render: (r) => r.camera?.camera_name ?? '—' },
                { header: 'Branch', render: (r) => r.visit?.branch?.branch_name ?? '—' },
                { header: 'Member / Staff no.', render: (r) => matchedNo(r) },
                { header: 'Gender (est.)', render: (r) => tr(r.visit?.est_gender ?? '—') },
                { header: 'Age (est.)', render: (r) => r.visit?.est_age ?? '—' },
                { header: 'Match score', render: (r) => `${Number(r.match_score).toFixed(2)}%` },
                { header: 'Result', render: (r) => <Badge text={r.result} /> },
                { header: 'Event time', render: (r) => fmtDateTime(r.event_time) },
              ]}
            />
          )}
        </div>
      </section>
    </>
  )
}

// /branch/:branchId/edit
function EditBranchRoute() {
  const { branchId } = useParams()
  const navigate = useNavigate()
  if (!branchId) return <Navigate to="/branch" replace />
  return <EditBranchPage branchId={branchId} onBack={() => navigate('/branch')} />
}

// /edge-device/:edgeDeviceId/edit
function EditEdgeDeviceRoute() {
  const { edgeDeviceId } = useParams()
  const navigate = useNavigate()
  if (!edgeDeviceId) return <Navigate to="/edge-device" replace />
  return <EditEdgeDevicePage edgeDeviceId={edgeDeviceId} onBack={() => navigate('/edge-device')} />
}

// /staff/:staffId
function StaffDetailsRoute() {
  const { staffId } = useParams()
  const navigate = useNavigate()
  if (!staffId) return <Navigate to="/staff" replace />
  return <StaffDetailsPage staffId={staffId} onBack={() => navigate('/staff')} />
}

// /members/:memberId
function MemberDetailsRoute() {
  const { memberId } = useParams()
  const navigate = useNavigate()
  if (!memberId) return <Navigate to="/members" replace />
  return <MemberDetailsPage memberId={memberId} onBack={() => navigate('/members')} />
}

// /eventhistory, /eventhistory?tab=recognition, /eventhistory?date=2026-10-18
function EventsRoute() {
  const [params] = useSearchParams()
  const tab: EventTab = params.get('tab') === 'recognition' ? 'recognition' : 'cctv'
  const date = params.get('date') ?? ''
  const initialDay = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined
  return <EventsPage key={`${tab}|${initialDay ?? ''}`} initialTab={tab} initialDay={initialDay} />
}

// Current time in the sidebar, ticking every second: DD Month YYYY HH:MM.SS (24 hours)
function LiveClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])
  const pad = (n: number) => String(n).padStart(2, '0')
  const month = now.toLocaleString(dateLocale(), { month: 'long' })
  const clock = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
  const text =
    getLang() === 'zh'
      ? `${now.getFullYear()}年${now.getMonth() + 1}月${pad(now.getDate())}日 ${clock}`
      : `${pad(now.getDate())} ${month} ${now.getFullYear()} ${clock}`
  return <time className="ds-clock" dateTime={now.toISOString()}>{text}</time>
}

type DashboardProps = { adminName: string; onSignOut: () => void }

export default function Dashboard({ adminName, onSignOut }: DashboardProps) {
  const lang = useLang() // English / 中文 / Melayu: the whole page redraws when it changes
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const section = pathname.split('/')[1] || 'dashboard'
  const activeNav = (NAV.some((n) => n.key === section) ? section : 'dashboard') as PageKey

  const mainRef = useRef<HTMLElement>(null)
  const [sideOpen, setSideOpen] = useState(true) // sidebar starts shown
  const sideRef = useRef<HTMLElement>(null)
  const lastScrollRef = useRef(0)
  const sideAnimRef = useRef<Animation | null>(null) // sidebar collapse / expand in progress
  const pendingExpandRef = useRef<number | null>(null) // sidebar height when the expand started

  // Sidebar collapse / expand always takes 0.5 s (no animation if the phone asks for reduced motion)
  function sideDuration() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500
  }

  // Phone layout (same width as the @media rule in dashboard.css):
  // scrolling down the content -> collapse the top sidebar to give the content more room,
  // scrolling back up to the very top of the content -> expand it again
  function onMainScroll(e: UIEvent<HTMLElement>) {
    const top = e.currentTarget.scrollTop
    const delta = top - lastScrollRef.current
    lastScrollRef.current = top

    const side = sideRef.current
    if (!side || sideAnimRef.current || !window.matchMedia('(max-width: 760px)').matches) return

    if (sideOpen && delta > 0 && top > 10) {
      // Shrink to the collapsed height first, then switch to the collapsed layout
      const root = side.parentElement as HTMLElement
      const from = side.offsetHeight
      root.classList.add('ds--collapsed')
      const to = side.offsetHeight
      root.classList.remove('ds--collapsed')
      const duration = sideDuration()
      if (!duration) {
        setSideOpen(false)
        return
      }
      const anim = side.animate(
        [
          { height: `${from}px`, overflow: 'hidden' },
          { height: `${to}px`, overflow: 'hidden' },
        ],
        { duration, easing: 'ease-out', fill: 'forwards' },
      )
      sideAnimRef.current = anim
      anim.onfinish = () => setSideOpen(false)
    } else if (!sideOpen && delta < 0 && top <= 0) {
      // Back at the top: render the open layout, then grow it from the current height
      pendingExpandRef.current = side.offsetHeight
      setSideOpen(true)
    }
  }

  // After the sidebar opens or closes: finish the collapse / start the expand animation
  useLayoutEffect(() => {
    sideAnimRef.current?.cancel()
    sideAnimRef.current = null
    const main = mainRef.current
    // the content height just changed, so measure scrolling from here
    if (main) lastScrollRef.current = main.scrollTop

    const from = pendingExpandRef.current
    pendingExpandRef.current = null
    const side = sideRef.current
    if (from === null || !side || !sideOpen) return
    const to = side.offsetHeight
    const duration = sideDuration()
    if (!duration) return
    const anim = side.animate(
      [
        { height: `${from}px`, overflow: 'hidden' },
        { height: `${to}px`, overflow: 'hidden' },
      ],
      { duration, easing: 'ease-out' },
    )
    sideAnimRef.current = anim
    anim.onfinish = () => {
      if (sideAnimRef.current === anim) sideAnimRef.current = null
      if (main) lastScrollRef.current = main.scrollTop
    }
  }, [sideOpen])

  useEffect(() => {
    const label = SUB_TITLES.find((t) => t.match.test(pathname))?.title ?? NAV.find((n) => n.key === activeNav)?.label
    document.title = label ? tr("{0} | Physical Retail Tracking System", tr(label)) : tr('Physical Retail Tracking System')
  }, [pathname, activeNav, lang])

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 })
  }, [pathname, activeNav])

  return (
    <div className={sideOpen ? 'ds' : 'ds ds--collapsed'}>
      <aside className="ds-side" ref={sideRef}>
        <div className="ds-side-head">
          <Link className="ds-brand" to="/dashboard" aria-label={tr("Go to dashboard")}>
            <Logo />
            <div className="ds-brand-text">
              <div className="ds-brand-name">{tr("Physical Retail")}</div>
              <div className="ds-brand-sub">{tr("Tracking System")}</div>
            </div>
          </Link>
          <button
            type="button"
            className="ds-toggle"
            aria-label={sideOpen ? tr('Hide sidebar') : tr('Show sidebar')}
            title={sideOpen ? tr('Hide sidebar') : tr('Show sidebar')}
            aria-expanded={sideOpen}
            aria-controls="ds-nav"
            onClick={() => setSideOpen((v) => !v)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M9 4v16" />
              <path d={sideOpen ? 'M15.5 10 13.5 12l2 2' : 'M13.5 10l2 2-2 2'} />
            </svg>
          </button>
        </div>

        <nav className="ds-nav" id="ds-nav" aria-label={tr("Main")}>
          {NAV.map((n) => (
            <NavLink
              key={n.key}
              to={`/${n.key}`}
              className={activeNav === n.key ? 'active' : ''}
              aria-current={activeNav === n.key ? 'page' : undefined}
              aria-label={tr(n.label)}
              title={sideOpen ? undefined : tr(n.label)} // name on hover when only the icon shows
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">{n.icon}</svg>
              <span className="ds-nav-label">{tr(n.label)}</span>
            </NavLink>
          ))}
        </nav>

        <div className="ds-lang" role="group" aria-label={tr('Language')}>
          <span className="ds-lang-title">{tr('Language')}</span>
          <div className="ds-lang-buttons">
            {LANGS.map((l) => (
              <button
                key={l.code}
                type="button"
                className={lang === l.code ? 'active' : ''}
                aria-pressed={lang === l.code}
                title={l.label}
                onClick={() => setLang(l.code)}
              >
                <span className="ds-lang-full">{l.label}</span>
                <span className="ds-lang-short" aria-hidden="true">{l.short}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="ds-live"><i /> {tr("System online")}</div>
        <LiveClock />

        <div className="ds-account">
          <span className="ds-account-name" title={adminName}>{adminName}</span>
          <button type="button" className="ds-signout" onClick={onSignOut}>
            {tr("Sign out")}
          </button>
        </div>
      </aside>

      <main className="ds-main" ref={mainRef} onScroll={onMainScroll}>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route
            path="/dashboard"
            element={
              <Overview
                onMoreEvents={(tab, day) =>
                  navigate(`/eventhistory?${tab === 'recognition' ? 'tab=recognition&' : ''}date=${day}`)
                }
              />
            }
          />
          <Route
            path="/branch"
            element={
              <BranchesPage
                onAdd={() => navigate('/branch/new')}
                onManage={(id) => navigate(`/branch/${id}/edit`)}
              />
            }
          />
          <Route path="/branch/new" element={<NewBranchPage onBack={() => navigate('/branch')} />} />
          <Route path="/branch/:branchId/edit" element={<EditBranchRoute />} />
          <Route path="/camera/*" element={<CameraPage />} />
          <Route
            path="/edge-device"
            element={
              <EdgeDevicePage
                onAdd={() => navigate('/edge-device/new')}
                onManage={(id) => navigate(`/edge-device/${id}/edit`)}
              />
            }
          />
          <Route path="/edge-device/new" element={<NewEdgeDevicePage onBack={() => navigate('/edge-device')} />} />
          <Route path="/edge-device/:edgeDeviceId/edit" element={<EditEdgeDeviceRoute />} />
          <Route path="/eventhistory" element={<EventsRoute />} />
          <Route
            path="/staff"
            element={<StaffPage onView={(id) => navigate(`/staff/${id}`)} onAdd={() => navigate('/staff/new')} />}
          />
          <Route
            path="/staff/new"
            element={
              <StaffDetailsPage
                onBack={() => navigate('/staff')}
                onCreated={(id) => navigate(`/staff/${id}`, { replace: true })}
              />
            }
          />
          <Route path="/staff/:staffId" element={<StaffDetailsRoute />} />
          <Route path="/members" element={<MemberPage onView={(id) => navigate(`/members/${id}`)} />} />
          <Route path="/members/:memberId" element={<MemberDetailsRoute />} />
          <Route path="/transactions" element={<TransactionsPage />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </main>
    </div>
  )
}