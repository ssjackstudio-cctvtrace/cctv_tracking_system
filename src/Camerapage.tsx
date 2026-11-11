import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from './lib/supabase'
import { TABLES, isOnline, useTable } from './Usetable'
import type { Branch, Camera, EdgeDevice } from './types'
import CameraDetails, { CameraScreen, canCapture, formatLongDate } from './Cameradetails'
import NewCameraPage from './Newcamerapage'
import EditCameraPage from './Editcamerapage'
import SuspectPanel from './Suspects'
import './Camera.css'
import { tr } from './i18n'

// Branch selected when the page opens
const DEFAULT_BRANCH = 'aeon bukit tinggi'

// How often the camera list (last_seen_at, snapshot URL) is refreshed
const LIST_REFRESH_MS = 15_000

// The edge box sets active_status itself. If the box has not reported a
// camera for this long (box off or offline), the website sets it Inactive.
const STALE_MINUTES = 3

// Live video in the grid: smaller and fewer pictures per second than the
// details page, to save the shop's mobile data with 4 cameras at once
const GRID_VIDEO_WIDTH = 480
const GRID_VIDEO_FPS = 8

// Why a screen shows (or does not show) a picture, under each camera
function screenStatus(cam: Camera, liveUrl?: string | null): { text: string; tone: 'ok' | 'wait' | 'off' } {
  if (cam.active_status !== 'Active') return { text: tr('Inactive: camera closed or not connected'), tone: 'off' }
  if (!cam.edge_device_id) return { text: tr('No edge box linked to this camera'), tone: 'off' }
  if (liveUrl) return { text: tr('Live video'), tone: 'ok' }
  if (canCapture(cam)) return { text: tr('Live: picture updates every few seconds'), tone: 'ok' }
  if (!cam.last_snapshot_url) return { text: tr('Waiting for the edge box to send the first picture'), tone: 'wait' }
  return { text: tr("Edge box offline (last seen {0})", formatLongDate(cam.last_seen_at)), tone: 'off' }
}

export default function CameraPage() {
  const cams = useTable<Camera>(TABLES.camera, 'camera_name', true, 500)
  const branches = useTable<Branch>(TABLES.branch, 'branch_name', true, 500)
  // A camera's branch is its edge box's branch (camera.edge_device_id → edge_device.branch_id)
  const edges = useTable<EdgeDevice>(TABLES.edgeDevice, 'device_name', true, 500)
  const [branchId, setBranchId] = useState('')
  const [expanded, setExpanded] = useState(false)
  // Sub-pages have their own address: /camera/new, /camera/<camera id> and /camera/<camera id>/edit
  const navigate = useNavigate()
  const sub = useParams()['*'] ?? ''
  const adding = sub === 'new'
  const [subId, subAction] = sub.split('/')
  const editing = subAction === 'edit'
  const selectedId = sub && !adding ? subId : null

  // Pick AEON Bukit Tinggi by default, or the first branch if it does not exist
  useEffect(() => {
    if (branchId || branches.rows.length === 0) return
    const aeon = branches.rows.find((b) => b.branch_name.toLowerCase().includes(DEFAULT_BRANCH))
    setBranchId((aeon ?? branches.rows[0]).branch_id)
  }, [branches.rows, branchId])

  // Keep last_seen_at and snapshot URLs up to date
  const { reload } = cams
  useEffect(() => {
    const timer = setInterval(reload, LIST_REFRESH_MS)
    return () => clearInterval(timer)
  }, [reload])

  // Camera still "Active" but its edge box stopped reporting: set it Inactive
  // (runs on this list and on a camera's details page)
  const staleTriedRef = useRef(new Set<string>()) // try each camera once per last_seen_at
  useEffect(() => {
    const stale = cams.rows.filter(
      (c) =>
        c.active_status === 'Active' &&
        !isOnline(c.last_seen_at, STALE_MINUTES) &&
        !staleTriedRef.current.has(`${c.camera_id}|${c.last_seen_at}`),
    )
    if (stale.length === 0) return
    stale.forEach((c) => staleTriedRef.current.add(`${c.camera_id}|${c.last_seen_at}`))
    const cutoff = new Date(Date.now() - STALE_MINUTES * 60_000).toISOString()
    supabase
      .from(TABLES.camera)
      .update({ active_status: 'Inactive' })
      .in('camera_id', stale.map((c) => c.camera_id))
      .eq('active_status', 'Active')
      .or(`last_seen_at.is.null,last_seen_at.lt.${cutoff}`) // not if the box reported in the meantime
      .then(({ error }) => {
        if (!error) reload()
      })
  }, [cams.rows, reload])

  if (adding) {
    return (
      <NewCameraPage
        branches={branches.rows}
        defaultBranchId={branchId}
        onBack={() => navigate('/camera')}
        onSaved={(savedBranchId) => {
          setBranchId(savedBranchId) // show the new camera's branch when going back
          edges.reload() // a new edge box may have been created with the camera
          reload()
        }}
      />
    )
  }

  // Live video address of each camera's edge box (edge_device.live_url)
  const liveUrlOf = (cam: Camera) => edges.rows.find((d) => d.edge_device_id === cam.edge_device_id)?.live_url ?? null

  const selected = cams.rows.find((c) => c.camera_id === selectedId)
  if (selected && editing) {
    return (
      <EditCameraPage
        camera={selected}
        onBack={() => navigate(`/camera/${selected.camera_id}`)}
        onSaved={() => {
          edges.reload() // the camera may now be in another branch
          reload()
        }}
      />
    )
  }
  if (selected) {
    return (
      <CameraDetails
        camera={selected}
        liveUrl={liveUrlOf(selected)}
        onBack={() => navigate('/camera')}
        onEdit={() => navigate(`/camera/${selected.camera_id}/edit`)}
      />
    )
  }
  if (selectedId && cams.loading && cams.rows.length === 0) return <p className="ds-lead">{tr("Loading camera…")}</p>

  // select ca.* from camera ca join edge_device ed on ca.edge_device_id = ed.edge_device_id
  // where ed.branch_id = <selected branch>
  const branchEdgeIds = new Set(edges.rows.filter((d) => d.branch_id === branchId).map((d) => d.edge_device_id))
  const branchCams = cams.rows.filter((c) => !!c.edge_device_id && branchEdgeIds.has(c.edge_device_id))

  return (
    <>
      <h1>{tr("Camera")}</h1>

      <div className="cam-toolbar">
        <label className="cam-filter">
          {tr("Branch")}
          <select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
            {branches.rows.map((b) => (
              <option key={b.branch_id} value={b.branch_id}>
                {b.branch_name}
              </option>
            ))}
          </select>
        </label>
        <div className="cam-toolbar-actions">
          <button type="button" className="cam-toggle" onClick={() => setExpanded((v) => !v)}>
            {expanded ? tr('Collapse view') : tr('Expand view')}
          </button>
          <button type="button" className="cam-add" onClick={() => navigate('/camera/new')}>
            {tr("+ Add camera")}
          </button>
        </div>
      </div>

      <div className="cam-live">
        <span className="cam-live-dot" aria-hidden="true" />
        {tr("LIVE")}
      </div>

      {cams.error && <p className="cam-error">{cams.error}</p>}
      {edges.error && <p className="cam-error">{edges.error}</p>}
      {(cams.loading && cams.rows.length === 0) || (edges.loading && edges.rows.length === 0) ? (
        <p className="ds-lead">{tr("Loading cameras…")}</p>
      ) : branchCams.length === 0 ? (
        <p className="ds-lead">{tr("No cameras found for this branch. Click \"+ Add camera\" to add one.")}</p>
      ) : (
        <div className={`cam-grid ${expanded ? 'cam-grid--2' : 'cam-grid--4'}`}>
          {branchCams.map((cam) => (
            <div className="cam-card" key={cam.camera_id}>
              <div className="cam-card-title">{cam.camera_name}</div>
              <CameraScreen camera={cam} liveUrl={liveUrlOf(cam)} width={GRID_VIDEO_WIDTH} fps={GRID_VIDEO_FPS} />
              <span className={`cam-status cam-status--${screenStatus(cam, liveUrlOf(cam)).tone}`}>
                {screenStatus(cam, liveUrlOf(cam)).text}
              </span>
              {/* Shown for every camera, even before the edge box sends a picture */}
              <button
                type="button"
                className="cam-expand"
                onClick={() => navigate(`/camera/${cam.camera_id}`)}
              >
                {/* expand (arrows to the corners) icon */}
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                </svg>
                {tr("Expand camera")}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Track_ids that look like the same person (edge box), to merge into the first one */}
      {branchId && branchCams.length > 0 && <SuspectPanel branchId={branchId} />}
    </>
  )
}