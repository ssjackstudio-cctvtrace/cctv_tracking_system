// Types that match the Supabase tables (public schema).
// uuid, timestamptz and inet columns come back from Supabase as strings.
import type { FloorAreas, TrackRegion } from './space3d'

// ---------- COMPANY ----------
// The registered company (SSM). A place may belong to one company (place.company_id).
export type Company = {
  company_id: string // uuid
  company_reg_no: string // unique
  company_name: string
  created_at: string
}
export type CompanyEditable = Pick<Company, 'company_reg_no' | 'company_name'>

// ---------- PLACE ----------
// Every place of the business: shops (Outlet, Kiosk) and non-selling places (HQ Office, Warehouse)
export const PLACE_TYPES = ['Outlet', 'Kiosk', 'HQ Office', 'Warehouse'] as const
export type PlaceType = (typeof PLACE_TYPES)[number]

export type Place = {
  place_id: string // uuid
  place_name: string
  place_type: PlaceType
  company_id: string | null // optional
  house_unit: string | null
  street: string | null
  township: string | null
  formatted_address: string
  postal_code: string // 5 digits
  city: string
  state: string
  country: string // default 'Malaysia'
  google_place_id: string
  latitude: number
  longitude: number
  created_at: string
}

// The fields the admin can edit
export type PlaceEditable = Pick<
  Place,
  | 'place_name'
  | 'house_unit'
  | 'street'
  | 'township'
  | 'formatted_address'
  | 'postal_code'
  | 'city'
  | 'state'
  | 'country'
>

// ---------- EDGE_DEVICE ----------
export type EdgeDevice = {
  edge_device_id: string
  place_id: string
  device_name: string
  status: 'Online' | 'Offline'
  last_heartbeat: string | null
  live_url?: string | null // live video address (supabase/live_video.sql), set by the edge box
  // people the 4 cameras see inside right now, each person once (supabase/people_inside.sql), set by the edge box
  people_inside?: { all: number; male: number; female: number; unknown: number; at: string } | null
  created_at: string
}

export type EdgeDeviceEditable = Pick<EdgeDevice, 'place_id' | 'device_name'>

// ---------- CAMERA ----------
// Points use 0–1 coordinates (fraction of the image width/height), so they
// still fit if the stream resolution changes. Keep this shape the same as
// what the edge box reads.
export type Point = { x: number; y: number }
// camera.floor_areas: the camera's 3D floor calibration + shop areas
// (Purchasing / Counter inside the shop, Traffic walkway outside) and
// inside_only (whole picture inside the shop). See space3d.ts.
export type CameraFloorAreas = FloorAreas

export type Camera = {
  camera_id: string
  camera_name: string
  active_status: 'Active' | 'Inactive'
  edge_device_id: string | null // the camera's place comes from its edge box (edge_device.place_id)
  tapo_model: string | null
  mac_address: string | null
  ip_address: string | null // inet
  stream_path: 'stream1' | 'stream2' | null
  floor_areas: CameraFloorAreas | null // jsonb
  last_snapshot_url: string | null
  last_seen_at: string | null
  created_at: string
}

// The fields the admin enters from the Tapo app (Device Settings → Device Info)
export type CameraEditable = Pick<
  Camera,
  | 'camera_name'
  | 'active_status'
  | 'edge_device_id'
  | 'tapo_model'
  | 'mac_address'
  | 'ip_address'
  | 'stream_path'
  | 'floor_areas'
>

// ---------- VISIT ----------
// No time column: a visit's time comes from event_time of its
// CCTV_EVENT / RECOGNITION_EVENT rows.
export type Visit = {
  visit_id: string
  place_id: string
  member_id: string | null
  staff_id: string | null // set for a Staff visit (never together with member_id)
  track_id: string
  visit_type: 'Member' | 'Staff' | 'Guest' // Guest = default (not recognised as a member or staff)
  est_gender: 'Male' | 'Female' | 'Unknown'
  est_age: number | null
  demographic_score: number | null // 0–100
}

// ---------- CCTV_EVENT ----------
export type CctvEvent = {
  cctv_event_id: string
  camera_id: string
  visit_id: string
  // In = came into the shop, or moved to the other kind of area (Purchasing / Counter);
  // Passed By = walked from inside onto the Traffic walkway (the stay ends);
  // Out = walked from inside out of every area, or not seen any more; Not Detected = column default
  direction: 'In' | 'Out' | 'Passed By' | 'Not Detected'
  track_region: TrackRegion // where the person was: 'Purchasing' | 'Counter' | 'Traffic' | 'Out of Range'
  confidence: number // 0–100
  event_time: string
}

// ---------- RECOGNITION_EVENT ----------
export type RecognitionEvent = {
  recognition_event_id: string
  camera_id: string
  visit_id: string
  body_template_id: string | null // body part template that matched best (360°)
  body_view_angle: number | null // direction the person faced the camera, degrees 0-360 (0 Front, 90 Left side, 180 Back, 270 Right side)
  matched_parts: BodyPart[] | null
  match_score: number // 0–100
  result: 'Matched' | 'Not Matched'
  event_time: string
}

// ---------- TRANSACTION ----------
export type Transaction = {
  transaction_id: string
  place_id: string
  matched_event_id: string
  amount: number
  status: 'Dealed' | 'Not Detected'
  transaction_date: string
  created_at: string
}

// ---------- MEMBER ----------
export type Member = {
  member_id: string
  member_no: string
  full_name: string
  phone_number: string | null
  email: string | null
  consent_pdpa: boolean
  status: 'Active' | 'Inactive' | 'Terminated'
  joined_at: string
  gender: 'Male' | 'Female' | null
  dob: string | null // date of birth, YYYY-MM-DD
}

export type MemberEditable = Pick<
  Member,
  'member_no' | 'full_name' | 'phone_number' | 'email' | 'consent_pdpa' | 'status'
>

// ---------- STAFF ----------
export type Staff = {
  staff_id: string
  staff_no: string
  full_name: string
  phone_number: string | null
  email: string | null
  consent_pdpa: boolean
  status: 'Active' | 'Inactive' | 'Resigned'
  designed_at: string // date the person became staff
  resigned_at: string | null // null while still working; required when status is Resigned
  gender: 'Male' | 'Female' | null
  dob: string | null // date of birth, YYYY-MM-DD
  role: string | null // job role, e.g. Sales, Admin (only 'Admin' opens the Admin Panel)
  place_id: string
}

export type StaffEditable = Pick<
  Staff,
  | 'staff_no'
  | 'full_name'
  | 'phone_number'
  | 'email'
  | 'consent_pdpa'
  | 'status'
  | 'designed_at'
  | 'resigned_at'
  | 'place_id'
  | 'gender'
  | 'dob'
  | 'role'
>

// ---------- BIOMETRIC_PHOTO ----------
// Photo of a staff OR a member for 360° body recognition (PDPA consent), max 15 per person.
// File: bucket biometric-photos/<storage_path>. The edge box makes body_template rows from it.
export type BodyPart = 'Head' | 'Upper body' | 'Lower body' | 'Feet'
export type BiometricPhoto = {
  biometric_photo_id: string
  staff_id: string | null
  member_id: string | null
  storage_path: string
  body_view_angle: number // direction the person faces, degrees 0-360 (0 Front, 90 Left side, 180 Back, 270 Right side)
  whole_body: boolean
  body_parts: BodyPart[]
  part_boxes: Partial<Record<BodyPart, [number, number, number, number]>> | null // 0-1
  enrol_status: 'Pending' | 'Enrolled' | 'Failed'
  enrol_note: string | null
  enrolled_at: string | null
  created_at: string
}

// ---------- BODY_TEMPLATE ----------
// Numbers of ONE body part of ONE photo. The person: biometric_photo_id → biometric_photo.staff_id / member_id.
export type BodyTemplate = {
  body_template_id: string
  biometric_photo_id: string
  body_view_angle: number // from biometric_photo, degrees 0-360
  body_part: BodyPart
  embedding: string | number[] // pgvector (914), returned as text "[0.1,...]"
  model_name: string
  created_at: string
}
// ---------- STAFF ROLES ----------
// staff.role. 'Admin' = full access + Admin Panel; every other role signs in to the dashboard only.
export const STAFF_ROLES = ['Sales', 'Admin', 'Marketing', 'IT', 'Financial', 'E-Commerce', 'Content', 'Warehouse', 'Management'] as const
