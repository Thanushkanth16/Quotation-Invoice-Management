
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AnalyticsPanel from '../components/AnalyticsPanel'
import API from '../services/api'
import {
  getAvailablePaymentAmount,
  hasPartialPayment,
  isServiceCompleted
} from '../utils/invoicePayments'

function Dashboard() {
  const navigate = useNavigate()

  const [user, setUser] = useState(null)
  const [stats, setStats] = useState(null)
  const [activities, setActivities] = useState([])
  const [serviceRequests, setServiceRequests] = useState([])
  const [managerQuotations, setManagerQuotations] = useState([])
  const [recentPayments, setRecentPayments] = useState([])
  const [staffInvoices, setStaffInvoices] = useState([])
  const [customerInvoices, setCustomerInvoices] = useState([])
  const [customerQuotations, setCustomerQuotations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const fetchDashboard = async () => {
      try {
        const profileResponse = await API.get('/protected/profile')
        const currentUser = profileResponse.data.user
        if (!active) return

        setUser(currentUser)

        localStorage.setItem('user', JSON.stringify(currentUser))
        if (currentUser.role === 'customer') {
          const [invoiceResponse, quotationResponse] = await Promise.all([
            API.get('/invoices'),
            API.get('/quotations')
          ])
          if (!active) return
          setCustomerInvoices(invoiceResponse.data.invoices || [])
          setCustomerQuotations(quotationResponse.data.quotations || [])
          setStats(null)
          setActivities([])
          return
        }

        const [statsResponse, activitiesResponse, requestsResponse, quotationsResponse, paymentsResponse, invoiceResponse] = await Promise.all([
          API.get('/dashboard/stats'),
          API.get('/dashboard/activities'),
          ['admin', 'staff'].includes(currentUser.role)
            ? API.get('/service-requests')
            : Promise.resolve({ data: { requests: [] } }),
          currentUser.role === 'manager' ? API.get('/quotations') : Promise.resolve({ data: { quotations: [] } }),
          API.get('/payments'),
          ['admin', 'staff', 'manager'].includes(currentUser.role)
            ? API.get('/invoices')
            : Promise.resolve({ data: { invoices: [] } })
        ])
        if (!active) return

        setStats({
          ...statsResponse.data.stats,
          quotationStatusCounts:
            statsResponse.data.quotationStatusCounts || [],
          invoiceStatusCounts:
            statsResponse.data.invoiceStatusCounts || []
        })

        setActivities(activitiesResponse.data.activities || [])
        setServiceRequests(requestsResponse.data.requests || [])
        setManagerQuotations(
          (quotationsResponse.data.quotations || []).filter(quotation =>
            quotation.status === 'accepted' || quotation.status === 'rejected'
          )
        )
        setRecentPayments(paymentsResponse.data.payments || [])
        setStaffInvoices((invoiceResponse.data.invoices || []).filter(invoice => invoice.status !== 'draft'))
      } catch (err) {
        if (active && err.response?.status === 401) {
          localStorage.removeItem('token')
          localStorage.removeItem('user')
          navigate('/login', { replace: true })
        } else if (active) {
          setError(
            err.response?.data?.message ||
            'Unable to load dashboard information'
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    fetchDashboard()
    const refreshTimer = window.setInterval(fetchDashboard, 15000)
    return () => {
      active = false
      window.clearInterval(refreshTimer)
    }
  }, [navigate])

  const formatCurrency = (amount) => {
    return `LKR ${Number(amount?.$numberDecimal ?? amount ?? 0).toLocaleString('en-LK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`
  }

  const getPendingPaymentAmount = (invoiceId) => recentPayments
    .filter(payment =>
      ['pending', 'verifying'].includes(payment.status) &&
      String(payment.invoiceId?._id || payment.invoiceId) === String(invoiceId)
    )
    .reduce((sum, payment) => sum + Number(payment.amount?.$numberDecimal ?? payment.amount ?? 0), 0)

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
      quotation: 'bg-blue-100 text-blue-700',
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

  return (
    <div className="dashboard-page">
      <header className="dashboard-header">
        <div>
          <h1>Dashboard</h1>
          <p>Welcome back to your workspace. Here is your overview.</p>
        </div>
      </header>

        <AnalyticsPanel section="dashboard" showSummary />

        {error && (
          <div className="mb-6 rounded-lg bg-red-100 p-4 text-red-700">
            {error}
          </div>
        )}

        {user.role === 'manager' && (
          <section className="mb-8 rounded-xl bg-white p-6 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-800">Customer Quotation Decisions</h3>
                <p className="mt-1 text-sm text-slate-500">Accepted quotations awaiting approval and customer rejections.</p>
              </div>
              <button onClick={() => navigate('/quotations')} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white">
                Review quotations
              </button>
            </div>
            {managerQuotations.length === 0 ? (
              <p className="text-sm text-slate-500">No customer decisions recorded yet.</p>
            ) : (
              <div className="space-y-3">
                {managerQuotations.slice(0, 6).map(quotation => (
                  <article key={quotation._id} className="rounded-lg border border-slate-100 p-4">
                    <div className="flex flex-wrap justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-800">{quotation.quotationNumber} · {quotation.customerId?.name || 'Customer'}</p>
                        <p className="text-sm text-slate-500">{quotation.customerId?.email} · {quotation.serviceRequestId?.serviceName || 'Quotation'}</p>
                      </div>
                      <span className={`h-fit rounded-full px-3 py-1 text-xs font-semibold ${quotation.status === 'accepted' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                        {quotation.status}
                      </span>
                    </div>
                    {quotation.serviceRequestId && <p className="mt-2 text-sm text-slate-600">{quotation.serviceRequestId.description}</p>}
                    <p className="mt-2 text-sm font-medium">Total: {formatCurrency(quotation.total)}</p>
                    {quotation.rejectionReason && <p className="mt-2 text-sm text-red-700">Rejection reason: {quotation.rejectionReason}</p>}
                    {quotation.managerRejectionReason && <p className="mt-2 text-sm text-amber-700">Manager reason: {quotation.managerRejectionReason}</p>}
                    {quotation.items?.length > 0 && (
                      <ul className="mt-2 space-y-1 text-sm text-slate-600">
                        {quotation.items.map((item, index) => (
                          <li key={`${quotation._id}-item-${index}`}>
                            {item.description} · Qty {item.quantity} · {formatCurrency(item.unitPrice)} each
                          </li>
                        ))}
                      </ul>
                    )}
                    {quotation.approvalHistory?.length > 0 && (
                      <ul className="mt-2 space-y-1 text-xs text-slate-500">
                        {quotation.approvalHistory.map((entry, index) => (
                          <li key={`${quotation._id}-history-${index}`}>
                            {entry.action.replace(/_/g, ' ')} by {entry.by?.name || 'user'} · {new Date(entry.at).toLocaleString()}
                            {entry.reason ? ` · ${entry.reason}` : ''}
                          </li>
                        ))}
                      </ul>
                    )}
                    {quotation.status === 'accepted' && quotation.managerApproval === 'pending' && (
                      <p className="mt-2 text-sm font-semibold text-amber-700">Manager review required</p>
                    )}
                    <p className="mt-2 text-sm text-slate-600">
                      Manager approval: {quotation.managerApproval}
                      {quotation.validUntil ? ` · Valid until ${new Date(quotation.validUntil).toLocaleDateString()}` : ''}
                    </p>
                    {quotation.deliveryTime && <p className="mt-1 text-sm text-slate-600">Delivery: {quotation.deliveryTime}</p>}
                    {quotation.paymentTerms && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">Payment terms: {quotation.paymentTerms}</p>}
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {user.role === 'customer' && (
          <section className="mt-8 rounded-xl bg-white p-6 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-800">Recent Invoices</h3>
                <p className="text-sm text-slate-500">Issued invoices and current balances.</p>
              </div>
              <button onClick={() => navigate('/my-invoices')} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white">
                View all invoices
              </button>
            </div>
            {customerInvoices.length === 0 ? (
              <p className="text-sm text-slate-500">No invoices have been issued to you yet.</p>
            ) : (
              <div className="space-y-3">
                {customerInvoices.slice(0, 5).map(invoice => (
                  <article key={invoice._id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-100 p-4">
                    <div>
                      <p className="font-semibold text-slate-800">{invoice.invoiceNumber}</p>
                      <p className="text-sm text-slate-500">
                        Total {formatCurrency(invoice.total)} · Balance {formatCurrency(invoice.balance)}
                        {' · '}Due {new Date(invoice.dueDate).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold capitalize text-blue-700">
                        {(invoice.paymentStatus || invoice.status).replace(/_/g, ' ')}
                      </span>
                      {['issued', 'partially_paid', 'overdue'].includes(invoice.status) &&
                        Number(invoice.balance?.$numberDecimal ?? invoice.balance ?? 0) > 0 && (
                          hasPartialPayment(invoice) ? (
                            <div className="customer-invoice-action-group">
                              <button
                                onClick={() => navigate(`/payments?invoiceId=${invoice._id}&payRemaining=true`)}
                                className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white"
                              >
                                Pay remaining balance
                              </button>
                              {(!isServiceCompleted(invoice) || getAvailablePaymentAmount(invoice) <= 0) && (
                                <p className="customer-invoice-action-note">
                                  {isServiceCompleted(invoice)
                                    ? 'Payment pending verification'
                                    : 'Available after service completion'}
                                </p>
                              )}
                            </div>
                          ) : (
                            <button
                              onClick={() => navigate(`/payments?invoiceId=${invoice._id}`)}
                              className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white"
                            >
                              {getAvailablePaymentAmount(invoice) > 0 ? 'Pay now' : 'View payment status'}
                            </button>
                          )
                        )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {user.role === 'customer' && (
          <section className="mt-8 rounded-xl bg-white p-6 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-800">Recent Quotations</h3>
                <p className="text-sm text-slate-500">Customer decisions and manager review status.</p>
              </div>
              <button onClick={() => navigate('/my-quotations')} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white">
                View all quotations
              </button>
            </div>
            {customerQuotations.length === 0 ? (
              <p className="text-sm text-slate-500">No quotations have been sent to you yet.</p>
            ) : (
              <div className="space-y-3">
                {customerQuotations.slice(0, 5).map(quotation => (
                  <article key={quotation._id} className="rounded-lg border border-slate-100 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-slate-800">{quotation.quotationNumber} · {quotation.serviceRequestId?.serviceName || 'Service quotation'}</p>
                      <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold capitalize text-blue-700">
                        {quotation.status} · manager {quotation.managerApproval}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">
                      Total {formatCurrency(quotation.total)}
                      {quotation.validUntil ? ` · Valid until ${new Date(quotation.validUntil).toLocaleDateString()}` : ''}
                    </p>
                    {quotation.rejectionReason && <p className="mt-1 text-sm text-red-700">Rejection reason: {quotation.rejectionReason}</p>}
                    {quotation.managerRejectionReason && <p className="mt-1 text-sm text-amber-700">Manager reason: {quotation.managerRejectionReason}</p>}
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Business Dashboard */}
        {user.role !== 'customer' && (
          <>
            <section className="mb-8 rounded-xl bg-white p-6 shadow-sm">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-800">Recent Customer Payments</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    {recentPayments.filter(payment => ['pending', 'verifying'].includes(payment.status)).length} awaiting verification · {recentPayments.length} recent
                  </p>
                </div>
                <button onClick={() => navigate('/payments')} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white">
                  Open payment history
                </button>
              </div>
              {recentPayments.length === 0 ? (
                <p className="text-sm text-slate-500">No payments have been submitted yet.</p>
              ) : (
                <div className="space-y-2">
                  {recentPayments.slice(0, 5).map(payment => (
                    <div key={payment._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 p-3">
                      <div>
                        <p className="font-semibold text-slate-800">
                          {payment.invoiceId?.invoiceNumber || 'Invoice'} · {payment.customerId?.name || 'Customer'}
                        </p>
                        <p className="text-sm text-slate-500">
                          {formatCurrency(payment.amount)} · {payment.paymentMethod?.replace(/_/g, ' ')}
                          {payment.transactionReference ? ` · Ref: ${payment.transactionReference}` : ''}
                          {payment.receipt?.fileName ? ` · Receipt: ${payment.receipt.fileName}` : ''}
                        </p>
                        {payment.invoiceId?.quotationId?.serviceRequestId && (
                          <p className="mt-1 text-xs text-slate-500">
                            Request {payment.invoiceId.quotationId.serviceRequestId.requestNumber}
                            {' · '}{payment.invoiceId.quotationId.serviceRequestId.serviceName}
                          </p>
                        )}
                      </div>
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${['pending', 'verifying'].includes(payment.status) ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-700'}`}>
                        {payment.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {['staff', 'manager'].includes(user.role) && (
              <section className="mb-8 rounded-xl bg-white p-6 shadow-sm">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-slate-800">Recently Issued Invoices</h3>
                    <p className="text-sm text-slate-500">Verified balances and customer payments awaiting verification.</p>
                  </div>
                  <button onClick={() => navigate('/invoices')} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white">
                    View invoices
                  </button>
                </div>
                {staffInvoices.length === 0 ? (
                  <p className="text-sm text-slate-500">No invoices have been issued yet.</p>
                ) : (
                  <div className="space-y-2">
                    {staffInvoices.slice(0, 5).map(invoice => (
                      <article key={invoice._id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-100 p-3">
                        <div>
                          <p className="font-semibold text-slate-800">
                            {invoice.invoiceNumber} · {invoice.customerId?.name || 'Customer'}
                          </p>
                          <p className="text-sm text-slate-500">
                            Total {formatCurrency(invoice.total)} · Verified balance {formatCurrency(invoice.balance)}
                            {' · '}Pending verification {formatCurrency(getPendingPaymentAmount(invoice._id))}
                            {' · '}Balance after pending {formatCurrency(Math.max(
                              0,
                              Number(invoice.balance?.$numberDecimal ?? invoice.balance ?? 0) -
                                getPendingPaymentAmount(invoice._id)
                            ))}
                            {' · '}Due {invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString() : 'Not set'}
                          </p>
                        </div>
                        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold capitalize text-blue-700">
                          {(invoice.paymentStatus || invoice.status).replace(/_/g, ' ')}
                        </span>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {['admin', 'staff'].includes(user.role) && <section className="mb-8 rounded-xl bg-white p-6 shadow-sm">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-800">Customer Service Requests</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    {serviceRequests.filter(request => request.status === 'submitted').length} new requests · {serviceRequests.length} total
                  </p>
                </div>
                <button onClick={() => navigate('/requests')} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white">
                  Open request queue
                </button>
              </div>
              {serviceRequests.length === 0 ? (
                <p className="text-sm text-slate-500">No service requests have been submitted yet.</p>
              ) : (
                <div className="space-y-2">
                  {serviceRequests.slice(0, 5).map(request => (
                    <div key={request._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 p-3">
                      <div>
                        <p className="font-semibold text-slate-800">{request.requestNumber} · {request.serviceName}</p>
                        <p className="text-sm text-slate-500">
                          {request.customerId?.name || 'Customer'} · {request.customerId?.email || 'No email'}
                          {request.customerId?.phone ? ` · ${request.customerId.phone}` : ''} · Qty {request.quantity}
                        </p>
                        <p className="text-sm text-slate-500">
                          Required {request.requiredDate ? new Date(request.requiredDate).toLocaleDateString() : 'Not specified'} · Priority {request.priority}
                          {request.preferredBudget != null ? ` · Budget ${formatCurrency(request.preferredBudget)}` : ''}
                          {request.referenceFiles?.length ? ` · ${request.referenceFiles.length} reference file(s)` : ''}
                        </p>
                        <p className="mt-1 max-w-3xl whitespace-pre-wrap text-sm text-slate-600">{request.description}</p>
                        {request.detailedRequirements && <p className="mt-1 max-w-3xl whitespace-pre-wrap text-sm text-slate-500">Requirements: {request.detailedRequirements}</p>}
                        {request.additionalNotes && <p className="mt-1 max-w-3xl whitespace-pre-wrap text-sm text-slate-500">Notes: {request.additionalNotes}</p>}
                      </div>
                      <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold capitalize text-blue-700">
                        {request.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>}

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
    </div>
  )
}

export default Dashboard
