import { useEffect, useState } from 'react'
import { Logo } from './dashboard'
import './Startpage.css'
import { tr } from './i18n'

// First page of the website for anyone not signed in: what the system does, then Sign In or Register.
type Props = {
  onSignIn: () => void // opens the sign-in page
}

export default function StartPage({ onSignIn }: Props) {
  const [showRegister, setShowRegister] = useState(false)

  // Browser tab title for the start page
  useEffect(() => {
    document.title = tr('Physical Retail Tracking System')
  }, [])

  // There is no public sign-up: every account has full admin access, so an admin
  // adds it by hand in Supabase. Register explains how to get one.
  if (showRegister) {
    return (
      <div className="st">
        <main className="st-card">
          <h1>{tr("Register")}</h1>
          <p>{tr("Accounts are created by the system administrator, because this system holds customer and staff records.")}</p>
          <p>{tr("To get an account, contact your administrator with your full name and staff number. Sign in once your account is ready.")}</p>
          <div className="st-actions">
            <button type="button" className="st-btn st-btn-primary" onClick={onSignIn}>
              {tr("Sign In")}
            </button>
            <button type="button" className="st-btn" onClick={() => setShowRegister(false)}>
              {tr("Go back")}
            </button>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="st">
      <main className="st-main">
        <Logo />
        <h1>{tr("Physical Retail Tracking System")}</h1>
        <p className="st-lead">
          {tr("See how customers move through each outlet, from the walkway outside to the time they spend inside.")}
        </p>

        <ul className="st-features">
          <li>
            <h2>{tr("Customers Passed By and Walk-in")}</h2>
            <p>{tr("Count how many customers pass by the outlet and how many walk in.")}</p>
          </li>
          <li>
            <h2>{tr("Customer Longest Stay")}</h2>
            <p>{tr("See which customers stay the longest in the outlet.")}</p>
          </li>
          <li>
            <h2>{tr("Average Daily Time Taken")}</h2>
            <p>{tr("Know the average time customers stay in the outlet each day.")}</p>
          </li>
        </ul>

        <div className="st-actions">
          <button type="button" className="st-btn st-btn-primary" onClick={onSignIn}>
            {tr("Sign In")}
          </button>
          <button type="button" className="st-btn" onClick={() => setShowRegister(true)}>
            {tr("Register")}
          </button>
        </div>
      </main>
    </div>
  )
}
