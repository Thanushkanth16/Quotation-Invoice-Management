
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import API from '../services/api'
import { isValidMoney } from '../utils/financialValidation'
import {
  getAvailableBalance,
  getAvailablePaymentAmount,
  getBalance,
  getHalfPaymentAmount,
  hasPartialPayment,
  isServiceCompleted
} from '../utils/invoicePayments'

function Payments() {
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
  const [searchParams] = useSearchParams()
  const remainingInvoiceId = searchParams.get('invoiceId') || ''
  const payRemainingRequested = searchParams.get('payRemaining') === 'true'
  const remainingPrefillApplied = useRef(false)
  const [payments, setPayments] = useState([])
  const [invoices, setInvoices] = useState([])
  const [invoiceBalances, setInvoiceBalances] = useState([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [receipt, setReceipt] = useState(null)

  const [form, setForm] = useState({
    invoiceId: searchParams.get('invoiceId') || '',
    amount: '',
    fullUpfrontPayment: false,
    paymentMethod: currentUser.role === 'customer' ? 'bank_transfer' : 'cash',
    paymentDate: new Date().toISOString().slice(0, 10),
    notes: '',
    billingAddress: '',
    city: '',
    phone: ''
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

  const downloadEvidence = async (payment) => {
    try {
      const response = await API.get(`/payments/${payment._id}/receipt`, { responseType: 'blob' })
      const url = window.URL.createObjectURL(response.data)
      const link = document.createElement('a')
      link.href = url
      link.download = payment.receipt?.fileName || `payment-evidence-${payment._id}`
      link.click()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to download payment evidence')
    }
  }

  const fetchData = async () => {
    try {
      setError('')

      const [paymentResponse, invoiceResponse] = await Promise.all([
        API.get('/payments'),
        API.get('/invoices')
      ])

      setPayments(paymentResponse.data.payments || [])

      const allInvoices = (invoiceResponse.data.invoices || []).filter(invoice =>
        ['issued', 'partially_paid', 'paid', 'overdue'].includes(invoice.status)
      )

      setInvoiceBalances(allInvoices)
      setInvoices(allInvoices.filter(invoice =>
        ['issued', 'partially_paid', 'overdue'].includes(invoice.status) &&
        getAvailablePaymentAmount(invoice) > 0
      ))
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load payment data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    const loadPaymentData = async () => {
      try {
        const [paymentResponse, invoiceResponse] = await Promise.all([
          API.get('/payments'),
          API.get('/invoices')
        ])
        if (!active) return
        setPayments(paymentResponse.data.payments || [])
        const allInvoices = (invoiceResponse.data.invoices || []).filter(invoice =>
          ['issued', 'partially_paid', 'paid', 'overdue'].includes(invoice.status)
        )
        const availableInvoices = allInvoices.filter(invoice =>
          ['issued', 'partially_paid', 'overdue'].includes(invoice.status) &&
          getAvailablePaymentAmount(invoice) > 0
        )
        setInvoiceBalances(allInvoices)
        setInvoices(availableInvoices)
        if (payRemainingRequested && remainingInvoiceId && !remainingPrefillApplied.current) {
          const invoice = allInvoices.find(item => item._id === remainingInvoiceId)
          if (invoice) {
            remainingPrefillApplied.current = true
            if (!isServiceCompleted(invoice)) {
              setError('The remaining balance becomes payable after the service request is marked completed.')
              return
            }
            const amount = getAvailablePaymentAmount(invoice)
            if (amount <= 0) {
              setError('There is no additional balance available while a payment is pending verification.')
              return
            }
            setForm(previous => ({
              ...previous,
              invoiceId: invoice._id,
              amount: amount.toFixed(2),
              fullUpfrontPayment: false
            }))
            setError('')
            setSuccess(
              `Remaining balance ${money(amount)} loaded for invoice ${invoice.invoiceNumber}. Select a payment method and submit to continue.`
            )
          }
        }
      } catch (err) {
        if (active) setError(err.response?.data?.message || 'Unable to load payment data')
      } finally {
        if (active) setLoading(false)
      }
    }
    loadPaymentData()
    const refreshTimer = window.setInterval(loadPaymentData, 15000)
    return () => {
      active = false
      window.clearInterval(refreshTimer)
    }
  }, [payRemainingRequested, remainingInvoiceId])

  const selectedInvoice = invoices.find(
    (invoice) => invoice._id === form.invoiceId
  )
  const pendingAmountsByInvoice = payments.reduce((amounts, payment) => {
    if (['pending', 'verifying'].includes(payment.status) && payment.invoiceId) {
      const invoiceId = String(payment.invoiceId._id || payment.invoiceId)
      const amount = Number(payment.amount?.$numberDecimal ?? payment.amount ?? 0)
      amounts.set(invoiceId, (amounts.get(invoiceId) || 0) + amount)
    }
    return amounts
  }, new Map())

  const paymentMetrics = [
    { label: 'Payment records', value: payments.length },
    { label: 'Awaiting verification', value: payments.filter(payment => ['pending', 'verifying'].includes(payment.status)).length },
    {
      label: 'Verified payments',
      value: payments.filter(payment => ['verified', 'completed'].includes(payment.status)).length
    },
    {
      label: 'Verified amount',
      value: money(payments
        .filter(payment => ['verified', 'completed'].includes(payment.status))
        .reduce((sum, payment) => sum + Number(payment.amount?.$numberDecimal ?? payment.amount ?? 0), 0))
    }
  ]

  const handleChange = (e) => {
    const { name, value } = e.target
    if (name === 'invoiceId') {
      const invoice = invoices.find(item => item._id === value)
      const completedAmount = invoice && isServiceCompleted(invoice)
        ? getAvailablePaymentAmount(invoice).toFixed(2)
        : ''
      setForm(previous => ({
        ...previous,
        invoiceId: value,
        amount: completedAmount,
        fullUpfrontPayment: false
      }))
      setError('')
      setSuccess('')
      return
    }

    setForm((previous) => ({
      ...previous,
      [name]: value,
      ...(name === 'amount' ? { fullUpfrontPayment: false } : {})
    }))
    setError('')
    setSuccess('')
  }

  const choosePaymentAmount = (amount, fullUpfrontPayment = false) => {
    setForm(previous => ({
      ...previous,
      amount: amount.toFixed(2),
      fullUpfrontPayment
    }))
    setError('')
    setSuccess('')
  }

  const selectRemainingBalance = (invoice) => {
    if (!isServiceCompleted(invoice)) {
      setError('The remaining balance becomes payable after the service request is marked completed.')
      setSuccess('')
      return
    }

    const amount = getAvailablePaymentAmount(invoice)
    if (amount <= 0) {
      setError('There is no additional balance available while a payment is pending verification.')
      setSuccess('')
      return
    }

    setForm(previous => ({
      ...previous,
      invoiceId: invoice._id,
      amount: amount.toFixed(2),
      fullUpfrontPayment: false
    }))
    setError('')
    setSuccess(
      `Remaining balance ${money(amount)} loaded for invoice ${invoice.invoiceNumber}. Select a payment method and submit to continue.`
    )
    document.getElementById('record-payment-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const handleReceiptChange = (event) => {
    const file = event.target.files?.[0] || null
    const allowedTypes = new Set(['application/pdf', 'image/jpeg', 'image/png'])
    if (file && (!allowedTypes.has(file.type) || file.size > 5 * 1024 * 1024)) {
      setReceipt(null)
      setError('Receipt must be a PDF, JPG or PNG file no larger than 5 MB')
      event.target.value = ''
      return
    }
    setReceipt(file)
    setError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    setError('')
    setSuccess('')

    if (!form.invoiceId) {
      setError('Please select an invoice')
      return
    }
    if (!selectedInvoice) {
      setError('Select a valid invoice with an outstanding balance')
      return
    }

    if (!isValidMoney(form.amount, false)) {
      setError('Payment must be a positive amount with no more than two decimal places')
      return
    }
    const amount = Number(form.amount)
    const balance = form.fullUpfrontPayment
      ? getAvailableBalance(selectedInvoice)
      : getAvailablePaymentAmount(selectedInvoice)

    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid payment amount')
      return
    }

    if (amount > balance) {
      setError(form.fullUpfrontPayment || isServiceCompleted(selectedInvoice)
        ? 'Payment amount cannot exceed the available invoice balance'
        : 'Before the service is completed, payments are limited to the remaining amount of the first 50%')
      return
    }
    if (currentUser.role === 'customer' &&
        isServiceCompleted(selectedInvoice) &&
        Math.round(amount * 100) !== Math.round(balance * 100)) {
      setError('After the service is completed, please pay the full available remaining balance.')
      return
    }
    if (currentUser.role === 'customer' && form.paymentMethod === 'card') {
      if (!form.billingAddress.trim() || form.billingAddress.trim().length > 200 ||
          !form.city.trim() || form.city.trim().length > 100) {
        setError('Billing address and city are required for card checkout')
        return
      }
      if (!/^(?=.*\d)[+0-9()\-\s]{7,30}$/.test(form.phone.trim())) {
        setError('Enter a valid phone number for card checkout')
        return
      }
    }

    try {
      setSubmitting(true)

      if (currentUser.role === 'customer' &&
          form.paymentMethod === 'bank_transfer' &&
          !receipt) {
        setError('Bank transfers require a receipt file')
        return
      }

      if (currentUser.role === 'customer' && form.paymentMethod === 'card') {
        const response = await API.post('/payments/payhere/checkout', {
          invoiceId: form.invoiceId,
          amount,
          fullUpfrontPayment: form.fullUpfrontPayment,
          billingAddress: form.billingAddress.trim(),
          city: form.city.trim(),
          phone: form.phone.trim()
        })
        const checkoutForm = document.createElement('form')
        checkoutForm.method = 'POST'
        checkoutForm.action = response.data.checkoutUrl
        Object.entries(response.data.fields).forEach(([name, value]) => {
          const input = document.createElement('input')
          input.type = 'hidden'
          input.name = name
          input.value = String(value)
          checkoutForm.appendChild(input)
        })
        document.body.appendChild(checkoutForm)
        checkoutForm.submit()
        return
      }

      const payload = new FormData()
      payload.append('invoiceId', form.invoiceId)
      payload.append('customerId', selectedInvoice?.customerId?._id || selectedInvoice?.customerId || '')
      payload.append('amount', String(amount))
      payload.append('fullUpfrontPayment', String(form.fullUpfrontPayment))
      payload.append('paymentMethod', form.paymentMethod)
      payload.append('paymentDate', form.paymentDate)
      payload.append('notes', form.notes)
      if (receipt) payload.append('receipt', receipt)
      const response = await API.post('/payments', payload)

      setSuccess(response.data.message || 'Payment recorded successfully')

      setForm({
        invoiceId: '',
        amount: '',
        fullUpfrontPayment: false,
        paymentMethod: currentUser.role === 'customer' ? 'bank_transfer' : 'cash',
        paymentDate: new Date().toISOString().slice(0, 10),
        notes: '',
        billingAddress: '',
        city: '',
        phone: ''
      })
      setReceipt(null)

      await fetchData()
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to record payment')
    } finally {
      setSubmitting(false)
    }

  }

  const handlePaymentAction = async (paymentId, action) => {
    try {
      setError('')
      setSuccess('')
      const reason = action === 'reject'
        ? window.prompt('Enter rejection reason:')?.trim()
        : ''
      if (action === 'reject' && !reason) {
        setError('A payment rejection reason is required')
        return
      }
      const notes = action === 'verify'
        ? window.prompt('Verification notes (optional):') || ''
        : ''
      await API.patch(`/payments/${paymentId}/${action}`, {
        ...(reason ? { reason } : {}),
        ...(notes ? { notes } : {})
      })
      setSuccess(`Payment ${action === 'verify' ? 'verified' : 'rejected'} successfully`)
      await fetchData()
    } catch (err) {
      setError(err.response?.data?.message || `Failed to ${action} payment`)
    }
  }

  const downloadReceipt = async (payment) => {
    try {
      const response = await API.get(`/payments/${payment._id}/receipt.pdf`, { responseType: 'blob' })
      const url = window.URL.createObjectURL(response.data)
      const link = document.createElement('a')
      link.href = url
      link.download = `payment-${payment._id}.pdf`
      link.click()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to download payment receipt')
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

        <section className="dashboard-metrics page-metrics" aria-label="Payment summary">
          {paymentMetrics.map(metric => (
            <article key={metric.label} className="metric-card page-metric">
              <span className="page-metric-label">{metric.label}</span>
              <strong className="page-metric-value">{metric.value}</strong>
            </article>
          ))}
        </section>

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

        {currentUser.role === 'customer' && (
        <section id="record-payment-form" className="mb-8 rounded-xl bg-white p-6 shadow-sm">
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
                    {invoice.invoiceNumber} - {invoice.customerId?.name || 'Customer'} - Payable now: {money(getAvailablePaymentAmount(invoice))}
                  </option>
                ))}
              </select>

              {invoices.length === 0 && (
                <p className="mt-2 text-sm text-amber-600">
                  No payment is currently available. Pending submissions and balances held until service completion are shown below.
                </p>
              )}
            </div>

            {selectedInvoice && (
              <div className="rounded-lg bg-blue-50 p-4">
                <p className="text-sm text-slate-600">
                  Invoice: <strong>{selectedInvoice.invoiceNumber}</strong>
                </p>
                {selectedInvoice.quotationId?.serviceRequestId && (
                  <p className="mt-1 text-sm text-slate-600">
                    Service request: <strong>{selectedInvoice.quotationId.serviceRequestId.requestNumber}</strong>
                    {' · '}{selectedInvoice.quotationId.serviceRequestId.serviceName}
                  </p>
                )}
                <p className="mt-1 text-sm text-slate-600">
                  Customer: <strong>{selectedInvoice.customerId?.name || 'Customer'}</strong>
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  Total invoice: <strong>{money(selectedInvoice.total)}</strong>
                  {' · '}Verified paid: <strong>{money(selectedInvoice.paidAmount)}</strong>
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  Remaining verified balance: <strong>{money(getBalance(selectedInvoice))}</strong>
                </p>
                {getBalance(selectedInvoice) > getAvailableBalance(selectedInvoice) && (
                  <p className="mt-1 text-sm text-amber-700">
                    {money(getBalance(selectedInvoice) - getAvailableBalance(selectedInvoice))} is pending verification.
                    Pending payments do not reduce the balance until staff verifies them.
                  </p>
                )}
                {isServiceCompleted(selectedInvoice) ? (
                  <p className="mt-2 text-sm text-blue-700">
                    The service is complete. Pay the full available remaining balance to settle this invoice.
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-amber-700">
                    Choose to pay 50% now or the full invoice total upfront. Any remaining balance after a 50% payment is payable when the service request is completed.
                  </p>
                )}
              </div>
            )}

            <div className="grid gap-5 md:grid-cols-2">

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Payment Amount (LKR) *
                </label>
                {selectedInvoice && (
                  <div className="mb-3 flex flex-wrap gap-2">
                    {(isServiceCompleted(selectedInvoice)
                      ? [{
                        label: 'Pay full remaining balance',
                        amount: getAvailablePaymentAmount(selectedInvoice),
                        fullUpfrontPayment: false
                      }]
                      : [
                      {
                        label: 'Pay 50% upfront',
                        amount: getHalfPaymentAmount(selectedInvoice),
                        fullUpfrontPayment: false
                      },
                      {
                        label: 'Pay 100% upfront',
                        amount: getAvailableBalance(selectedInvoice),
                        fullUpfrontPayment: true
                      }
                    ]).map(choice => (
                      <button
                        key={choice.label}
                        type="button"
                        disabled={choice.amount <= 0}
                        onClick={() => choosePaymentAmount(choice.amount, choice.fullUpfrontPayment)}
                        className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {choice.label} · {money(choice.amount)}
                      </button>
                    ))}
                  </div>
                )}
                <input
                  type="number"
                  name="amount"
                  value={form.amount}
                  onChange={handleChange}
                  readOnly={currentUser.role === 'customer' &&
                    selectedInvoice && isServiceCompleted(selectedInvoice)}
                  min="0.01"
                  step="0.01"
                  max={selectedInvoice
                    ? form.fullUpfrontPayment
                      ? getAvailableBalance(selectedInvoice)
                      : getAvailablePaymentAmount(selectedInvoice)
                    : undefined}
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
                  {currentUser.role === 'staff' && <option value="cash">Cash</option>}
                  <option value="bank_transfer">Bank Transfer</option>
                  {currentUser.role === 'customer' && <option value="card">Card Payment (PayHere)</option>}
                </select>
              </div>

              {form.paymentMethod === 'bank_transfer' && (
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Bank Transfer Receipt {currentUser.role === 'customer' ? '*' : ''}
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    required={currentUser.role === 'customer'}
                    onChange={handleReceiptChange}
                    className="w-full rounded-lg border border-slate-300 p-3"
                  />
                  <p className="mt-1 text-xs text-slate-500">PDF, JPG or PNG up to 5 MB.</p>
                </div>
              )}

              {currentUser.role === 'customer' && form.paymentMethod === 'card' && (
                <>
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                      Billing Address *
                    </label>
                    <input
                      name="billingAddress"
                      value={form.billingAddress}
                      onChange={handleChange}
                      required
                      maxLength="200"
                      className="w-full rounded-lg border border-slate-300 p-3"
                    />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                      City *
                    </label>
                    <input
                      name="city"
                      value={form.city}
                      onChange={handleChange}
                      required
                      maxLength="100"
                      className="w-full rounded-lg border border-slate-300 p-3"
                    />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                      Phone *
                    </label>
                    <input
                      name="phone"
                      type="tel"
                      value={form.phone}
                      onChange={handleChange}
                      required
                      maxLength="30"
                      pattern="(?=.*[0-9])[+0-9()\\s-]{7,30}"
                      className="w-full rounded-lg border border-slate-300 p-3"
                    />
                  </div>
                  <p className="text-sm text-slate-600">
                    PayHere securely collects your card details on its hosted checkout page. This app never stores card numbers or security codes.
                  </p>
                </>
              )}

              {!(currentUser.role === 'customer' && form.paymentMethod === 'card') && <div>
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
              </div>}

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
                maxLength="1000"
                placeholder="Additional payment details..."
                className="w-full rounded-lg border border-slate-300 p-3 outline-none focus:border-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || invoices.length === 0}
              className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting
                ? (form.paymentMethod === 'card' ? 'Redirecting to PayHere...' : 'Recording Payment...')
                : (form.paymentMethod === 'card' ? 'Continue to PayHere' : 'Record Payment')}
            </button>

          </form>
        </section>
        )}

        <section className="mb-8 rounded-xl bg-white p-6 shadow-sm">
          <h2 className="mb-2 text-xl font-bold text-slate-800">Invoice balances</h2>
          <p className="mb-5 text-sm text-slate-500">
            Verified payments reduce the balance. Pending and rejected submissions do not.
          </p>
          {invoiceBalances.length === 0 ? (
            <p className="py-6 text-center text-slate-500">No issued invoices are available.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className={`invoice-balance-table w-full text-left text-sm ${
                currentUser.role === 'customer' ? 'is-customer' : 'min-w-[1400px]'
              }`}>
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-3">Invoice</th>
                    <th className="p-3">Service request</th>
                    {currentUser.role !== 'customer' && <th className="p-3">Customer</th>}
                    <th className="p-3">Total invoice</th>
                    <th className="p-3">Verified paid</th>
                    <th className="p-3">Remaining balance</th>
                    <th className="p-3">Pending verification</th>
                    <th className="p-3 invoice-balance-service-status">Service status</th>
                    <th className="p-3 invoice-balance-payment-status">Payment status</th>
                    {currentUser.role === 'customer' && <th className="p-3 invoice-balance-action">Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {invoiceBalances.map(invoice => {
                    const pendingAmount = pendingAmountsByInvoice.get(String(invoice._id)) || 0
                    const paymentStatus = invoice.paymentStatus || invoice.status
                    return (
                      <tr key={invoice._id} className="border-b border-slate-100">
                        <td className="p-3 font-semibold" data-label="Invoice number">{invoice.invoiceNumber}</td>
                        <td className="p-3" data-label="Service request">
                          {invoice.quotationId?.serviceRequestId?.requestNumber || '-'}
                          {invoice.quotationId?.serviceRequestId?.serviceName && (
                            <span className="mt-1 block text-xs text-slate-500">
                              {invoice.quotationId.serviceRequestId.serviceName}
                            </span>
                          )}
                        </td>
                        {currentUser.role !== 'customer' && (
                          <td className="p-3">{invoice.customerId?.name || 'Unknown'}</td>
                        )}
                        <td className="p-3" data-label="Total invoice">
                          <span className="invoice-balance-amount-value">{money(invoice.total)}</span>
                        </td>
                        <td className="p-3" data-label="Verified paid">
                          <span className="invoice-balance-amount-value">{money(invoice.paidAmount)}</span>
                        </td>
                        <td className="p-3 font-semibold" data-label="Remaining balance">
                          <span className="invoice-balance-amount-value">{money(invoice.balance)}</span>
                        </td>
                        <td className="p-3" data-label="Pending verification">
                          <span className="invoice-balance-amount-value">{money(pendingAmount)}</span>
                          {pendingAmount > 0 && (
                            <span className="mt-1 block text-xs text-amber-700">Awaiting staff verification</span>
                          )}
                        </td>
                        <td className="p-3 invoice-balance-service-status" data-label="Service status">
                          {invoice.quotationId?.serviceRequestId?.status
                            ?.replace(/_/g, ' ')
                            .replace(/\b\w/g, letter => letter.toUpperCase()) || 'Not linked'}
                          {currentUser.role !== 'customer' && !isServiceCompleted(invoice) && Number(invoice.balance?.$numberDecimal ?? invoice.balance ?? 0) > 0 && (
                            <span className="mt-1 block text-xs text-amber-700">
                              Remaining payment unlocks after completion
                            </span>
                          )}
                        </td>
                        <td className="p-3 invoice-balance-payment-status" data-label="Payment status">
                          <span className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${
                            paymentStatus === 'paid'
                              ? 'bg-green-100 text-green-700'
                              : ['partially_paid', 'overdue'].includes(paymentStatus)
                                ? 'bg-orange-100 text-orange-700'
                                : 'bg-amber-100 text-amber-700'
                          }`}>
                            {paymentStatus.replace(/_/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase())}
                          </span>
                        </td>
                        {currentUser.role === 'customer' && (
                          <td className="p-3 invoice-balance-action" data-label="Action">
                            {hasPartialPayment(invoice) ? (
                              <div className="customer-invoice-action-group">
                                <button
                                  type="button"
                                  onClick={() => selectRemainingBalance(invoice)}
                                  className="whitespace-nowrap rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                                >
                                  Pay remaining balance
                                </button>
                                {(!isServiceCompleted(invoice) || getAvailablePaymentAmount(invoice) <= 0) && (
                                  <span className="customer-invoice-action-note">
                                    {!isServiceCompleted(invoice)
                                      ? 'Available after service completion'
                                      : 'Payment pending verification'}
                                  </span>
                                )}
                              </div>
                            ) : '-'}
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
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
              <table className="w-full min-w-[1200px] text-left text-sm">
                <thead>
                  <tr className="border-b bg-slate-50 text-slate-600">
                    <th className="p-3">Invoice No.</th>
                    <th className="p-3">Service request</th>
                    <th className="p-3">Customer</th>
                    <th className="p-3">Submitted amount</th>
                    <th className="p-3">Method</th>
                    {currentUser.role !== 'customer' && <th className="p-3">Reference</th>}
                    <th className="p-3">Payment Date</th>
                    <th className="p-3">Recorded By</th>
                    <th className="p-3">Review Notes</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Receipts</th>
                    {currentUser.role === 'staff' && <th className="p-3">Actions</th>}
                  </tr>
                </thead>

                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment._id} className="border-b hover:bg-slate-50">
                      <td className="p-3 font-semibold">
                        {payment.invoiceId?.invoiceNumber || 'N/A'}
                      </td>
                      <td className="p-3">
                        {payment.invoiceId?.quotationId?.serviceRequestId?.requestNumber || '-'}
                        {payment.invoiceId?.quotationId?.serviceRequestId?.serviceName && (
                          <span className="mt-1 block text-xs text-slate-500">
                            {payment.invoiceId.quotationId.serviceRequestId.serviceName}
                          </span>
                        )}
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
                      {currentUser.role !== 'customer' && <td className="p-3">
                        {payment.transactionReference || '-'}
                      </td>}
                      <td className="p-3">
                        {payment.paymentDate
                          ? new Date(payment.paymentDate).toLocaleDateString()
                          : '-'}
                      </td>
                      <td className="p-3">
                        {payment.recordedBy?.name || 'N/A'}
                      </td>
                      <td className="p-3">
                        {payment.rejectionReason || payment.verificationNotes || payment.notes || '-'}
                      </td>
                      <td className="p-3">
                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          payment.status === 'verified'
                            ? 'bg-green-100 text-green-700'
                            : payment.status === 'rejected'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-yellow-100 text-yellow-700'
                        }`}>
                          {payment.status}
                        </span>
                        {currentUser.role === 'manager' &&
                          ['pending', 'verifying'].includes(payment.status) && (
                            <span className="mt-1 block text-xs text-slate-500">
                              Staff verification required
                            </span>
                          )}
                      </td>
                      <td className="p-3">
                        <div className="payment-receipt-actions">
                          {payment.receipt?.fileName && (
                            <button
                              onClick={() => downloadEvidence(payment)}
                              className="payment-receipt-button bg-amber-100 text-amber-800"
                            >
                              Evidence
                            </button>
                          )}
                          <button
                            onClick={() => downloadReceipt(payment)}
                            className="payment-receipt-button bg-blue-100 text-blue-700"
                          >
                            Receipt PDF
                          </button>
                        </div>
                      </td>
                      {currentUser.role === 'staff' && (
                        <td className="p-3">
                          {payment.status === 'pending' && payment.paymentGateway !== 'payhere' ? (
                            <div className="flex gap-2">
                              <button
                                onClick={() => handlePaymentAction(payment._id, 'verify')}
                                className="rounded bg-green-100 px-3 py-2 text-green-700"
                              >
                                Verify
                              </button>
                              <button
                                onClick={() => handlePaymentAction(payment._id, 'reject')}
                                className="rounded bg-red-100 px-3 py-2 text-red-700"
                              >
                                Reject
                              </button>
                            </div>
                          ) : '-'}
                        </td>
                      )}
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
