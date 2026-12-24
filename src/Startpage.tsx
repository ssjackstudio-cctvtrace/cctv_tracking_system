import { useEffect } from 'react'
import { Logo } from './dashboard'
import './Startpage.css'
import { getLang, tr } from './i18n'
import backgroundUrl from './assets/start-background.svg'

// The shop picture with slow, soft motion: a point of light follows each customer's walking path
// and their tracking frames glow gently. Same 1600 x 1000 coordinates as start-background.svg.
function Scene() {
  return (
    <div className="st-scene" aria-hidden="true">
      <img src={backgroundUrl} alt="" />
      <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">
        <path className="st-frame st-amber" d="M197.4 426.9 V389.4 H234.9 M328.7 389.4 H366.3 V426.9 M366.3 702.1 V739.7 H328.7 M234.9 739.7 H197.4 V702.1" />
        <path className="st-frame st-frame-2 st-blue" d="M1243.4 430.4 V390.9 H1282.9 M1381.6 390.9 H1421.1 V430.4 M1421.1 719.9 V759.4 H1381.6 M1282.9 759.4 H1243.4 V719.9" />
        <circle className="st-walker st-walker-1 st-amber" r="9" />
        <circle className="st-walker st-walker-2 st-blue" r="9" />
      </svg>
    </div>
  )
}

// First page of the website for anyone not signed in: what the system does, then Sign In or Register.
type Props = {
  onSignIn: () => void // opens the sign-in page
  onRegister: () => void // opens the registration page (staff without an account yet)
}

export default function StartPage({ onSignIn, onRegister }: Props) {
  // Browser tab title for the start page
  useEffect(() => {
    document.title = tr('Physical Retail Tracking System')
  }, [getLang()])

  return (
    <div className="st">
      <Scene />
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
          <button type="button" className="st-btn" onClick={onRegister}>
            {tr("Register")}
          </button>
        </div>
      </main>
    </div>
  )
}
