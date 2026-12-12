
import { useEffect, useState } from 'react'
import API from '../services/api'
import { isValidMoney, isValidQuantity, isValidRate } from '../utils/financialValidation'

const emptyItem = {
  description: '',
  quantity: 1,
  unitPrice: 0
}

const today = new Date().toISOString().slice(0, 10)
const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

const emptyForm = {
  customerId: '',
  quotationId: '',
  items: [{ ...emptyItem }],
  additionalCharges: 0,
  discountRate: 0,
  taxRate: 0,
  invoiceDate: today,
  paymentDetails: '',
  dueDate: ''
}

function Invoices() {
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
  const [invoices, setInvoices] = useState([])
  const [payments, setPayments] = useState([])
  const [customers, setCustomers] = useState([])
  const [quotations, setQuotations] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [issuing, setIssuing] = useState(false)
  const [issueReview, setIssueReview] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const fetchData = async () => {
    setError('')

    try {
      const [invoiceRes, customerRes, quotationRes, paymentRes] = await Promise.all([
        API.get('/invoices'),
        API.get('/customers'),
        API.get('/quotations'),
        API.get('/payments')
      ])

      setInvoices(invoiceRes.data.invoices || [])
      setPayments(paymentRes.data.payments || [])
      setCustomers(customerRes.data.customers || [])
      setQuotations(quotationRes.data.quotations || [])
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load invoice data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    const loadInvoices = async () => {
      try {
        const [invoiceRes, customerRes, quotationRes, paymentRes] = await Promise.all([
          API.get('/invoices'),
          API.get('/customers'),
          API.get('/quotations'),
          API.get('/payments')
        ])
        if (!active) return
        setInvoices(invoiceRes.data.invoices || [])
        setPayments(paymentRes.data.payments || [])
        setCustomers(customerRes.data.customers || [])
        setQuotations(quotationRes.data.quotations || [])
      } catch (err) {
        if (active) setError(err.response?.data?.message || 'Unable to load invoice data')
      } finally {
        if (active) setLoading(false)
      }
    }
    loadInvoices()
    const refreshTimer = window.setInterval(loadInvoices, 15000)
    return () => {
      active = false
      window.clearInterval(refreshTimer)
    }
  }, [])

  const formatMoney = (value) => {
    const number = Number(value?.$numberDecimal ?? value ?? 0)

    return `LKR ${number.toLocaleString('en-LK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`
  }

  const getPendingPaymentAmount = (invoiceId) => payments
    .filter(payment =>
      ['pending', 'verifying'].includes(payment.status) &&
      String(payment.invoiceId?._id || payment.invoiceId) === String(invoiceId)
    )
    .reduce((sum, payment) => sum + Number(payment.amount?.$numberDecimal ?? payment.amount ?? 0), 0)

  const formatStatus = (status) => {
    if (!status) return 'Unknown'

    return status
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (char) => char.toUpperCase())
  }

  const getStatusStyle = (status) => {
    const styles = {
      paid: 'bg-green-100 text-green-700',
      partially_paid: 'bg-orange-100 text-orange-700',
      issued: 'bg-blue-100 text-blue-700',
      draft: 'bg-slate-100 text-slate-700',
      overdue: 'bg-red-100 text-red-700',
      cancelled: 'bg-gray-100 text-gray-700'
    }

    return styles[status] || 'bg-gray-100 text-gray-700'
  }

  const subtotal = form.items.reduce((total, item) => {
    return total + Number(item.quantity || 0) * Number(item.unitPrice || 0)
  }, 0)

  const beforeDiscount = subtotal + Number(form.additionalCharges || 0)
  const discountAmount = beforeDiscount * Number(form.discountRate || 0) / 100
  const taxableAmount = beforeDiscount - discountAmount
  const taxAmount = taxableAmount * Number(form.taxRate || 0) / 100
  const total = taxableAmount + taxAmount
  const invoiceMetrics = [
    { label: 'Total invoices', value: invoices.length },
    { label: 'Overdue invoices', value: invoices.filter(invoice => invoice.status === 'overdue').length },
    {
      label: 'Total billed',
      value: formatMoney(invoices.reduce((sum, invoice) => (
        sum + Number(invoice.total?.$numberDecimal ?? invoice.total ?? 0)
      ), 0))
    },
    {
      label: 'Outstanding balance',
      value: formatMoney(invoices.reduce((sum, invoice) => (
        sum + Number(invoice.balance?.$numberDecimal ?? invoice.balance ?? 0)
      ), 0))
    }
  ]

  const handleChange = (e) => {
    const { name, value } = e.target

    setForm((prev) => ({
      ...prev,
      [name]: value
    }))
  }

  const handleItemChange = (index, field, value) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      )
    }))
  }

  const resetForm = () => {
    setForm({
      ...emptyForm,
      items: [{ ...emptyItem }]
    })
    setEditingId(null)
  }

  const handleQuotationChange = (e) => {
    const quotationId = e.target.value

    if (!quotationId) {
      setForm((prev) => ({
        ...prev,
        quotationId: '',
        customerId: '',
        items: [{ ...emptyItem }],
        additionalCharges: 0,
        discountRate: 0,
        taxRate: 0
      }))
      return
    }

    const quotation = quotations.find((q) => q._id === quotationId)

    if (!quotation) return

    setForm((prev) => ({
      ...prev,
      quotationId,
      customerId: quotation.customerId?._id || quotation.customerId || '',
      items: quotation.items.map((item) => ({
        description: item.description,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice?.$numberDecimal ?? item.unitPrice)
      })),
      additionalCharges: Number(quotation.additionalCharges?.$numberDecimal ?? quotation.additionalCharges ?? 0),
      discountRate: Number(
        quotation.discountRate?.$numberDecimal ?? quotation.discountRate ?? 0
      ),
      taxRate: Number(
        quotation.taxRate?.$numberDecimal ?? quotation.taxRate ?? 0
      )
    }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setMessage('')

    const additionalCharges = form.additionalCharges === '' ? 0 : form.additionalCharges
    const discountRate = form.discountRate === '' ? 0 : form.discountRate
    const taxRate = form.taxRate === '' ? 0 : form.taxRate
    if (
      form.items.length === 0 ||
      form.items.length > 50 ||
      form.items.some(item =>
        !item.description.trim() ||
        item.description.trim().length > 500 ||
        !isValidQuantity(item.quantity) ||
        !isValidMoney(item.unitPrice)
      ) ||
      !isValidMoney(additionalCharges) ||
      !isValidRate(discountRate) ||
      !isValidRate(taxRate) ||
      !Number.isSafeInteger(Math.round(total * 100))
    ) {
      setError('Check each invoice item, amount and rate. Quantities must be whole numbers, amounts must use up to two decimals, and rates cannot exceed 100%.')
      return
    }

    if (!form.customerId) {
      setError('Please select a customer')
      return
    }

    if (!form.quotationId) {
      setError('Select a customer-accepted, manager-approved quotation')
      return
    }

    if (!form.invoiceDate || form.invoiceDate > today) {
      setError('Invoice date must be today or earlier')
      return
    }
    if (!form.dueDate) {
      setError('Please select a due date')
      return
    }
    if (form.dueDate <= today || form.dueDate < form.invoiceDate) {
      setError('Due date must be in the future and on or after the invoice date')
      return
    }
    if (!form.paymentDetails.trim() || form.paymentDetails.trim().length > 1000) {
      setError('Payment details are required and limited to 1,000 characters')
      return
    }

    const payload = {
      customerId: form.customerId,
      quotationId: form.quotationId || null,
      items: form.items.map((item) => ({
        description: item.description,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice)
      })),
      additionalCharges: Number(additionalCharges),
      discountRate: Number(discountRate),
      taxRate: Number(taxRate),
      invoiceDate: new Date(`${form.invoiceDate}T00:00:00`).toISOString(),
      paymentDetails: form.paymentDetails.trim(),
      dueDate: new Date(`${form.dueDate}T23:59:59`).toISOString()
    }

    setSaving(true)

    try {
      if (editingId) {
        await API.put(`/invoices/${editingId}`, payload)
        setMessage('Invoice updated successfully')
      } else {
        await API.post('/invoices', payload)
        setMessage('Invoice created successfully')
      }

      resetForm()
      await fetchData()
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to save invoice')
    } finally {
      setSaving(false)
    }
  }

  const handleEdit = (invoice) => {
    setEditingId(invoice._id)

    setForm({
      customerId: invoice.customerId?._id || invoice.customerId || '',
      quotationId: invoice.quotationId?._id || invoice.quotationId || '',
      items: invoice.items.map((item) => ({
        description: item.description,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice?.$numberDecimal ?? item.unitPrice)
      })),
      additionalCharges: Number(invoice.additionalCharges?.$numberDecimal ?? invoice.additionalCharges ?? 0),
      discountRate: Number(invoice.discountRate?.$numberDecimal ?? invoice.discountRate ?? 0),
      taxRate: Number(invoice.taxRate?.$numberDecimal ?? invoice.taxRate ?? 0),
      invoiceDate: invoice.invoiceDate
        ? new Date(invoice.invoiceDate).toISOString().slice(0, 10)
        : new Date(invoice.createdAt).toISOString().slice(0, 10),
      paymentDetails: invoice.paymentDetails || '',
      dueDate: invoice.dueDate
        ? new Date(invoice.dueDate).toISOString().slice(0, 10)
        : ''
    })

    setError('')
    setMessage('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleIssue = (invoice) => {
    const quotationId = invoice.quotationId?._id || invoice.quotationId
    const quotation = quotations.find(item => item._id === quotationId)
    if (!quotation) {
      setError('The approved quotation for this invoice could not be found. Refresh and try again.')
      return
    }
    if (quotation.status !== 'accepted' || quotation.managerApproval !== 'approved') {
      setError('Only customer-accepted and manager-approved quotations can be issued as invoices.')
      return
    }
    setError('')
    setMessage('')
    setIssueReview({ invoice, quotation })
  }

  const confirmIssue = async () => {
    if (!issueReview?.invoice) return
    setError('')
    setMessage('')
    setIssuing(true)
    try {
      await API.patch(`/invoices/${issueReview.invoice._id}/issue`)
      setMessage('Invoice issued successfully')
      setIssueReview(null)
      await fetchData()
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to issue invoice')
    } finally {
      setIssuing(false)
    }
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this draft invoice?')) return

    setError('')
    setMessage('')

    try {
      await API.delete(`/invoices/${id}`)
      setMessage('Invoice deleted successfully')
      await fetchData()
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to delete invoice')
    }
  }

  const handleDownloadPdf = async (invoice) => {
    try {
      const response = await API.get(`/invoices/${invoice._id}/pdf`, { responseType: 'blob' })
      const url = window.URL.createObjectURL(response.data)
      const link = document.createElement('a')
      link.href = url
      link.download = `${invoice.invoiceNumber}.pdf`
      link.click()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to download invoice PDF')
    }
  }

  const today = new Date().toISOString().slice(0, 10)

  return (
    <div className="min-h-screen bg-slate-100 p-6 md:p-10">
      <div className="mx-auto max-w-7xl">

        <header className="mb-8">
          <h1 className="text-3xl font-bold text-slate-800">
            Invoice Management
          </h1>
          <p className="mt-2 text-slate-500">
            {currentUser.role === 'manager'
              ? 'Create invoices from approved quotations and issue them to customers.'
              : 'View and download invoices issued by the manager.'}
          </p>
        </header>

        <section className="dashboard-metrics page-metrics" aria-label="Invoice summary">
          {invoiceMetrics.map(metric => (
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

        {message && (
          <div className="mb-5 rounded-lg bg-green-100 p-4 text-green-700">
            {message}
          </div>
        )}

        {currentUser.role === 'manager' && (
        <section className="mb-8 rounded-xl bg-white p-6 shadow-sm">
          <h2 className="mb-6 text-xl font-bold text-slate-800">
            {editingId ? 'Edit Invoice' : 'Create New Invoice'}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-6">

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Select Approved Quotation *
                </label>

                <select
                  value={form.quotationId}
                  onChange={handleQuotationChange}
                  disabled={!!editingId}
                  required
                  className="w-full rounded-lg border border-slate-300 p-3 outline-none focus:border-blue-500"
                >
                  <option value="">Choose an approved quotation</option>
                  {quotations
                    .filter(quotation => quotation.status === 'accepted' && quotation.managerApproval === 'approved')
                    .map((quotation) => (
                    <option key={quotation._id} value={quotation._id}>
                      {quotation.quotationNumber} - {quotation.customerId?.name || 'Customer'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Select Customer *
                </label>

                <select
                  name="customerId"
                  value={form.customerId}
                  onChange={handleChange}
                  required
                  disabled={!!form.quotationId || !!editingId}
                  className="w-full rounded-lg border border-slate-300 p-3 outline-none focus:border-blue-500"
                >
                  <option value="">Choose a customer</option>
                  {customers.map((customer) => (
                    <option key={customer._id} value={customer._id}>
                      {customer.name} - {customer.email}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="mb-4">
                <h3 className="font-bold text-slate-800">Invoice Items</h3>
              </div>

              <div className="space-y-4">
                {form.items.map((item, index) => (
                  <div
                    key={index}
                    className="grid gap-3 rounded-lg border border-slate-200 p-4 md:grid-cols-12"
                  >
                    <div className="md:col-span-5">
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Description
                      </label>
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) => handleItemChange(index, 'description', e.target.value)}
                        disabled={!!form.quotationId}
                        required
                        placeholder="Service description"
                        maxLength={500}
                        className="w-full rounded-lg border border-slate-300 p-3"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Quantity
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        max={Number.MAX_SAFE_INTEGER}
                        value={item.quantity}
                        onChange={(e) => handleItemChange(index, 'quantity', e.target.value)}
                        disabled={!!form.quotationId}
                        required
                        className="w-full rounded-lg border border-slate-300 p-3"
                      />
                    </div>

                    <div className="md:col-span-5">
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Unit Price (LKR)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.unitPrice}
                        onChange={(e) => handleItemChange(index, 'unitPrice', e.target.value)}
                        disabled={!!form.quotationId}
                        required
                        className="w-full rounded-lg border border-slate-300 p-3"
                      />
                    </div>

                    <div className="md:col-span-12">
                      <p className="text-right text-sm text-slate-500">
                        Item Total: {formatMoney(Number(item.quantity || 0) * Number(item.unitPrice || 0))}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-4">
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Additional Charges (LKR)
                </label>
                <input
                  type="number"
                  name="additionalCharges"
                  min="0"
                  step="0.01"
                  value={form.additionalCharges}
                  onChange={handleChange}
                  disabled={!!form.quotationId}
                  className="w-full rounded-lg border border-slate-300 p-3"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Discount Rate (%)
                </label>
                <input
                  type="number"
                  name="discountRate"
                  min="0"
                  max="100"
                  step="0.01"
                  value={form.discountRate}
                  onChange={handleChange}
                  disabled={!!form.quotationId}
                  className="w-full rounded-lg border border-slate-300 p-3"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Tax Rate (%)
                </label>
                <input
                  type="number"
                  name="taxRate"
                  min="0"
                  max="100"
                  step="0.01"
                  value={form.taxRate}
                  onChange={handleChange}
                  disabled={!!form.quotationId}
                  className="w-full rounded-lg border border-slate-300 p-3"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Invoice Date *
                </label>
                <input
                  type="date"
                  name="invoiceDate"
                  max={today}
                  value={form.invoiceDate}
                  onChange={handleChange}
                  required
                  className="w-full rounded-lg border border-slate-300 p-3"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Due Date *
                </label>
                <input
                  type="date"
                  name="dueDate"
                  min={tomorrow}
                  value={form.dueDate}
                  onChange={handleChange}
                  required
                  className="w-full rounded-lg border border-slate-300 p-3"
                />
              </div>
            </div>

            <label className="block text-sm font-semibold text-slate-700">
              Payment Details *
              <textarea
                name="paymentDetails"
                value={form.paymentDetails}
                onChange={handleChange}
                maxLength="1000"
                required
                rows="3"
                placeholder="Bank account, payment instructions, or accepted payment channels"
                className="mt-2 w-full rounded-lg border border-slate-300 p-3"
              />
            </label>

            <div className="ml-auto max-w-sm rounded-xl bg-slate-50 p-5">
              <h3 className="mb-4 font-bold text-slate-800">Invoice Summary</h3>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Subtotal</span>
                  <span>{formatMoney(subtotal)}</span>
                </div>

                <div className="flex justify-between">
                  <span className="text-slate-500">Additional charges</span>
                  <span>{formatMoney(form.additionalCharges)}</span>
                </div>

                <div className="flex justify-between">
                  <span className="text-slate-500">Discount</span>
                  <span>{formatMoney(discountAmount)}</span>
                </div>

                <div className="flex justify-between">
                  <span className="text-slate-500">Tax</span>
                  <span>{formatMoney(taxAmount)}</span>
                </div>

                <div className="flex justify-between border-t border-slate-300 pt-3 text-lg font-bold">
                  <span>Total</span>
                  <span className="text-blue-700">{formatMoney(total)}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving
                  ? 'Saving...'
                  : editingId
                    ? 'Update Invoice'
                    : 'Create Invoice'}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg bg-slate-200 px-6 py-3 font-semibold text-slate-700 hover:bg-slate-300"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>
        )}

        <section className="rounded-xl bg-white p-6 shadow-sm">
          <h2 className="mb-6 text-xl font-bold text-slate-800">
            Invoice List ({invoices.length})
          </h2>

          {loading ? (
            <p className="text-slate-500">Loading invoices...</p>
          ) : invoices.length === 0 ? (
            <p className="py-8 text-center text-slate-500">
              No invoices available.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1300px] text-left text-sm">
                <thead className="bg-slate-100 text-slate-600">
                  <tr>
                    <th className="p-4">Invoice No.</th>
                    <th className="p-4">Customer</th>
                    <th className="p-4">Invoice Date</th>
                    <th className="p-4">Total</th>
                    <th className="p-4">Paid</th>
                    <th className="p-4">Verified balance</th>
                    <th className="p-4">Pending verification</th>
                    <th className="p-4">Balance after pending</th>
                    <th className="p-4">Due Date</th>
                    <th className="p-4">Status</th>
                    {(currentUser.role === 'manager' || currentUser.role === 'staff') && (
                      <th className="p-4 invoice-list-action-column">Actions</th>
                    )}
                  </tr>
                </thead>

                <tbody>
                  {invoices.map((invoice) => (
                    <tr key={invoice._id} className="border-b border-slate-100">
                      <td className="p-4 font-semibold text-slate-800">
                        {invoice.invoiceNumber}
                      </td>

                      <td className="p-4">
                        {invoice.customerId?.name || 'Unknown'}
                      </td>

                      <td className="p-4">
                        {new Date(invoice.invoiceDate || invoice.createdAt).toLocaleDateString()}
                      </td>
                      <td className="p-4">{formatMoney(invoice.total)}</td>
                      <td className="p-4">{formatMoney(invoice.paidAmount)}</td>
                      <td className="p-4">{formatMoney(invoice.balance)}</td>
                      <td className="p-4">
                        {formatMoney(getPendingPaymentAmount(invoice._id))}
                        {getPendingPaymentAmount(invoice._id) > 0 && (
                          <span className="mt-1 block text-xs font-medium text-amber-700">Awaiting verification</span>
                        )}
                      </td>
                      <td className="p-4 font-semibold">
                        {formatMoney(Math.max(
                          0,
                          Number(invoice.balance?.$numberDecimal ?? invoice.balance ?? 0) -
                            getPendingPaymentAmount(invoice._id)
                        ))}
                      </td>

                      <td className="p-4">
                        {invoice.dueDate
                          ? new Date(invoice.dueDate).toLocaleDateString()
                          : '-'}
                      </td>

                      <td className="p-4">
                        <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${getStatusStyle(invoice.status)}`}>
                          {formatStatus(invoice.status)}
                        </span>
                      </td>

                      {(currentUser.role === 'manager' || currentUser.role === 'staff') && (
                      <td className="p-4 invoice-list-action-column">
                        <div className="invoice-list-actions">
                          {currentUser.role === 'staff' && invoice.status !== 'draft' && (
                            <button
                              onClick={() => handleDownloadPdf(invoice)}
                              className="invoice-list-action-button rounded bg-blue-100 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-200"
                            >
                              View PDF
                            </button>
                          )}
                          {currentUser.role === 'manager' && invoice.status === 'draft' && (
                            <>
                              <button
                                onClick={() => handleEdit(invoice)}
                                className="invoice-list-action-button rounded bg-blue-100 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-200"
                              >
                                Edit
                              </button>

                              <button
                                onClick={() => handleIssue(invoice)}
                                className="invoice-list-action-button rounded bg-green-100 px-3 py-2 text-xs font-semibold text-green-700 hover:bg-green-200"
                              >
                                Review & Issue
                              </button>

                              <button
                                onClick={() => handleDelete(invoice._id)}
                                className="invoice-list-action-button rounded bg-red-100 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-200"
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {issueReview && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="invoice-issue-review-title"
              className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-8"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.12em] text-blue-700">Manager review</p>
                  <h2 id="invoice-issue-review-title" className="mt-1 text-2xl font-bold text-slate-900">
                    Verify invoice details
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Confirm the invoice matches the approved quotation before issuing it.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIssueReview(null)}
                  disabled={issuing}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Close
                </button>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <article className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <h3 className="font-bold text-slate-800">Customer</h3>
                  <p className="mt-2 font-semibold">{issueReview.quotation.customerId?.name || 'Customer'}</p>
                  <p className="text-sm text-slate-600">{issueReview.quotation.customerId?.email || 'No email available'}</p>
                  <p className="text-sm text-slate-600">{issueReview.quotation.customerId?.phone || 'No phone available'}</p>
                </article>
                <article className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <h3 className="font-bold text-slate-800">Invoice</h3>
                  <p className="mt-2 text-sm text-slate-700">Invoice: <strong>{issueReview.invoice.invoiceNumber}</strong></p>
                  <p className="text-sm text-slate-700">Quotation: <strong>{issueReview.quotation.quotationNumber}</strong></p>
                  <p className="text-sm text-slate-700">Invoice date: <strong>{new Date(issueReview.invoice.invoiceDate).toLocaleDateString()}</strong></p>
                  <p className="text-sm text-slate-700">Due date: <strong>{new Date(issueReview.invoice.dueDate).toLocaleDateString()}</strong></p>
                </article>
              </div>

              {issueReview.quotation.serviceRequestId && (
                <article className="mt-4 rounded-xl border border-slate-200 p-4">
                  <h3 className="font-bold text-slate-800">Original service request</h3>
                  <p className="mt-2 text-sm text-slate-700">
                    {issueReview.quotation.serviceRequestId.requestNumber} · {issueReview.quotation.serviceRequestId.serviceName} · Qty {issueReview.quotation.serviceRequestId.quantity}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{issueReview.quotation.serviceRequestId.description}</p>
                  {issueReview.quotation.serviceRequestId.detailedRequirements && (
                    <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">
                      <strong>Requirements:</strong> {issueReview.quotation.serviceRequestId.detailedRequirements}
                    </p>
                  )}
                  {issueReview.quotation.serviceRequestId.additionalNotes && (
                    <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">
                      <strong>Customer notes:</strong> {issueReview.quotation.serviceRequestId.additionalNotes}
                    </p>
                  )}
                </article>
              )}

              <article className="mt-4 overflow-hidden rounded-xl border border-slate-200">
                <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                  <h3 className="font-bold text-slate-800">Quotation line items</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead className="text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Description</th>
                        <th className="px-4 py-3">Quantity</th>
                        <th className="px-4 py-3">Unit price</th>
                        <th className="px-4 py-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {issueReview.quotation.items.map((item, index) => (
                        <tr key={`${issueReview.quotation._id}-${index}`} className="border-t border-slate-100">
                          <td className="px-4 py-3">{item.description}</td>
                          <td className="px-4 py-3">{item.quantity}</td>
                          <td className="px-4 py-3">{formatMoney(item.unitPrice)}</td>
                          <td className="px-4 py-3 text-right">{formatMoney(item.amount ?? item.quantity * Number(item.unitPrice?.$numberDecimal ?? item.unitPrice))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="grid gap-2 border-t border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-2">
                  <p>Subtotal: <strong>{formatMoney(issueReview.quotation.subtotal)}</strong></p>
                  <p>Additional charges: <strong>{formatMoney(issueReview.quotation.additionalCharges)}</strong></p>
                  <p>Discount ({Number(issueReview.quotation.discountRate?.$numberDecimal ?? issueReview.quotation.discountRate ?? 0)}%): <strong>{formatMoney(issueReview.quotation.discountAmount)}</strong></p>
                  <p>Tax ({Number(issueReview.quotation.taxRate?.$numberDecimal ?? issueReview.quotation.taxRate ?? 0)}%): <strong>{formatMoney(issueReview.quotation.taxAmount)}</strong></p>
                  <p className="text-base sm:col-span-2">Invoice total: <strong className="text-blue-700">{formatMoney(issueReview.invoice.total)}</strong></p>
                </div>
              </article>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <article className="rounded-xl border border-slate-200 p-4">
                  <h3 className="font-bold text-slate-800">Quotation terms</h3>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">
                    <strong>Delivery:</strong> {issueReview.quotation.deliveryTime || 'Not specified'}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">
                    <strong>Payment terms:</strong> {issueReview.quotation.paymentTerms || 'Not specified'}
                  </p>
                  {issueReview.quotation.validUntil && (
                    <p className="mt-2 text-sm text-slate-600">
                      <strong>Valid until:</strong> {new Date(issueReview.quotation.validUntil).toLocaleDateString()}
                    </p>
                  )}
                </article>
                <article className="rounded-xl border border-slate-200 p-4">
                  <h3 className="font-bold text-slate-800">Payment instructions</h3>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">
                    {issueReview.invoice.paymentDetails || 'No payment details provided'}
                  </p>
                </article>
              </div>

              {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}

              <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-5">
                <button
                  type="button"
                  onClick={() => setIssueReview(null)}
                  disabled={issuing}
                  className="rounded-lg border border-slate-300 px-5 py-3 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmIssue}
                  disabled={issuing}
                  className="rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {issuing ? 'Issuing…' : 'Confirm and Issue Invoice'}
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  )
}

export default Invoices
