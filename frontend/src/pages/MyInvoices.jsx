
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import API from '../services/api'
import {
  getAvailablePaymentAmount,
  hasPartialPayment,
  isServiceCompleted
} from '../utils/invoicePayments'

function MyInvoices() {
  const [invoices, setInvoices] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const fetchMyInvoices = async () => {
      try {
        const response = await API.get('/invoices')
        setInvoices(response.data.invoices || [])
      } catch (err) {
        setError(
          err.response?.data?.message ||
          'Failed to load your invoices'
        )
      } finally {
        setLoading(false)
      }
    }

    fetchMyInvoices()
    const refreshTimer = window.setInterval(fetchMyInvoices, 15000)
    return () => window.clearInterval(refreshTimer)
  }, [])

  const formatAmount = (amount) => {
    return Number(amount?.$numberDecimal ?? amount ?? 0)
      .toLocaleString('en-LK', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })
  }

  const formatStatus = (status) => {
    return status
      ? status.replace(/_/g, ' ').replace(/\b\w/g, char => char.toUpperCase())
      : 'Unknown'
  }

  const getStatusStyle = (status) => {
    const styles = {
      draft: 'bg-gray-100 text-gray-700',
      issued: 'bg-blue-100 text-blue-700',
      unpaid: 'bg-blue-100 text-blue-700',
      partially_paid: 'bg-orange-100 text-orange-700',
      paid: 'bg-green-100 text-green-700',
      overdue: 'bg-red-100 text-red-700',
      cancelled: 'bg-gray-100 text-gray-700'
    }

    return styles[status] || 'bg-gray-100 text-gray-700'
  }

  const downloadPdf = async (invoice) => {
    try {
      const response = await API.get(`/invoices/${invoice._id}/pdf`, { responseType: 'blob' })
      const url = window.URL.createObjectURL(response.data)
      const link = document.createElement('a')
      link.href = url
      link.download = `${invoice.invoiceNumber}.pdf`
      link.click()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to download invoice PDF')
    }
  }

  if (loading) {
    return (
      <div className="p-6 text-center text-gray-600">
        Loading your invoices...
      </div>
    )
  }

  return (
    <div className="p-6">
      <header className="page-heading customer-invoice-heading">
        <div>
          <p className="page-eyebrow">Billing</p>
          <h1>My Invoices</h1>
          <p>View your invoices and payment details.</p>
        </div>
      </header>

      {error && (
        <div className="mb-4 rounded-lg bg-red-100 p-4 text-red-700">
          {error}
        </div>
      )}

      {!error && invoices.length === 0 ? (
        <div className="rounded-xl bg-white p-8 text-center shadow">
          <h2 className="text-lg font-semibold text-gray-700">
            No Invoices Found
          </h2>

          <p className="mt-2 text-gray-500">
            You do not have any invoices yet.
          </p>
        </div>
      ) : (
        !error && (
          <div className="customer-invoice-list">
            {invoices.map(invoice => (
              <article className="customer-invoice-card" key={invoice._id}>
                <header className="customer-invoice-card-header">
                  <div>
                    <span className="invoice-card-label">Invoice</span>
                    <h2>{invoice.invoiceNumber}</h2>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${getStatusStyle(invoice.paymentStatus || invoice.status)}`}>
                    {formatStatus(invoice.paymentStatus || invoice.status)}
                  </span>
                </header>
                <dl className="customer-invoice-details">
                  <div>
                    <dt>Total amount</dt>
                    <dd>LKR {formatAmount(invoice.total)}</dd>
                  </div>
                  <div>
                    <dt>Paid amount</dt>
                    <dd className="invoice-paid-value">LKR {formatAmount(invoice.paidAmount)}</dd>
                  </div>
                  <div>
                    <dt>Outstanding balance</dt>
                    <dd className="invoice-balance-value">LKR {formatAmount(invoice.balance)}</dd>
                  </div>
                  <div>
                    <dt>Invoice date</dt>
                    <dd>{new Date(invoice.invoiceDate || invoice.createdAt).toLocaleDateString()}</dd>
                  </div>
                  <div>
                    <dt>Due date</dt>
                    <dd>{new Date(invoice.dueDate).toLocaleDateString()}</dd>
                  </div>
                  <div className="invoice-payment-details">
                    <dt>Payment details</dt>
                    <dd>{invoice.paymentDetails || 'Contact the office for payment instructions.'}</dd>
                  </div>
                </dl>
                <div className="customer-invoice-actions">
                  {invoice.status !== 'draft' && (
                    <button type="button" className="qi-button qi-button-secondary" onClick={() => downloadPdf(invoice)}>
                      Download PDF
                    </button>
                  )}
                  {['issued', 'partially_paid', 'overdue'].includes(invoice.status) &&
                    Number(invoice.balance?.$numberDecimal ?? invoice.balance ?? 0) > 0 && (
                      hasPartialPayment(invoice) ? (
                        <div className="customer-invoice-action-group">
                          <Link
                            to={`/payments?invoiceId=${invoice._id}&payRemaining=true`}
                            className="qi-button qi-button-primary"
                          >
                            Pay remaining balance
                          </Link>
                          {(!isServiceCompleted(invoice) || getAvailablePaymentAmount(invoice) <= 0) && (
                            <p className="customer-invoice-action-note">
                              {isServiceCompleted(invoice)
                                ? 'Payment pending verification'
                                : 'Available after service completion'}
                            </p>
                          )}
                        </div>
                      ) : (
                        <Link to={`/payments?invoiceId=${invoice._id}`} className="qi-button qi-button-primary">
                          {getAvailablePaymentAmount(invoice) > 0 ? 'Make payment' : 'View payment status'}
                        </Link>
                      )
                    )}
                </div>
              </article>
            ))}
          </div>
        )
      )}
    </div>
  )
}

export default MyInvoices
