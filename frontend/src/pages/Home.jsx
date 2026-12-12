import { Link } from 'react-router-dom'
import homeIllustration from '../assets/qi-login-background.png'

function Home() {
  return (
    <main className="home-page" style={{ '--home-image': `url("${homeIllustration}")` }}>
      <div className="home-shell">
        <header className="home-nav">
          <Link className="home-brand" to="/" aria-label="Q&I Workspace home">
            <span className="home-brand-mark">QI</span>
            <span>
              <strong>Q&amp;I Workspace</strong>
              <small>Quotation &amp; Invoice Management</small>
            </span>
          </Link>
          <nav className="home-nav-actions" aria-label="Account">
            <Link className="home-sign-in" to="/login">Sign in</Link>
            <Link className="home-nav-cta" to="/register">Create account</Link>
          </nav>
        </header>

        <section className="home-hero">
          <div className="home-hero-copy">
            <p className="home-eyebrow">Quotation &amp; invoice management</p>
            <h1>Every service request, quote, and invoice in one place.</h1>
            <p className="home-hero-description">
              Connect your customers and team with a clear workflow—from the first
              service request through approvals, invoicing, and payment.
            </p>
            <div className="home-capabilities" aria-label="Workflow features">
              <span>Service requests</span>
              <span>Quotations</span>
              <span>Invoices</span>
              <span>Payments</span>
            </div>
          </div>

        </section>
      </div>
    </main>
  )
}

export default Home
