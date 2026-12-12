
import { useEffect, useState } from 'react'
import API from '../services/api'
import { isValidMoney, isValidQuantity, isValidRate } from '../utils/financialValidation'

const emptyItem = {
  description: '',
  quantity: 1,
  unitPrice: ''
}

const emptyForm = {
  customerId: '',
  items: [{ ...emptyItem }],
  additionalCharges: 0,
  discountRate: 0,
  taxRate: 0,
  validUntil: '',
  deliveryTime: '',
  paymentTerms: ''
}

function Quotations() {
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
  const [quotations, setQuotations] = useState([])
  const [customers, setCustomers] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [expandedQuotationId, setExpandedQuotationId] = useState(null)

  const formatCurrency = (amount) => {
    const value = Number(amount?.$numberDecimal ?? amount ?? 0)
    return `LKR ${value.toLocaleString('en-LK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`
  }

  const fetchData = async () => {
    try {
      const [quotationResponse, customerResponse] = await Promise.all([
        API.get('/quotations'),
        API.get('/customers')
      ])

      setQuotations(quotationResponse.data.quotations || [])
      setCustomers(customerResponse.data.customers || [])
      setError('')
    } catch (err) {
      setError(
        err.response?.data?.message || 'Failed to load quotation data'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    const loadQuotations = async () => {
      try {
        const [quotationResponse, customerResponse] = await Promise.all([
          API.get('/quotations'),
          API.get('/customers')
        ])
        if (!active) return
        setQuotations(quotationResponse.data.quotations || [])
        setCustomers(customerResponse.data.customers || [])
      } catch (err) {
        if (active) setError(err.response?.data?.message || 'Failed to load quotation data')
      } finally {
        if (active) setLoading(false)
      }
    }
    loadQuotations()
    const refreshTimer = window.setInterval(loadQuotations, 15000)
    return () => {
      active = false
      window.clearInterval(refreshTimer)
    }
  }, [])

  const handleChange = (e) => {
    const { name, value } = e.target

    setForm((previous) => ({
      ...previous,
      [name]: value
    }))
  }

  const handleItemChange = (index, field, value) => {
    const updatedItems = [...form.items]

    updatedItems[index] = {
      ...updatedItems[index],
      [field]: value
    }

    setForm((previous) => ({
      ...previous,
      items: updatedItems
    }))
  }

  const addItem = () => {
    setForm((previous) => ({
      ...previous,
      items: [...previous.items, { ...emptyItem }]
    }))
  }

  const removeItem = (index) => {
    if (form.items.length === 1) return

    setForm((previous) => ({
      ...previous,
      items: previous.items.filter((_, i) => i !== index)
    }))
  }

  const resetForm = () => {
    setForm({
      ...emptyForm,
      items: [{ ...emptyItem }]
    })
    setEditingId(null)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    setMessage('')
    setError('')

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
      !form.deliveryTime.trim() ||
      form.deliveryTime.trim().length > 500 ||
      !form.paymentTerms.trim() ||
      form.paymentTerms.trim().length > 1000 ||
      !Number.isSafeInteger(Math.round(preview.total * 100))
    ) {
      setError('Check each quotation item, amount and rate. Quantities must be whole numbers, money must use up to two decimals, and discounts and taxes must be between 0% and 100%.')
      return
    }

    try {
      const payload = {
        customerId: form.customerId,
        items: form.items.map((item) => ({
          description: item.description.trim(),
          quantity: Number(item.quantity),
          unitPrice: Number(item.unitPrice)
        })),
        additionalCharges: Number(additionalCharges),
        discountRate: Number(discountRate),
        taxRate: Number(taxRate),
        validUntil: form.validUntil || undefined,
        deliveryTime: form.deliveryTime,
        paymentTerms: form.paymentTerms
      }

      if (editingId) {
        await API.put(`/quotations/${editingId}`, payload)
        setMessage('Quotation updated successfully')
      } else {
        await API.post('/quotations', payload)
        setMessage('Quotation created successfully')
      }

      resetForm()
      await fetchData()
    } catch (err) {
      setError(
        err.response?.data?.message || 'Failed to save quotation'
      )
    }
  }

  const handleDelete = async (id, status) => {
    if (status !== 'draft') {
      setError('Only draft quotations can be deleted')
      return
    }

    const confirmed = window.confirm(
      'Are you sure you want to delete this quotation?'
    )

    if (!confirmed) return

    try {
      await API.delete(`/quotations/${id}`)
      setMessage('Quotation deleted successfully')
      setError('')
      await fetchData()
    } catch (err) {
      setError(
        err.response?.data?.message || 'Failed to delete quotation'
      )
    }
  }

  const handleAction = async (id, action) => {
    try {
      setError('')
      setMessage('')
      const reason = action === 'reject-approval'
        ? window.prompt('Enter the rejection reason:')?.trim()
        : ''
      if (action === 'reject-approval' && !reason) {
        setError('A rejection reason is required')
        return
      }
      await API.patch(
        `/quotations/${id}/${action}`,
        reason ? { reason } : {}
      )
      setMessage(`Quotation ${action === 'send' ? 'sent' : 'updated'} successfully`)
      await fetchData()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update quotation')
    }
  }

  const calculatePreview = () => {
    const subtotal = form.items.reduce((total, item) => {
      return total + (
        Number(item.quantity || 0) * Number(item.unitPrice || 0)
      )
    }, 0)

    const beforeDiscount = subtotal + Number(form.additionalCharges || 0)
    const discount = beforeDiscount * Number(form.discountRate || 0) / 100
    const taxable = beforeDiscount - discount
    const tax = taxable * Number(form.taxRate || 0) / 100

    return {
      subtotal,
      discount,
      tax,
      total: taxable + tax
    }
  }

  const preview = calculatePreview()
  const quotationMetrics = [
    { label: 'Total quotations', value: quotations.length },
    { label: 'Awaiting customer', value: quotations.filter(item => item.status === 'sent').length },
    { label: 'Awaiting manager review', value: quotations.filter(item => item.status === 'accepted' && item.managerApproval === 'pending').length },
    { label: 'Approved', value: quotations.filter(item => item.managerApproval === 'approved').length }
  ]

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 md:px-8">
      <div className="mx-auto max-w-7xl">

        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-800">
            Quotation Management
          </h1>
          <p className="mt-2 text-slate-500">
            Create, manage and track customer quotations.
          </p>
        </div>

        <section className="dashboard-metrics page-metrics" aria-label="Quotation summary">
          {quotationMetrics.map(metric => (
            <article key={metric.label} className="metric-card page-metric">
              <span className="page-metric-label">{metric.label}</span>
              <strong className="page-metric-value">{metric.value}</strong>
            </article>
          ))}
        </section>

        {message && (
          <div className="mb-5 rounded-lg bg-green-100 p-4 text-green-700">
            {message}
          </div>
        )}

        {error && (
          <div className="mb-5 rounded-lg bg-red-100 p-4 text-red-700">
            {error}
          </div>
        )}

        {currentUser.role === 'admin' && (
        <div className="mb-8 rounded-xl bg-white p-6 shadow-sm">
          <h2 className="mb-6 text-xl font-bold text-slate-800">
            {editingId ? 'Edit Quotation' : 'Create New Quotation'}
          </h2>

          <form onSubmit={handleSubmit}>

            <div className="mb-6">
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Select Customer
              </label>

              <select
                name="customerId"
                value={form.customerId}
                onChange={handleChange}
                required
                className="w-full rounded-lg border border-slate-300 px-4 py-3"
              >
                <option value="">Choose a customer</option>

                {customers.map((customer) => (
                  <option key={customer._id} value={customer._id}>
                    {customer.name} - {customer.email}
                  </option>
                ))}
              </select>

              {customers.length === 0 && (
                <p className="mt-2 text-sm text-red-500">
                  No customers available. Create a customer first.
                </p>
              )}
            </div>

            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-800">
                Quotation Items
              </h3>

              <button
                type="button"
                onClick={addItem}
                className="rounded-lg bg-blue-100 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-200"
              >
                + Add Item
              </button>
            </div>

            {form.items.map((item, index) => (
              <div
                key={index}
                className="mb-4 grid grid-cols-1 gap-4 rounded-lg border border-slate-200 p-4 md:grid-cols-4"
              >
                <div>
                  <label className="mb-2 block text-sm text-slate-600">
                    Description
                  </label>
                  <input
                    type="text"
                    value={item.description}
                    onChange={(e) =>
                      handleItemChange(index, 'description', e.target.value)
                    }
                    placeholder="Service description"
                    maxLength={500}
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-3"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm text-slate-600">
                    Quantity
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    max={Number.MAX_SAFE_INTEGER}
                    value={item.quantity}
                    onChange={(e) =>
                      handleItemChange(index, 'quantity', e.target.value)
                    }
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-3"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm text-slate-600">
                    Unit Price (LKR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    max="90071992547409.91"
                    value={item.unitPrice}
                    onChange={(e) =>
                      handleItemChange(index, 'unitPrice', e.target.value)
                    }
                    placeholder="50000"
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-3"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => removeItem(index)}
                    disabled={form.items.length === 1}
                    className="w-full rounded-lg bg-red-100 px-3 py-3 text-red-600 hover:bg-red-200 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}

            <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Additional Charges (LKR)
                </label>
                <input
                  type="number"
                  name="additionalCharges"
                  min="0"
                  step="0.01"
                  max="90071992547409.91"
                  value={form.additionalCharges}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-slate-300 px-4 py-3"
                />
              </div>
              <div className="mb-6 grid gap-4 md:grid-cols-3">
                <label className="text-sm font-medium text-slate-700">
                  Quotation valid until
                  <input type="date" name="validUntil" min={new Date().toISOString().slice(0, 10)} value={form.validUntil} onChange={handleChange} className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3" />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Delivery time
                  <input name="deliveryTime" value={form.deliveryTime} onChange={handleChange} maxLength="500" required className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3" placeholder="e.g. 10 business days" />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Payment terms
                  <textarea name="paymentTerms" value={form.paymentTerms} onChange={handleChange} maxLength="1000" required className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3" placeholder="e.g. 50% deposit, balance due on delivery" />
                </label>
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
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
                  className="w-full rounded-lg border border-slate-300 px-4 py-3"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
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
                  className="w-full rounded-lg border border-slate-300 px-4 py-3"
                />
              </div>
            </div>

            <div className="mb-6 rounded-lg bg-slate-50 p-5">
              <h3 className="mb-3 font-semibold text-slate-800">
                Quotation Summary
              </h3>

              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatCurrency(preview.subtotal)}</span>
                </div>

                <div className="flex justify-between">
                  <span>Additional Charges</span>
                  <span>{formatCurrency(form.additionalCharges)}</span>
                </div>

                <div className="flex justify-between">
                  <span>Discount</span>
                  <span>{formatCurrency(preview.discount)}</span>
                </div>

                <div className="flex justify-between">
                  <span>Tax</span>
                  <span>{formatCurrency(preview.tax)}</span>
                </div>

                <div className="flex justify-between border-t pt-3 text-lg font-bold">
                  <span>Total</span>
                  <span>{formatCurrency(preview.total)}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={customers.length === 0}
                className="rounded-lg bg-blue-600 px-6 py-3 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {editingId ? 'Update Quotation' : 'Create Quotation'}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg bg-slate-200 px-6 py-3 font-medium text-slate-700 hover:bg-slate-300"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>
        )}

        <div className="overflow-hidden rounded-xl bg-white shadow-sm">
          <div className="flex items-center justify-between border-b p-6">
            <h2 className="text-xl font-bold text-slate-800">
              Quotation List
            </h2>

            <span className="rounded-full bg-blue-100 px-4 py-2 text-sm text-blue-700">
              {quotations.length} Quotations
            </span>
          </div>

          {loading ? (
            <p className="p-6 text-slate-500">Loading quotations...</p>
          ) : quotations.length === 0 ? (
            <p className="p-6 text-slate-500">
              No quotations found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-4">Quotation No.</th>
                    <th className="p-4">Customer</th>
                    <th className="p-4">Total</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Approval</th>
                    <th className="p-4">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {quotations.map((quotation) => (
                    <tr
                      key={quotation._id}
                      className="border-t hover:bg-slate-50"
                    >
                      <td className="p-4 font-medium">
                        {quotation.quotationNumber}
                      </td>

                      <td className="p-4">
                        {quotation.customerId?.name || 'Unknown'}
                      </td>

                      <td className="p-4 font-medium">
                        {formatCurrency(quotation.total)}
                      </td>

                      <td className="p-4">
                        <span className="rounded-full bg-slate-100 px-3 py-1">
                          {quotation.status}
                        </span>
                      </td>

                      <td className="p-4">
                        {quotation.managerApproval}
                      </td>

                      <td className="p-4">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setExpandedQuotationId(
                              expandedQuotationId === quotation._id ? null : quotation._id
                            )}
                            className="rounded bg-slate-100 px-3 py-2 text-slate-700"
                          >
                            {expandedQuotationId === quotation._id ? 'Hide details' : 'Details'}
                          </button>

                          {currentUser.role === 'staff' && quotation.status === 'draft' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleDelete(quotation._id, quotation.status)}
                                className="rounded bg-red-100 px-3 py-2 text-red-700 hover:bg-red-200"
                              >
                                Delete
                              </button>
                            </>
                          )}

                          {currentUser.role === 'staff' && quotation.status === 'draft' && (
                            <button
                              type="button"
                              onClick={() => handleAction(quotation._id, 'send')}
                              className="rounded bg-blue-100 px-3 py-2 text-blue-700 hover:bg-blue-200"
                            >
                              Send
                            </button>
                          )}

                          {currentUser.role === 'manager' &&
                            quotation.status === 'accepted' &&
                            quotation.managerApproval === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleAction(quotation._id, 'approve')}
                                  className="rounded bg-green-100 px-3 py-2 text-green-700 hover:bg-green-200"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAction(quotation._id, 'reject-approval')}
                                  className="rounded bg-red-100 px-3 py-2 text-red-700 hover:bg-red-200"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {quotations.map((quotation) => expandedQuotationId === quotation._id && (
                    <tr key={`${quotation._id}-details`} className="border-t bg-slate-50">
                      <td colSpan="6" className="p-5">
                        <div className="grid gap-5 lg:grid-cols-2">
                          <div>
                            <h3 className="font-semibold text-slate-800">Customer and service request</h3>
                            <p className="mt-2">{quotation.customerId?.name || 'Unknown'} · {quotation.customerId?.email || 'No email'}</p>
                            {quotation.serviceRequestId ? (
                              <>
                                <p className="mt-2"><strong>Request:</strong> {quotation.serviceRequestId.requestNumber} · {quotation.serviceRequestId.serviceName} · Qty {quotation.serviceRequestId.quantity}</p>
                                <p className="mt-1 whitespace-pre-wrap">{quotation.serviceRequestId.description}</p>
                                <p className="mt-2 whitespace-pre-wrap text-slate-600"><strong>Requirements:</strong> {quotation.serviceRequestId.detailedRequirements || 'None'}</p>
                                <p className="mt-1 text-slate-600"><strong>Required date:</strong> {quotation.serviceRequestId.requiredDate ? new Date(quotation.serviceRequestId.requiredDate).toLocaleDateString() : 'Not specified'}</p>
                              </>
                            ) : <p className="mt-2 text-slate-500">No linked service request.</p>}
                            {quotation.status === 'rejected' && (
                              <p className="mt-3 rounded bg-red-100 p-3 text-red-800">
                                <strong>Customer rejection reason:</strong> {quotation.rejectionReason || 'No reason provided'}
                              </p>
                            )}
                            {quotation.managerApproval === 'rejected' && (
                              <p className="mt-3 rounded bg-amber-100 p-3 text-amber-800">
                                <strong>Manager rejection reason:</strong> {quotation.managerRejectionReason || 'No reason provided'}
                              </p>
                            )}
                          </div>
                          <div>
                            <h3 className="font-semibold text-slate-800">Quotation breakdown</h3>
                            <ul className="mt-2 space-y-1">
                              {quotation.items.map((item, index) => (
                                <li key={`${quotation._id}-item-${index}`}>
                                  {item.description} · Qty {item.quantity} · {formatCurrency(item.unitPrice)} each · {formatCurrency(item.amount)}
                                </li>
                              ))}
                            </ul>
                            <p className="mt-3">Subtotal: {formatCurrency(quotation.subtotal)}</p>
                            <p>Additional charges: {formatCurrency(quotation.additionalCharges)}</p>
                            <p>Discount: {formatCurrency(quotation.discountAmount)} ({quotation.discountRate?.$numberDecimal ?? quotation.discountRate}%)</p>
                            <p>Tax: {formatCurrency(quotation.taxAmount)} ({quotation.taxRate?.$numberDecimal ?? quotation.taxRate}%)</p>
                            <p className="mt-1 font-bold">Total: {formatCurrency(quotation.total)}</p>
                            {quotation.validUntil && <p className="mt-2">Valid until: {new Date(quotation.validUntil).toLocaleDateString()}</p>}
                            {quotation.deliveryTime && <p className="mt-1">Delivery time: {quotation.deliveryTime}</p>}
                            {quotation.paymentTerms && <p className="mt-1 whitespace-pre-wrap">Payment terms: {quotation.paymentTerms}</p>}
                            <p className="mt-1">Status: {quotation.status} · Manager approval: {quotation.managerApproval}</p>
                            <div className="mt-3">
                              <strong>Approval history:</strong>
                              {quotation.approvalHistory?.length ? (
                                <ul className="mt-1 space-y-1">
                                  {quotation.approvalHistory.map((entry, index) => (
                                    <li key={`${quotation._id}-history-${index}`}>
                                      {entry.action.replace(/_/g, ' ')} by {entry.by?.name || 'user'} · {new Date(entry.at).toLocaleString()}
                                      {entry.reason ? ` · Reason: ${entry.reason}` : ''}
                                    </li>
                                  ))}
                                </ul>
                              ) : <p className="mt-1">No decisions yet</p>}
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>
    </div>
  )
}

export default Quotations
