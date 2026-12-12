import { useEffect, useState } from 'react'
import API from '../services/api'

function amount(value) {
  return `LKR ${Number(value?.$numberDecimal ?? value ?? 0).toLocaleString('en-LK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`
}

function Reports() {
  const [activities, setActivities] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const loadReports = async () => {
      try {
        const activityResponse = await API.get('/dashboard/activities')
        if (!active) return
        setActivities(activityResponse.data.activities || [])
        setError('')
      } catch (requestError) {
        if (active) setError(requestError.response?.data?.message || 'Unable to load reports')
      } finally {
        if (active) setLoading(false)
      }
    }
    loadReports()
    window.addEventListener('qi-data-updated', loadReports)
    const refresh = window.setInterval(loadReports, 60000)
    return () => {
      active = false
      window.removeEventListener('qi-data-updated', loadReports)
      window.clearInterval(refresh)
    }
  }, [])

  return (
    <div className="min-h-screen">
      <div className="mx-auto max-w-7xl">
        <header className="page-heading">
          <div>
            <p className="page-eyebrow">Business intelligence</p>
            <h1>Reports</h1>
            <p>Monitor quotation, invoice and receivables activity across the business.</p>
          </div>
          <span className="report-updated">Live workspace data</span>
        </header>

        {error && <p className="page-alert page-alert-error" role="alert">{error}</p>}
        {loading ? (
          <div className="premium-card page-loading"><span className="loading-spinner" /> Loading activity…</div>
        ) : (
            <section className="premium-card report-activity-card">
              <div className="section-heading">
                <div><h2>Recent activity</h2><p>Latest quotation, invoice and payment events.</p></div>
                <span className="table-count">{activities.length} records</span>
              </div>
              {activities.length ? (
                <div className="table-scroll">
                  <table className="premium-table">
                    <thead><tr><th>Activity</th><th>Reference</th><th>Customer</th><th>Amount</th><th>Date</th></tr></thead>
                    <tbody>
                      {activities.map(item => (
                        <tr key={`${item.type}-${item.id}`}>
                          <td><span className={`status-badge status-badge-${item.type === 'payment' ? 'green' : 'blue'}`}>{item.title}</span></td>
                          <td>{item.reference}</td>
                          <td>{item.customer}</td>
                          <td className="table-amount">{amount(item.amount)}</td>
                          <td>{item.date ? new Date(item.date).toLocaleDateString() : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="empty-state">No recent business activity is available.</p>}
            </section>
        )}
      </div>
    </div>
  )
}

export default Reports
