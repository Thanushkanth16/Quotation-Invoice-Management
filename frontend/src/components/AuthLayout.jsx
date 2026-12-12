import loginBackground from '../assets/qi-login-background.png'

function AuthLayout({ title, subtitle, children, footer, pageClassName = '' }) {
  return (
    <main className={`auth-page ${pageClassName}`} style={{ '--auth-image': `url("${loginBackground}")` }}>
      <div className="auth-story" aria-hidden="true" />

      <section className="auth-panel">
        <div className="auth-panel-brand">
          <div className="brand-mark">QI</div>
          <span>Q&amp;I Workspace</span>
        </div>
        <header className="auth-heading">
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </header>
        {children}
        {footer && <div className="auth-footer">{footer}</div>}
      </section>
    </main>
  )
}

export default AuthLayout
