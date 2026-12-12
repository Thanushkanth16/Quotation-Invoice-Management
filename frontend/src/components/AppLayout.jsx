import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import API from '../services/api'

const navigationByRole = {
  admin: [
    ['Dashboard', '/dashboard', 'grid'],
    ['Customers', '/customers', 'users'],
    ['Users', '/users', 'users'],
    ['Audit History', '/audit-logs', 'history']
  ],
  manager: [
    ['Dashboard', '/dashboard', 'grid'],
    ['Quotations', '/quotations', 'quote'],
    ['Invoices', '/invoices', 'invoice'],
    ['Payments', '/payments', 'card'],
    ['Reports', '/reports', 'chart']
  ],
  staff: [
    ['Dashboard', '/dashboard', 'grid'],
    ['Incoming Requests', '/requests', 'inbox'],
    ['Quotations', '/quotations', 'quote'],
    ['Invoices', '/invoices', 'invoice'],
    ['Payments', '/payments', 'card'],
    ['Reports', '/reports', 'chart']
  ],
  customer: [
    ['Dashboard', '/dashboard', 'grid'],
    ['My Service Requests', '/service-requests', 'inbox'],
    ['My Quotations', '/my-quotations', 'quote'],
    ['My Invoices', '/my-invoices', 'invoice'],
    ['Payments', '/payments', 'card']
  ]
}

const iconPaths = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
  inbox: <><path d="M4 4h16v16H4z" /><path d="M4 13h4l2 3h4l2-3h4" /></>,
  quote: <><path d="M7 3h10l4 4v14H7z" /><path d="M17 3v5h5M10 12h8M10 16h6" /></>,
  invoice: <><path d="M6 3h12l3 3v15H6z" /><path d="M18 3v4h4M10 11h7M10 15h7M10 19h4" /></>,
  users: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-1a6 6 0 0 1 12 0v1zM16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5v1" /></>,
  card: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h4" /></>,
  history: <><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
  chart: <><path d="M4 19V5M4 19h17" /><path d="m7 15 4-4 3 2 6-7" /><path d="M17 6h3v3" /></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
  logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>
}

function Icon({ name }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {iconPaths[name] || iconPaths.grid}
    </svg>
  )
}

function readUser() {
  try {
    return JSON.parse(localStorage.getItem('user') || '{}')
  } catch {
    return {}
  }
}

function AppLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const user = readUser()
  const role = user.role || 'customer'
  const links = navigationByRole[role] || navigationByRole.customer
  const initials = (user.name || 'Member')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0].toUpperCase())
    .join('')
  const [notifications, setNotifications] = useState([])
  const [notificationError, setNotificationError] = useState('')
  const [notificationOpen, setNotificationOpen] = useState(false)
  const [preferences, setPreferences] = useState(() => ({
    compactMode: localStorage.getItem('qi-compact-mode') === 'true',
    reduceMotion: localStorage.getItem('qi-reduce-motion') === 'true'
  }))
  const pageTitles = {
    '/dashboard': 'Dashboard',
    '/requests': 'Incoming Requests',
    '/service-requests': 'My Service Requests',
    '/quotations': 'Quotations',
    '/my-quotations': 'My Quotations',
    '/invoices': 'Invoices',
    '/my-invoices': 'My Invoices',
    '/customers': 'Customers',
    '/payments': 'Payments',
    '/users': 'User Management',
    '/reports': 'Reports',
    '/audit-logs': 'Audit History',
    '/profile': 'My Profile',
    '/settings': 'Settings'
  }
  const unreadCount = notifications.filter(notification => !notification.readAt).length

  useEffect(() => {
    const syncPreferences = () => setPreferences({
      compactMode: localStorage.getItem('qi-compact-mode') === 'true',
      reduceMotion: localStorage.getItem('qi-reduce-motion') === 'true'
    })
    window.addEventListener('qi-settings-updated', syncPreferences)
    return () => window.removeEventListener('qi-settings-updated', syncPreferences)
  }, [])

  useEffect(() => {
    let active = true
    const loadNotifications = async () => {
      try {
        const { data } = await API.get('/notifications')
        if (active) {
          setNotifications(data.notifications || [])
          setNotificationError('')
        }
      } catch (error) {
        if (active) {
          setNotificationError(error.response?.data?.message || 'Unable to load notifications')
        }
      }
    }

    loadNotifications()
    const refresh = window.setInterval(loadNotifications, 30000)
    return () => {
      active = false
      window.clearInterval(refresh)
    }
  }, [])

  const getNotificationPath = (notification) => {
    const paths = {
      service_request: role === 'customer' ? '/service-requests' : '/requests',
      quotation: role === 'customer' ? '/my-quotations' : '/quotations',
      invoice: role === 'customer' ? '/my-invoices' : '/invoices',
      payment: '/payments'
    }
    return paths[notification.relatedType] || '/dashboard'
  }

  const openNotification = async (notification) => {
    if (!notification.readAt) {
      try {
        const { data } = await API.patch(`/notifications/${notification._id}/read`)
        setNotifications(current => current.map(item => (
          item._id === notification._id ? data.notification : item
        )))
      } catch (error) {
        setNotificationError(error.response?.data?.message || 'Unable to update notification')
      }
    }
    setNotificationOpen(false)
    navigate(getNotificationPath(notification))
  }

  const logout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    navigate('/login', { replace: true })
  }

  const title = pageTitles[location.pathname] || 'Workspace'

  return (
    <div className={`app-layout${preferences.compactMode ? ' is-compact' : ''}${preferences.reduceMotion ? ' is-reduced-motion' : ''}`}>
      <aside className="app-sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark" aria-hidden="true">QI</div>
          <div>
            <strong>Q&I Workspace</strong>
            <span>Quotation management</span>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {links.map(([label, path, icon]) => (
            <NavLink
              key={path}
              to={path}
              end={path === '/'}
              onClick={() => {
                setNotificationOpen(false)
              }}
              className={({ isActive }) => `sidebar-link${isActive ? ' is-active' : ''}`}
            >
              <Icon name={icon} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

      </aside>

      <main className="app-main">
        <header className="app-topbar">
          <div className="topbar-title">
            <span>Workspace / {title}</span>
          </div>

          <div className="topbar-actions">
            <div className="topbar-menu-wrap">
              <button
                type="button"
                className={`topbar-icon-button${notificationOpen ? ' is-open' : ''}`}
                aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
                aria-expanded={notificationOpen}
                onClick={() => {
                  setNotificationOpen(open => !open)
                }}
              >
                <Icon name="bell" />
                {unreadCount > 0 && <span className="notification-count">{unreadCount > 9 ? '9+' : unreadCount}</span>}
              </button>
              {notificationOpen && (
                <section className="topbar-popover notification-popover" aria-label="Notifications">
                  <div className="popover-heading">
                    <div>
                      <strong>Notifications</strong>
                      <span>{unreadCount ? `${unreadCount} unread` : 'You are all caught up'}</span>
                    </div>
                    <button type="button" className="popover-close" onClick={() => setNotificationOpen(false)} aria-label="Close notifications">×</button>
                  </div>
                  {notificationError && <p className="popover-error" role="alert">{notificationError}</p>}
                  {!notificationError && notifications.length === 0 ? (
                    <div className="notification-empty">
                      <span className="notification-empty-icon"><Icon name="bell" /></span>
                      <strong>No notifications yet</strong>
                      <span>Updates about your work will appear here.</span>
                    </div>
                  ) : notifications.length > 0 ? (
                    <div className="notification-list">
                      {notifications.slice(0, 8).map(notification => (
                        <button
                          key={notification._id}
                          type="button"
                          className={`notification-item${notification.readAt ? '' : ' is-unread'}`}
                          onClick={() => openNotification(notification)}
                        >
                          <span className="notification-dot" />
                          <span className="notification-copy">
                            <strong>{notification.title}</strong>
                            <span>{notification.message}</span>
                            <time>{new Date(notification.createdAt).toLocaleString()}</time>
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                  {notifications.length > 8 && <span className="notification-more">Showing the latest 8 of {notifications.length}</span>}
                </section>
              )}
            </div>
            <button
              type="button"
              className="topbar-member-button"
              onClick={() => navigate('/profile')}
              aria-label={`Open ${user.name || 'member'} profile`}
            >
              {user.profileImageUrl || user.avatarUrl
                ? <img src={user.profileImageUrl || user.avatarUrl} alt="" />
                : <span className="topbar-member-avatar">{initials || 'U'}</span>}
              <span className="topbar-member-copy">
                <strong>{user.name || 'Member'}</strong>
                <span>{role.charAt(0).toUpperCase() + role.slice(1)}</span>
              </span>
            </button>
            <button type="button" className="topbar-logout-button" onClick={logout}>
              <Icon name="logout" />
              <span>Log out</span>
            </button>
          </div>
        </header>
        <Outlet />
      </main>
    </div>
  )
}

export default AppLayout
