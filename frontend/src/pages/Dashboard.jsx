
import { useEffect, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import API from '../services/api'

function Dashboard() {
  const navigate = useNavigate()
  const location = useLocation()

  const [user, setUser] = useState(null)
  const [stats, setStats] = useState(null)
  const [activities, setActivities] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        const profileResponse = await API.get('/protected/profile')
        const currentUser = profileResponse.data.user

        setUser(currentUser)

        localStorage.setItem('user', JSON.stringify(currentUser))

        if (currentUser.role === 'customer') {
          setStats(null)
          setActivities([])
          return
        }

        const [statsResponse, activitiesResponse] = await Promise.all([
          API.get('/dashboard/stats'),
          API.get('/dashboard/activities')
        ])

        setStats({
          ...statsResponse.data.stats,
          quotationStatusCounts:
            statsResponse.data.quotationStatusCounts || [],
          invoiceStatusCounts:
            statsResponse.data.invoiceStatusCounts || []
        })

        setActivities(activitiesResponse.data.activities || [])
      } catch (err) {
        if (err.response?.status === 401) {
          localStorage.removeItem('token')
          localStorage.removeItem('user')
          navigate('/login', { replace: true })
        } else {
          setError(
            err.response?.data?.message ||
            'Unable to load dashboard information'
          )
        }
      } finally {
        setLoading(false)
      }
    }

    fetchDashboard()
  }, [navigate])

  useEffect(() => {
    setMobileMenuOpen(false)
  }, [location.pathname])

  const handleLogout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    navigate('/login', { replace: true })
  }

  const formatCurrency = (amount) => {
    return `LKR ${Number(amount || 0).toLocaleString('en-LK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`
  }

  const formatDate = (date) => {
    return new Date(date).toLocaleString('en-LK', {
      dateStyle: 'medium',
      timeStyle: 'short'
    })
  }

  const getStatusCount = (statusList, status) => {
    return statusList?.find(
      (item) => item._id === status
    )?.count ?? 0
  }

  const getActivityStyle = (type) => {
    const styles = {
      quotation: 'bg-purple-100 text-purple-700',
      invoice: 'bg-blue-100 text-blue-700',
      payment: 'bg-green-100 text-green-700'
    }

    return styles[type] || 'bg-slate-100 text-slate-700'
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100">
        <p className="text-lg font-medium text-slate-600">
          Loading dashboard...
        </p>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="p-6 text-center text-red-600">
        {error || 'Unable to load user information'}
      </div>
    )
  }

  const displayRole =
    user.role.charAt(0).toUpperCase() + user.role.slice(1)

  const menus = {
    admin: [
      'Dashboard',
      'Quotations',
      'Invoices',
      'Customers',
      'Payments',
      'Users'
    ],
    manager: [
      'Dashboard',
      'Quotations',
      'Invoices',
      'Customers',
      'Payments'
    ],
    staff: [
      'Dashboard',
      'Quotations',
      'Customers'
    ],
    customer: [
      'Dashboard',
      'My Quotations',
      'My Invoices'
    ]
  }

  const roleMenus = menus[user.role] || ['Dashboard']

  const routes = {
    Dashboard: '/',
    Quotations: '/quotations',
    'My Quotations': '/my-quotations',
    Invoices: '/invoices',
    'My Invoices': '/my-invoices',
    Customers: '/customers',
    Payments: '/payments',
    Users: '/users'
  }

  const handleMenuClick = (menu) => {
    if (routes[menu]) {
      navigate(routes[menu])
      setMobileMenuOpen(false)
    }
  }

  const statCards = [
    { title: 'Total Customers', value: stats?.totalCustomers ?? 0 },
    { title: 'Total Quotations', value: stats?.totalQuotations ?? 0 },
    { title: 'Total Invoices', value: stats?.totalInvoices ?? 0 },
    { title: 'Total Payments', value: stats?.totalPayments ?? 0 },
    { title: 'Total Invoiced', value: formatCurrency(stats?.totalInvoiced) },
    { title: 'Total Paid', value: formatCurrency(stats?.totalPaid) },
    { title: 'Outstanding Balance', value: formatCurrency(stats?.totalOutstanding) },
    { title: 'Total Received', value: formatCurrency(stats?.totalReceived) }
  ]

  const SidebarContent = () => (
    <>
      <h1 className="text-xl font-bold">
        QI Management
      </h1>

      <nav className="mt-10 space-y-3">
        {roleMenus.map((menu) => (
          <button
            key={menu}
            onClick={() => handleMenuClick(menu)}
            className={`w-full rounded-lg px-4 py-3 text-left ${
              location.pathname === routes[menu]
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            {menu}
          </button>
        ))}
      </nav>
    </>
  )

  return (
    <div className="min-h-screen bg-slate-100">

      {/* Desktop Sidebar */}
      <aside className="fixed left-0 top-0 hidden h-screen w-64 bg-slate-900 p-6 text-white md:block">
        <SidebarContent />
      </aside>

      {/* Mobile Menu Button */}
      <div className="flex items-center justify-between bg-slate-900 px-5 py-4 text-white md:hidden">
        <h1 className="text-lg font-bold">
          QI Management
        </h1>

        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="rounded-lg p-2 hover:bg-slate-800"
          aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileMenuOpen}
        >
          {mobileMenuOpen ? (
            <span className="text-2xl">✕</span>
          ) : (
            <span className="text-2xl">☰</span>
          )}
        </button>
      </div>

      {/* Mobile Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Mobile Sidebar */}
      <aside
        className={`fixed left-0 top-0 z-50 h-screen w-72 max-w-[85vw] bg-slate-900 p-6 text-white shadow-xl transition-transform duration-300 md:hidden ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold">
            QI Management
          </h1>

          <button
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg px-3 py-1 text-2xl hover:bg-slate-800"
            aria-label="Close menu"
          >
            ✕
          </button>
        </div>

        <nav className="mt-10 space-y-3">
          {roleMenus.map((menu) => (
            <button
              key={menu}
              onClick={() => handleMenuClick(menu)}
              className={`w-full rounded-lg px-4 py-3 text-left ${
                location.pathname === routes[menu]
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {menu}
            </button>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="p-5 sm:p-6 md:ml-64 md:p-10">

        {/* Header */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-800">
              Dashboard
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Welcome to Quotation & Invoice Management System
            </p>
          </div>

          <div className="flex w-full items-center justify-between gap-3 sm:w-auto">
            <div className="min-w-0 rounded-lg bg-white px-4 py-3 shadow-sm">
              <p className="truncate font-semibold text-slate-800">
                {user.name}
              </p>

              <p className="text-xs text-slate-500">
                {displayRole}
              </p>
            </div>

            <button
              onClick={handleLogout}
              className="shrink-0 rounded-lg bg-red-600 px-4 py-3 font-semibold text-white hover:bg-red-700"
            >
              Logout
            </button>
          </div>
        </header>

        {error && (
          <div className="mb-6 rounded-lg bg-red-100 p-4 text-red-700">
            {error}
          </div>
        )}

        {/* Customer Dashboard */}
        {user.role === 'customer' && (
          <section className="rounded-xl bg-white p-6 shadow-sm sm:p-8">
            <h3 className="text-xl font-bold text-slate-800">
              Welcome, {user.name}!
            </h3>

            <p className="mt-2 text-slate-600">
              Manage and view your quotations and invoices from the sidebar.
            </p>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <button
                onClick={() => navigate('/my-quotations')}
                className="rounded-lg bg-blue-600 p-5 text-left font-semibold text-white hover:bg-blue-700"
              >
                My Quotations
                <p className="mt-2 text-sm font-normal text-blue-100">
                  View your quotations and approval status.
                </p>
              </button>

              <button
                onClick={() => navigate('/my-invoices')}
                className="rounded-lg bg-indigo-600 p-5 text-left font-semibold text-white hover:bg-indigo-700"
              >
                My Invoices
                <p className="mt-2 text-sm font-normal text-indigo-100">
                  View your invoices and payment details.
                </p>
              </button>
            </div>
          </section>
        )}

        {/* Business Dashboard */}
        {user.role !== 'customer' && (
          <>
            <section>
              <h3 className="mb-4 text-lg font-bold text-slate-800">
                Business Overview
              </h3>

              <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
                {statCards.map((stat) => (
                  <div
                    key={stat.title}
                    className="rounded-xl bg-white p-6 shadow-sm"
                  >
                    <p className="text-sm text-slate-500">
                      {stat.title}
                    </p>

                    <h3 className="mt-3 break-words text-2xl font-bold text-slate-800">
                      {stat.value}
                    </h3>
                  </div>
                ))}
              </div>
            </section>

            {/* Summary */}
            <section className="mt-8 grid gap-6 lg:grid-cols-2">
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <h3 className="text-lg font-bold text-slate-800">
                  Quotation Summary
                </h3>

                <p className="mt-4 text-sm text-slate-600">
                  Total Quotations: {stats?.totalQuotations ?? 0}
                </p>

                <p className="mt-2 text-sm text-slate-600">
                  Draft Quotations:{' '}
                  {getStatusCount(stats?.quotationStatusCounts, 'draft')}
                </p>
              </div>

              <div className="rounded-xl bg-white p-6 shadow-sm">
                <h3 className="text-lg font-bold text-slate-800">
                  Invoice Summary
                </h3>

                <p className="mt-4 text-sm text-slate-600">
                  Paid Invoices:{' '}
                  {getStatusCount(stats?.invoiceStatusCounts, 'paid')}
                </p>

                <p className="mt-2 text-sm text-slate-600">
                  Partially Paid Invoices:{' '}
                  {getStatusCount(
                    stats?.invoiceStatusCounts,
                    'partially_paid'
                  )}
                </p>
              </div>
            </section>

            {/* Recent Activities */}
            <section className="mt-8 rounded-xl bg-white p-6 shadow-sm">
              <div className="mb-6 flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-800">
                  Recent Activities
                </h3>

                <span className="text-sm text-slate-500">
                  Latest 10 activities
                </span>
              </div>

              {activities.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No recent activities found.
                </p>
              ) : (
                <div className="space-y-4">
                  {activities.map((activity) => (
                    <div
                      key={`${activity.type}-${activity.id}`}
                      className="flex flex-col justify-between gap-3 rounded-lg border border-slate-100 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${getActivityStyle(activity.type)}`}
                        >
                          {activity.type}
                        </span>

                        <div>
                          <p className="font-semibold text-slate-800">
                            {activity.title}
                          </p>

                          <p className="mt-1 text-sm text-slate-600">
                            {activity.reference} · {activity.customer}
                          </p>

                          <p className="mt-1 text-xs text-slate-400">
                            {formatDate(activity.date)}
                          </p>
                        </div>
                      </div>

                      <p className="font-bold text-slate-800 sm:text-right">
                        {formatCurrency(activity.amount)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  )
}

export default Dashboard
