
import { useEffect, useState } from 'react'
import API from '../services/api'

function Payments() {
  const [payments, setPayments] = useState([])
  const [invoices, setInvoices] = useState([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [form, setForm] = useState({
    invoiceId: '',
    amount: '',
    paymentMethod: 'cash',
    transactionReference: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    notes: ''
  })

  const money = (value) => {
    const amount = Number(
      value?.$numberDecimal ?? value ?? 0
    )
    return `LKR ${amount.toLocaleString('en-LK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`
  }

  const getBalance = (invoice) => {
    const total = Number(invoice.total?.$numberDecimal ?? invoice.total ?? 0)
    const paid = Number(invoice.paidAmount?.$numberDecimal ?? invoice.paidAmount ?? 0)
    return Math.max(0, total - paid)
  }

  const fetchData = async () => {
    try {
      setLoading(true)
      setError('')

      const [paymentResponse, invoiceResponse] = await Promise.all([
        API.get('/payments'),
        API.get('/invoices')
      ])

      setPayments(paymentResponse.data.payments || [])

      const availableInvoices = (invoiceResponse.data.invoices || []).filter(
        (invoice) =>
          ['issued', 'partially_paid', 'overdue'].includes(invoice.status) &&
          getBalance(invoice) > 0
      )

      setInvoices(availableInvoices)
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load payment data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  const selectedInvoice = invoices.find(
    (invoice) => invoice._id === form.invoiceId
  )

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((previous) => ({
      ...previous,
      [name]: value
    }))
    setError('')
    setSuccess('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    setError('')
    setSuccess('')

    if (!form.invoiceId) {
      setError('Please select an invoice')
      return
    }

    const amount = Number(form.amount)
    const balance = getBalance(selectedInvoice)

    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid payment amount')
      return
    }

    if (amount > balance) {
      setError('Payment amount cannot exceed invoice balance')
      return
    }

    try {
      setSubmitting(true)

      const response = await API.post('/payments', {
        invoiceId: form.invoiceId,
        amount,
        paymentMethod: form.paymentMethod,
        transactionReference: form.transactionReference,
        paymentDate: form.paymentDate,
        notes: form.notes
      })

      setSuccess(response.data.message || 'Payment recorded successfully')

      setForm({
        invoiceId: '',
        amount: '',
        paymentMethod: 'cash',
        transactionReference: '',
        paymentDate: new Date().toISOString().slice(0, 10),
        notes: ''
      })

      await fetchData()
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to record payment')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100">
        <p className="text-lg font-medium text-slate-600">
          Loading payments...
        </p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-100 p-6 md:p-10">
      <div className="mx-auto max-w-7xl">

        <header className="mb-8">
          <h1 className="text-3xl font-bold text-slate-800">
            Payment Management
          </h1>
          <p className="mt-2 text-slate-500">
            Record and manage customer payments.
          </p>
        </header>

        {error && (
          <div className="mb-5 rounded-lg bg-red-100 p-4 text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-lg bg-green-100 p-4 text-green-700">
            {success}
          </div>
        )}

        <section className="mb-8 rounded-xl bg-white p-6 shadow-sm">
          <h2 className="mb-6 text-xl font-bold text-slate-800">
            Record New Payment
          </h2>

          <form onSubmit={handleSubmit} className="space-y-5">

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Select Invoice *
              </label>

              <select
                name="invoiceId"
                value={form.invoiceId}
                onChange={handleChange}
                required
                className="w-full rounded-lg border border-slate-300 p-3 outline-none focus:border-blue-500"
              >
                <option value="">Choose an invoice</option>

                {invoices.map((invoice) => (
                  <option key={invoice._id} value={invoice._id}>
                    {invoice.invoiceNumber} - {invoice.customerId?.name || 'Customer'} - Balance: {money(getBalance(invoice))}
                  </option>
                ))}
              </select>

              {invoices.length === 0 && (
                <p className="mt-2 text-sm text-amber-600">
                  No invoices with outstanding balances are available.
                </p>
              )}
            </div>

            {selectedInvoice && (
              <div className="rounded-lg bg-blue-50 p-4">
                <p className="text-sm text-slate-600">
                  Invoice: <strong>{selectedInvoice.invoiceNumber}</strong>
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  Customer: <strong>{selectedInvoice.customerId?.name || 'Customer'}</strong>
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  Outstanding Balance:
                </p>
                <p className="text-xl font-bold text-blue-700">
                  {money(getBalance(selectedInvoice))}
                </p>
              </div>
            )}

            <div className="grid gap-5 md:grid-cols-2">

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Payment Amount (LKR) *
                </label>
                <input
                  type="number"
                  name="amount"
                  value={form.amount}
                  onChange={handleChange}
                  min="0.01"
                  step="0.01"
                  max={selectedInvoice ? getBalance(selectedInvoice) : undefined}
                  required
                  placeholder="Enter payment amount"
                  className="w-full rounded-lg border border-slate-300 p-3 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Payment Method *
                </label>
                <select
                  name="paymentMethod"
                  value={form.paymentMethod}
                  onChange={handleChange}
                  required
                  className="w-full rounded-lg border border-slate-300 p-3 outline-none focus:border-blue-500"
                >
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="card">Card</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Transaction Reference
                </label>
                <input
                  type="text"
                  name="transactionReference"
                  value={form.transactionReference}
                  onChange={handleChange}
                  placeholder="e.g. TXN-003"
                  className="w-full rounded-lg border border-slate-300 p-3 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Payment Date *
                </label>
                <input
                  type="date"
                  name="paymentDate"
                  value={form.paymentDate}
                  onChange={handleChange}
                  max={new Date().toISOString().slice(0, 10)}
                  required
                  className="w-full rounded-lg border border-slate-300 p-3 outline-none focus:border-blue-500"
                />
              </div>

            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Notes
              </label>
              <textarea
                name="notes"
                value={form.notes}
                onChange={handleChange}
                rows="3"
                placeholder="Additional payment details..."
                className="w-full rounded-lg border border-slate-300 p-3 outline-none focus:border-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || invoices.length === 0}
              className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? 'Recording Payment...' : 'Record Payment'}
            </button>

          </form>
        </section>

        <section className="rounded-xl bg-white p-6 shadow-sm">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-slate-800">
              Payment History ({payments.length})
            </h2>

            <button
              onClick={fetchData}
              className="rounded-lg bg-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-300"
            >
              Refresh
            </button>
          </div>

          {payments.length === 0 ? (
            <p className="py-8 text-center text-slate-500">
              No payments recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead>
                  <tr className="border-b bg-slate-50 text-slate-600">
                    <th className="p-3">Invoice No.</th>
                    <th className="p-3">Customer</th>
                    <th className="p-3">Amount</th>
                    <th className="p-3">Method</th>
                    <th className="p-3">Reference</th>
                    <th className="p-3">Payment Date</th>
                    <th className="p-3">Recorded By</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>

                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment._id} className="border-b hover:bg-slate-50">
                      <td className="p-3 font-semibold">
                        {payment.invoiceId?.invoiceNumber || 'N/A'}
                      </td>
                      <td className="p-3">
                        {payment.customerId?.name || 'N/A'}
                      </td>
                      <td className="p-3 font-semibold">
                        {money(payment.amount)}
                      </td>
                      <td className="p-3">
                        {payment.paymentMethod?.replace('_', ' ')}
                      </td>
                      <td className="p-3">
                        {payment.transactionReference || '-'}
                      </td>
                      <td className="p-3">
                        {payment.paymentDate
                          ? new Date(payment.paymentDate).toLocaleDateString()
                          : '-'}
                      </td>
                      <td className="p-3">
                        {payment.recordedBy?.name || 'N/A'}
                      </td>
                      <td className="p-3">
                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          payment.status === 'completed'
                            ? 'bg-green-100 text-green-700'
                            : 'bg-red-100 text-red-700'
                        }`}>
                          {payment.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

      </div>
    </div>
  )
}

export default Payments
