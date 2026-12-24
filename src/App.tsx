import { useEffect, useRef, useState } from 'react'
import { setAdminToken, supabase } from './lib/supabase'
import Dashboard from './dashboard'
import LoginPage from './Loginpage'
import StartPage from './Startpage'
import RegisterPage from './Registerpage'
import RecoveryPage from './Recoverypage'
import './Login.css'
import { LANGS, setLang, tr, useLang } from './i18n'

// The sign-in is kept PER BROWSER TAB (sessionStorage, not localStorage): several people can
// be signed in to the same site in different tabs / windows, and signing in in one tab
// never replaces the account of another tab. A refresh keeps the tab signed in.
const TOKEN_KEY = 'cctv_user_token'
const EXPIRES_AT_KEY = 'cctv_user_expires_at' // when the session ends (ms): last activity + 10 min
const IDLE_LIMIT_MS = 10 * 60 * 1000 // signed out after 10 minutes with no activity
const IDLE_WARNING_MS = 8 * 60 * 1000 // "Stay signed in?" shown after 8 minutes
const TOUCH_EVERY_MS = 60 * 1000 // tell the server "still active" at most once a minute
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll', 'touchstart'] as const
const SESSION_ENDED_MESSAGE = 'You were signed out after 10 minutes of inactivity. Please sign in again.'

// 95 seconds → "1:35"
function formatCountdown(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

// The signed-in user of this tab (from user_login / user_check)
type User = { username: string; fullName: string; role: string | null }
const isAdminRole = (role: string | null) => role === 'Admin'

function readToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}
function saveToken(token: string | null) {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token)
    else sessionStorage.removeItem(TOKEN_KEY)
  } catch {
    // storage blocked: the admin just signs in again after a refresh
  }
}
function readExpiresAt(): number | null {
  try {
    const v = Number(sessionStorage.getItem(EXPIRES_AT_KEY))
    return v > 0 ? v : null
  } catch {
    return null
  }
}
function saveExpiresAt(time: number | null) {
  try {
    if (time) sessionStorage.setItem(EXPIRES_AT_KEY, String(time))
    else sessionStorage.removeItem(EXPIRES_AT_KEY)
  } catch {
    // storage blocked: the in-memory end time is still used
  }
}

// English / 中文 / Melayu: always at the bottom right of the start, sign-in, register and
// password recovery pages (signed in, the choice is in the sidebar / profile menu)
function LanguagePicker() {
  const lang = useLang()
  return (
    <div className="lg-lang" role="group" aria-label={tr('Language')}>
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
  )
}

// Start on the intro page, then the admin sign-in page; show the dashboard only to signed-in admins
export default function App() {
  useLang() // redraw everything (sign-in page included) when the language changes
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(false) // saved session checked
  const [sessionNotice, setSessionNotice] = useState('') // shown on the sign-in page
  const [screen, setScreen] = useState<'start' | 'login' | 'register' | 'recovery'>('start') // page shown when signed out
  const [warningLeft, setWarningLeft] = useState<number | null>(null) // seconds left while the warning shows
  const warningRef = useRef(false)
  const lastActivityRef = useRef(0) // last mouse / key / touch / scroll (ms)
  const lastTouchRef = useRef(0) // last admin_touch call (ms)
  const touchTimerRef = useRef<number | undefined>(undefined)
  const endingRef = useRef(false)

  // Reopening the site: still signed in?
  useEffect(() => {
    const token = readToken()
    if (!token) {
      setReady(true)
      return
    }
    setAdminToken(token)
    const expiresAt = readExpiresAt()
    if (!expiresAt || Date.now() >= expiresAt) {
      // Inactive for 10 minutes or more: end that session on the server too
      // (quietly: the message only shows when the session times out while the site is open)
      supabase.rpc('user_logout').then(() => {
        setAdminToken(null)
        saveToken(null)
        saveExpiresAt(null)
        setReady(true)
      })
      return
    }
    supabase.rpc('user_check').then(({ data, error }) => {
      const u = data as { username: string; full_name?: string; role: string | null } | null
      if (!error && u && u.username) {
        setUser({ username: u.username, fullName: u.full_name ?? '', role: u.role ?? null })
      } else {
        setAdminToken(null)
        saveToken(null)
        saveExpiresAt(null)
      }
      setReady(true)
    })
  }, [])

  // Tell the server the admin is still active: the session now ends 10 minutes from now
  async function touchServer() {
    lastTouchRef.current = Date.now()
    const { data, error } = await supabase.rpc('user_touch')
    if (!error && !data) void endSession() // the server already ended this session
  }

  // Mouse, key, touch or scroll: restart the 10-minute inactivity count
  function markActive() {
    const now = Date.now()
    if (now - lastActivityRef.current < 1000) return // ignore bursts (e.g. mouse moves)
    lastActivityRef.current = now
    saveExpiresAt(now + IDLE_LIMIT_MS) // this tab only
    // Reach the server at most once a minute, always including the latest activity
    window.clearTimeout(touchTimerRef.current)
    const wait = TOUCH_EVERY_MS - (now - lastTouchRef.current)
    if (wait <= 0) void touchServer()
    else touchTimerRef.current = window.setTimeout(() => void touchServer(), wait)
  }

  // "Yes, stay signed in" on the warning
  function staySignedIn() {
    warningRef.current = false
    setWarningLeft(null)
    lastActivityRef.current = 0
    lastTouchRef.current = 0 // reach the server right away
    markActive()
  }

  // Signed in: warn after 8 minutes of inactivity, sign out after 10
  useEffect(() => {
    if (!user) return
    lastActivityRef.current = 0
    lastTouchRef.current = 0
    markActive() // signing in or reopening the site counts as activity

    const check = () => {
      const idle = Date.now() - lastActivityRef.current
      if (idle >= IDLE_LIMIT_MS) {
        void endSession()
      } else if (idle >= IDLE_WARNING_MS) {
        warningRef.current = true
        setWarningLeft(Math.ceil((IDLE_LIMIT_MS - idle) / 1000))
      } else if (warningRef.current) {
        // active again in another tab
        warningRef.current = false
        setWarningLeft(null)
      }
    }
    // While the warning shows, only the "Yes" button keeps the admin signed in
    const onActivity = () => {
      if (!warningRef.current) markActive()
    }
    const timer = window.setInterval(check, 1000)
    ACTIVITY_EVENTS.forEach((ev) => window.addEventListener(ev, onActivity, { passive: true, capture: true }))
    // Timers can run late in background tabs, so check again when the tab is shown
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(touchTimerRef.current)
      ACTIVITY_EVENTS.forEach((ev) => window.removeEventListener(ev, onActivity, { capture: true }))
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
      warningRef.current = false
      setWarningLeft(null)
    }
  }, [user])

  async function signIn(name: string, password: string): Promise<string | null> {
    const { data, error } = await supabase.rpc('user_login', { p_username: name, p_password: password })
    if (error) return error.message
    const result = data as { token: string; username: string; full_name?: string; role: string | null; expires_at?: string } | null
    if (!result) return tr('Wrong username/email or password.')
    saveExpiresAt(Date.now() + IDLE_LIMIT_MS)
    setAdminToken(result.token)
    saveToken(result.token)
    setSessionNotice('')
    setScreen('start') // signing out later goes back to the start page
    setUser({ username: result.username, fullName: result.full_name ?? '', role: result.role ?? null })
    return null
  }

  async function signOut() {
    window.clearTimeout(touchTimerRef.current)
    await supabase.rpc('user_logout')
    setAdminToken(null)
    saveToken(null)
    saveExpiresAt(null)
    setUser(null)
  }

  // 10 minutes without activity: sign out and show the message on the sign-in page
  async function endSession() {
    if (endingRef.current) return
    endingRef.current = true
    await signOut()
    setSessionNotice(SESSION_ENDED_MESSAGE)
    setScreen('login') // straight to the sign-in page, where the message shows
    endingRef.current = false
  }

  if (!ready) {
    return (
      <div className="lg">
        <p className="lg-loading">{tr("Loading…")}</p>
      </div>
    )
  }

  if (!user) {
    return (
      <>
        {screen === 'start' && <StartPage onSignIn={() => setScreen('login')} onRegister={() => setScreen('register')} />}
        {screen === 'register' && <RegisterPage onSignIn={() => setScreen('login')} onBack={() => setScreen('start')} />}
        {screen === 'recovery' && <RecoveryPage onSignIn={() => setScreen('login')} />}
        {screen === 'login' && (
          <LoginPage
            onSignIn={signIn}
            notice={sessionNotice}
            onForgot={() => {
              setSessionNotice('')
              setScreen('recovery')
            }}
            onBack={() => {
              setSessionNotice('')
              setScreen('start')
            }}
          />
        )}
        <LanguagePicker />
      </>
    )
  }

  return (
    <>
      <Dashboard
        userName={user.username}
        fullName={user.fullName}
        role={user.role}
        isAdmin={isAdminRole(user.role)}
        onSignOut={signOut}
        onProfileSaved={(username, fullName) => setUser((u) => u && { ...u, username, fullName })}
      />
      {warningLeft !== null && (
        <div className="idle-overlay">
          <div
            className="idle-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="idle-title"
            aria-describedby="idle-text"
          >
            <h2 id="idle-title">{tr("Are you still there?")}</h2>
            <p id="idle-text">
              {tr("You have been inactive for 8 minutes. You will be signed out in")}{' '}
              <strong>{formatCountdown(warningLeft)}</strong>{tr(". Do you want to stay signed in?")}
            </p>
            <div className="idle-actions">
              <button type="button" className="idle-btn idle-btn-primary" autoFocus onClick={staySignedIn}>
                {tr("Yes, stay signed in")}
              </button>
              <button type="button" className="idle-btn" onClick={() => void signOut()}>
                {tr("Sign out")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}