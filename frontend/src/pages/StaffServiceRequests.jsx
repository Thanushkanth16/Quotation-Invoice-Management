import { useEffect, useMemo, useState } from 'react'
import API from '../services/api'

const initialQuotation = (request) => ({
  items: [{
    description: request.serviceName,
    quantity: request.quantity,
    unitPrice: ''
  }],
  additionalCharges: '0',
  discountRate: '0',
  taxRate: '0',
  deliveryTime: '',
  paymentTerms: ''
})

function StaffServiceRequests() {
  const [requests, setRequests] = useState([])
  const [selected, setSelected] = useState(null)
  const [form, setForm] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [updatingRequestId, setUpdatingRequestId] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const fetchRequests = async () => {
    try {
      const { data } = await API.get('/service-requests')
      setRequests(data.requests || [])
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load customer requests')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    const loadRequests = async () => {
      try {
        const { data } = await API.get('/service-requests')
        if (active) setRequests(data.requests || [])
      } catch (err) {
        if (active) setError(err.response?.data?.message || 'Failed to load customer requests')
      } finally {
        if (active) setLoading(false)
      }
    }
    loadRequests()
    const refreshTimer = window.setInterval(loadRequests, 15000)
    return () => {
      active = false
      window.clearInterval(refreshTimer)
    }
  }, [])

  const totals = useMemo(() => {
    if (!form) return { subtotal: 0, discount: 0, tax: 0, total: 0 }
    const subtotal = form.items.reduce(
      (sum, item) => sum + Number(item.quantity || 0) * Number(item.unitPrice || 0),
      0
    )
    const additionalCharges = Number(form.additionalCharges || 0)
    const discount = (subtotal + additionalCharges) * Number(form.discountRate || 0) / 100
    const tax = (subtotal + additionalCharges - discount) * Number(form.taxRate || 0) / 100
    return { subtotal, discount, tax, total: subtotal + additionalCharges - discount + tax }
  }, [form])

  const money = (amount) => `LKR ${Number(amount || 0).toLocaleString('en-LK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`

  const startQuotation = async (request) => {
    setSelected(request)
    setForm(initialQuotation(request))
    setError('')
    setMessage('')
    if (request.status === 'submitted') {
      try {
        await API.patch(`/service-requests/${request._id}/status`, { status: 'under_review' })
        await fetchRequests()
      } catch (err) {
        setError(err.response?.data?.message || 'Unable to mark the request under review')
      }
    }
  }

  const markWorkCompleted = async (request) => {
    setError('')
    setMessage('')
    setUpdatingRequestId(request._id)
    try {
      await API.patch(`/service-requests/${request._id}/status`, { status: 'completed' })
      await fetchRequests()
      setMessage(`${request.requestNumber} marked complete. The customer can now pay the remaining invoice balance.`)
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to mark the work completed')
    } finally {
      setUpdatingRequestId('')
    }
  }

  const createAndSendQuotation = async (event) => {
    event.preventDefault()
    if (!selected || !form) return
    setError('')
    setMessage('')
    const validMoney = value => {
      if (value === '' || value == null) return false
      const number = Number(value)
      const cents = Math.round(number * 100)
      return Number.isFinite(number) &&
        number >= 0 &&
        Number.isSafeInteger(cents) &&
        Math.abs(number * 100 - cents) < 1e-7
    }
    const validRate = value => {
      const number = Number(value)
      return Number.isFinite(number) &&
        number >= 0 &&
        number <= 100 &&
        Math.abs(number * 100 - Math.round(number * 100)) < 1e-7
    }
    if (
      form.items.length === 0 ||
      form.items.length > 50 ||
      form.items.some(item =>
        !item.description.trim() ||
        item.description.trim().length > 500 ||
        !Number.isSafeInteger(Number(item.quantity)) ||
        Number(item.quantity) < 1 ||
        !validMoney(item.unitPrice)
      ) ||
      !validMoney(form.additionalCharges) ||
      !validRate(form.discountRate) ||
      !validRate(form.taxRate) ||
      !form.deliveryTime.trim() ||
      form.deliveryTime.trim().length > 500 ||
      !form.paymentTerms.trim() ||
      form.paymentTerms.trim().length > 1000
    ) {
      setError('Review each quotation field: descriptions, quantities, prices, rates, delivery time and payment terms must be valid.')
      return
    }
    setSaving(true)
    try {
      const { data } = await API.post('/quotations', {
        customerId: selected.customerId?._id,
        serviceRequestId: selected._id,
        items: form.items.map(item => ({
          description: item.description.trim(),
          quantity: Number(item.quantity),
          unitPrice: Number(item.unitPrice)
        })),
        additionalCharges: Number(form.additionalCharges),
        discountRate: Number(form.discountRate),
        taxRate: Number(form.taxRate),
        deliveryTime: form.deliveryTime,
        paymentTerms: form.paymentTerms
      })
      await API.patch(`/quotations/${data.quotation._id}/send`)
      setMessage(`Quotation ${data.quotation.quotationNumber} sent to ${selected.customerId?.name || 'the customer'}.`)
      setSelected(null)
      setForm(null)
      await fetchRequests()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create and send quotation')
      await fetchRequests()
    } finally {
      setSaving(false)
    }
  }

  const setField = (field, value) => setForm(previous => ({ ...previous, [field]: value }))
  const setItemField = (index, field, value) => setForm(previous => ({
    ...previous,
    items: previous.items.map((item, itemIndex) =>
      itemIndex === index ? { ...item, [field]: value } : item
    )
  }))

  const downloadReference = async (request, file) => {
    try {
      const response = await API.get(
        `/service-requests/${request._id}/files/${file._id}`,
        { responseType: 'blob' }
      )
      const url = window.URL.createObjectURL(response.data)
      const link = document.createElement('a')
      link.href = url
      link.download = file.fileName
      link.click()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to download reference file')
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 p-5 md:p-10">
      <div className="mx-auto max-w-7xl">
        <header className="mb-7">
          <h1 className="text-3xl font-bold text-slate-800">Customer Service Requests</h1>
          <p className="mt-2 text-slate-500">Review customer requirements and prepare quotations.</p>
        </header>

        {message && <div className="mb-5 rounded-lg bg-green-100 p-4 text-green-700">{message}</div>}
        {error && <div className="mb-5 rounded-lg bg-red-100 p-4 text-red-700">{error}</div>}

        {selected && form && (
          <form onSubmit={createAndSendQuotation} className="mb-8 rounded-xl bg-white p-6 shadow-sm">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-800">Prepare Quotation</h2>
                <p className="mt-1 text-slate-500">
                  {selected.requestNumber} · {selected.customerId?.name} · {selected.serviceName}
                </p>
              </div>
              <button type="button" onClick={() => { setSelected(null); setForm(null) }} className="rounded-lg bg-slate-100 px-4 py-2 text-slate-700">
                Close
              </button>
            </div>

            {form.items.map((item, index) => (
              <div key={index} className="grid gap-4 md:grid-cols-3">
                <label className="text-sm font-medium text-slate-700">
                  Service description
                  <input value={item.description} onChange={event => setItemField(index, 'description', event.target.value)} minLength="1" maxLength="500" required className="mt-1 w-full rounded-lg border p-3" />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Quantity
                  <input type="number" min="1" step="1" value={item.quantity} onChange={event => setItemField(index, 'quantity', event.target.value)} required className="mt-1 w-full rounded-lg border p-3" />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Unit price (LKR)
                  <input type="number" min="0" step="0.01" value={item.unitPrice} onChange={event => setItemField(index, 'unitPrice', event.target.value)} required className="mt-1 w-full rounded-lg border p-3" />
                </label>
              </div>
            ))}

            <div className="mt-4 grid gap-4 md:grid-cols-4">
              <label className="text-sm font-medium text-slate-700">
                Additional charges (LKR)
                <input type="number" min="0" step="0.01" value={form.additionalCharges} onChange={event => setField('additionalCharges', event.target.value)} className="mt-1 w-full rounded-lg border p-3" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Discount (%)
                <input type="number" min="0" max="100" step="0.01" value={form.discountRate} onChange={event => setField('discountRate', event.target.value)} className="mt-1 w-full rounded-lg border p-3" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Tax (%)
                <input type="number" min="0" max="100" step="0.01" value={form.taxRate} onChange={event => setField('taxRate', event.target.value)} className="mt-1 w-full rounded-lg border p-3" />
              </label>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="text-sm font-medium text-slate-700">
                Delivery time
                <input value={form.deliveryTime} onChange={event => setField('deliveryTime', event.target.value)} maxLength="500" required placeholder="e.g. 10 business days" className="mt-1 w-full rounded-lg border p-3" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Payment terms
                <textarea value={form.paymentTerms} onChange={event => setField('paymentTerms', event.target.value)} maxLength="1000" required placeholder="e.g. 50% deposit, balance due on delivery" className="mt-1 w-full rounded-lg border p-3" />
              </label>
            </div>

            <div className="mt-5 rounded-lg bg-slate-50 p-4 text-sm">
              <div className="flex justify-between"><span>Subtotal</span><span>{money(totals.subtotal)}</span></div>
              <div className="flex justify-between"><span>Additional charges</span><span>{money(form.additionalCharges)}</span></div>
              <div className="flex justify-between"><span>Discount</span><span>-{money(totals.discount)}</span></div>
              <div className="flex justify-between"><span>Tax</span><span>{money(totals.tax)}</span></div>
              <div className="mt-2 flex justify-between border-t pt-2 text-base font-bold"><span>Total</span><span>{money(totals.total)}</span></div>
            </div>
            <button disabled={saving} className="mt-5 rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white disabled:opacity-50">
              {saving ? 'Sending...' : 'Create and Send Quotation'}
            </button>
          </form>
        )}

        {loading ? <p className="rounded-xl bg-white p-6 text-slate-500">Loading service requests...</p> : requests.length === 0 ? (
          <p className="rounded-xl bg-white p-6 text-slate-500">No customer requests yet.</p>
        ) : (
          <div className="grid gap-5">
            {requests.map(request => (
              <article key={request._id} className="rounded-xl bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-blue-700">{request.requestNumber} · {request.status.replace(/_/g, ' ')}</p>
                    <h2 className="mt-1 text-xl font-bold text-slate-800">{request.serviceName}</h2>
                    <p className="mt-1 text-slate-600">{request.customerId?.name} · {request.customerId?.email}</p>
                  </div>
                  {!['quoted', 'cancelled', 'completed'].includes(request.status) && (
                    <button onClick={() => startQuotation(request)} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white">
                      Prepare quotation
                    </button>
                  )}
                  {request.status === 'quoted' && (
                    <button
                      type="button"
                      onClick={() => markWorkCompleted(request)}
                      disabled={updatingRequestId === request._id}
                      className="rounded-lg bg-green-600 px-4 py-2 font-semibold text-white disabled:cursor-wait disabled:opacity-50"
                    >
                      {updatingRequestId === request._id ? 'Updating...' : 'Work completed'}
                    </button>
                  )}
                </div>
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  <div className="rounded-lg bg-slate-50 p-4">
                    <p><strong>Quantity:</strong> {request.quantity}</p>
                    <p className="mt-2"><strong>Required by:</strong> {request.requiredDate ? new Date(request.requiredDate).toLocaleDateString() : 'Not specified'}</p>
                    <p className="mt-2"><strong>Priority:</strong> <span className="capitalize">{request.priority}</span></p>
                    {request.preferredBudget != null && <p className="mt-2"><strong>Preferred budget:</strong> {money(request.preferredBudget)}</p>}
                  </div>
                  <div>
                    <p className="font-semibold text-slate-700">Service description</p>
                    <p className="mt-1 whitespace-pre-wrap text-slate-600">{request.description}</p>
                    <p className="mt-3 font-semibold text-slate-700">Detailed requirements</p>
                    <p className="mt-1 whitespace-pre-wrap text-slate-600">{request.detailedRequirements || 'None provided'}</p>
                    {request.additionalNotes && <p className="mt-3"><strong>Additional notes:</strong> {request.additionalNotes}</p>}
                    {request.referenceFiles?.length > 0 && (
                      <div className="mt-3">
                        <strong>Reference files:</strong>
                        <ul className="mt-1 flex flex-wrap gap-2">
                          {request.referenceFiles.map(file => (
                            <li key={file._id}>
                              <button type="button" onClick={() => downloadReference(request, file)} className="text-blue-700 underline">
                                {file.fileName}
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
                {request.statusHistory?.length > 0 && (
                  <div className="mt-4 border-t pt-3 text-sm text-slate-600">
                    <strong>Status history:</strong>                     {request.statusHistory.map(entry =>
                      `${entry.status.replace(/_/g, ' ')} by ${entry.by?.name || 'user'} (${new Date(entry.at).toLocaleString()})`
                    ).join(' · ')}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default StaffServiceRequests
