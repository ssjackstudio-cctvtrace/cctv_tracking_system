import { useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import './Places.css'
import { tr } from './i18n'

// New / Edit pages (Company, Place, Staff) and Approve Account: leaving with unsaved details
// (Back button, sidebar, browser Back, Sign out) first asks to discard them. Refreshing or
// closing the tab shows the browser's own message: a website cannot change that text.

// Sign out is not a page change, so it asks the open form here
let askBeforeSignOut: ((signOut: () => void) => void) | null = null
export function confirmSignOut(signOut: () => void) {
  if (askBeforeSignOut) askBeforeSignOut(signOut)
  else signOut()
}

// dirty: something was changed and is not saved. message: the question for this page.
// allowLeave(): call it right before the page itself moves on after saving.
export function useDiscardGuard(dirty: boolean, message: string) {
  const allowed = useRef(false)
  const [signOut, setSignOut] = useState<(() => void) | null>(null)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !allowed.current && currentLocation.pathname !== nextLocation.pathname,
  )

  useEffect(() => {
    if (!dirty) return
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onUnload)
    askBeforeSignOut = (fn) => setSignOut(() => fn)
    return () => {
      window.removeEventListener('beforeunload', onUnload)
      askBeforeSignOut = null
    }
  }, [dirty])

  // Saved while the question was open: nothing to discard any more
  useEffect(() => {
    if (!dirty && blocker.state === 'blocked') blocker.proceed()
  }, [dirty, blocker])

  const open = dirty && (blocker.state === 'blocked' || signOut !== null)
  const dialog = open ? (
    <div className="bp-overlay">
      <div className="bp-dialog" role="alertdialog" aria-modal="true" aria-labelledby="dg-text">
        <p id="dg-text">{message}</p>
        <div className="actions">
          <button
            type="button"
            className="bc-btn bc-btn-danger"
            onClick={() => {
              if (blocker.state === 'blocked') blocker.proceed()
              else signOut?.()
            }}
          >
            {tr('Yes, discard')}
          </button>
          <button
            type="button"
            className="bc-btn"
            autoFocus
            onClick={() => {
              if (blocker.state === 'blocked') blocker.reset()
              setSignOut(null)
            }}
          >
            {tr('No, stay here')}
          </button>
        </div>
      </div>
    </div>
  ) : null

  return {
    dialog,
    allowLeave: () => {
      allowed.current = true
    },
  }
}
