import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react'
import { Link } from 'react-router-dom'
import { LANGS, setLang, tr, useLang } from './i18n'
import './Phonelayout.css'

// Phone layout, used instead of the sidebar on a narrow screen:
//   top bar    logo | (ADMIN PANEL) | profile icon, username, role → profile menu
//   bottom bar the menu of the page as tabs; the middle one is a round button
//              (Main: Camera, Admin Panel: Overview)
// Same width as the @media (max-width: 760px) rules in the .css files.
const PHONE = window.matchMedia('(max-width: 760px)')
function subscribe(onChange: () => void) {
  PHONE.addEventListener('change', onChange)
  return () => PHONE.removeEventListener('change', onChange)
}
export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribe, () => PHONE.matches)
}

export type PhoneTab = { key: string; to: string; label: string; icon: ReactNode; active: boolean }

// Close an open menu with a tap outside it or the Esc key
function useCloseOutside(open: boolean, box: RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => !box.current?.contains(e.target as Node) && close()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
}

function TabIcon({ children }: { children: ReactNode }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true">{children}</svg>
}

type PhoneHeaderProps = {
  logo: ReactNode
  heading?: string // "Admin Panel" on the Admin Panel pages
  roleIcon: ReactNode
  userName: string
  fullName: string
  role: string | null
  onProfile: () => void
  onSignOut: () => void
}

export function PhoneHeader({ logo, heading, roleIcon, userName, fullName, role, onProfile, onSignOut }: PhoneHeaderProps) {
  const lang = useLang()
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  useCloseOutside(open, boxRef, () => setOpen(false))

  return (
    <header className="ph-top">
      <Link className="ph-logo" to="/dashboard" aria-label={tr('Go to dashboard')}>{logo}</Link>
      {heading && <span className="ph-heading">{heading}</span>}

      <div className="ph-account" ref={boxRef}>
        <button
          type="button"
          className="ph-account-btn"
          aria-expanded={open}
          aria-controls="ph-account-menu"
          onClick={() => setOpen((v) => !v)}
        >
          {roleIcon}
          <span className="ph-account-text">
            <span className="ph-user">{userName}</span>
            {role && <span className="ph-role">{tr(role)}</span>}
          </span>
        </button>

        {open && (
          <div className="ph-account-menu" id="ph-account-menu">
            <div className="ph-who">
              {roleIcon}
              <div className="ph-who-text">
                <span className="ph-name">{fullName || userName}</span>
                <span className="ph-user">{userName}</span>
                {role && <span className="ph-role">{tr(role)}</span>}
              </div>
            </div>
            <div className="ph-account-actions">
              <button
                type="button"
                className="ds-signout"
                onClick={() => {
                  setOpen(false)
                  onProfile()
                }}
              >
                <TabIcon>
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21a8 8 0 0 1 16 0" />
                </TabIcon>
                {tr('Profile Details')}
              </button>
              <button
                type="button"
                className="ds-signout"
                onClick={() => {
                  setOpen(false)
                  onSignOut()
                }}
              >
                <TabIcon>
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
                </TabIcon>
                {tr('Sign Out')}
              </button>
            </div>
            <div role="group" aria-label={tr('Language')}>
              <span className="ds-lang-title">{tr('Language')}</span>
              <div className="ds-lang-buttons">
                {LANGS.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    className={lang === l.code ? 'active' : ''}
                    aria-pressed={lang === l.code}
                    onClick={() => setLang(l.code)}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
  )
}

type PhoneTabsProps = {
  label: string // name of the menu, for screen readers
  tabs: PhoneTab[]
  centerKey?: string // this tab is the round button
  centerLabel?: boolean // show the name under the round button (otherwise icon only)
  more?: PhoneTab[] // pages listed under a "More" tab at the end
  adminLink?: { to: string; label: string; icon: ReactNode } // last row of "More"
  backLink?: { to: string; label: string; icon: ReactNode } // gold tab at the end
}

export function PhoneTabs({ label, tabs, centerKey, centerLabel, more, adminLink, backLink }: PhoneTabsProps) {
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  useCloseOutside(open, boxRef, () => setOpen(false))
  const moreActive = !!more?.some((t) => t.active)

  return (
    <nav className="ph-tabs" aria-label={label}>
      {tabs.map((t) => {
        const center = t.key === centerKey
        if (center && centerLabel) {
          return (
            <Link
              key={t.key}
              to={t.to}
              className="ph-tab ph-tab--center"
              aria-current={t.active ? 'page' : undefined}
            >
              <span className={`ph-camera${t.active ? ' active' : ''}`}><TabIcon>{t.icon}</TabIcon></span>
              <span>{t.label}</span>
            </Link>
          )
        }
        return (
          <Link
            key={t.key}
            to={t.to}
            className={`${center ? 'ph-camera' : 'ph-tab'}${t.active ? ' active' : ''}`}
            aria-current={t.active ? 'page' : undefined}
            aria-label={center ? t.label : undefined}
          >
            <TabIcon>{t.icon}</TabIcon>
            {!center && <span>{t.label}</span>}
          </Link>
        )
      })}

      {more && (
        <div className="ph-more" ref={boxRef}>
          <button
            type="button"
            className={`ph-tab${moreActive ? ' active' : ''}`}
            aria-expanded={open}
            aria-controls="ph-more-menu"
            onClick={() => setOpen((v) => !v)}
          >
            <TabIcon><path d="M3 5h18M3 12h18M3 19h18" /></TabIcon>
            <span>{tr('More')}</span>
          </button>
          {open && (
            <div className="ph-more-menu" id="ph-more-menu">
              {more.map((t) => (
                <Link
                  key={t.key}
                  to={t.to}
                  className={t.active ? 'active' : ''}
                  aria-current={t.active ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                >
                  <TabIcon>{t.icon}</TabIcon>
                  {t.label}
                </Link>
              ))}
              {adminLink && (
                <Link className="ph-more-admin" to={adminLink.to} onClick={() => setOpen(false)}>
                  {adminLink.icon}
                  {adminLink.label}
                </Link>
              )}
            </div>
          )}
        </div>
      )}

      {backLink && (
        <Link className="ph-tab ph-tab--back" to={backLink.to}>
          {backLink.icon}
          <span>{backLink.label}</span>
        </Link>
      )}
    </nav>
  )
}
