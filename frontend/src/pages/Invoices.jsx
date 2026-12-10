
import { useEffect, useState } from 'react'
import API from '../services/api'

const emptyItem = {
  description: '',
  quantity: 1,
  unitPrice: 0
}

const emptyForm = {
  customerId: '',
  quotationId: '',
  items: [{ ...emptyItem }],
  discountRate: 0,
  taxRate: 0,
  dueDate: ''
}

function Invoices() {
  const [invoices, setInvoices] = useState([])
  const [customers, setCustomers] = useState([])
  const [quotations, setQuotations] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    setLoading(true)
    setError('')

    try {
      const [invoiceRes, customerRes, quotationRes] = await Promise.all([
        API.get('/invoices'),
        API.get('/customers'),
        API.get('/quotations')
      ])

      setInvoices(invoiceRes.data.invoices || [])
      setCustomers(customerRes.data.customers || [])
      setQuotations(quotationRes.data.quotations || [])
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load invoice data')
    } finally {
      setLoading(false)
    }
  }

  const formatMoney = (value) => {
    const number = Number(value?.$numberDecimal ?? value ?? 0)

    return `LKR ${number.toLocaleString('en-LK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`
  }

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

  const discountAmount = subtotal * Number(form.discountRate || 0) / 100
  const taxableAmount = subtotal - discountAmount
  const taxAmount = taxableAmount * Number(form.taxRate || 0) / 100
  const total = taxableAmount + taxAmount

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

  const addItem = () => {
    setForm((prev) => ({
      ...prev,
      items: [...prev.items, { ...emptyItem }]
    }))
  }

  const removeItem = (index) => {
    if (form.items.length === 1) return

    setForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index)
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

    if (!form.customerId) {
      setError('Please select a customer')
      return
    }

    if (!form.dueDate) {
      setError('Please select a due date')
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
      discountRate: Number(form.discountRate),
      taxRate: Number(form.taxRate),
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
      discountRate: Number(invoice.discountRate?.$numberDecimal ?? invoice.discountRate ?? 0),
      taxRate: Number(invoice.taxRate?.$numberDecimal ?? invoice.taxRate ?? 0),
      dueDate: invoice.dueDate
        ? new Date(invoice.dueDate).toISOString().slice(0, 10)
        : ''
    })

    setError('')
    setMessage('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleIssue = async (id) => {
    if (!window.confirm('Are you sure you want to issue this invoice?')) return

    setError('')
    setMessage('')

    try {
      await API.patch(`/invoices/${id}/issue`)
      setMessage('Invoice issued successfully')
      await fetchData()
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to issue invoice')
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

  const today = new Date().toISOString().slice(0, 10)

  return (
    <div className="min-h-screen bg-slate-100 p-6 md:p-10 md:ml-64">
      <div className="mx-auto max-w-7xl">

        <header className="mb-8">
          <h1 className="text-3xl font-bold text-slate-800">
            Invoice Management
          </h1>
          <p className="mt-2 text-slate-500">
            Create, manage and issue customer invoices.
          </p>
        </header>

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

        <section className="mb-8 rounded-xl bg-white p-6 shadow-sm">
          <h2 className="mb-6 text-xl font-bold text-slate-800">
            {editingId ? 'Edit Invoice' : 'Create New Invoice'}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-6">

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Select Quotation (Optional)
                </label>

                <select
                  value={form.quotationId}
                  onChange={handleQuotationChange}
                  disabled={!!editingId}
                  className="w-full rounded-lg border border-slate-300 p-3 outline-none focus:border-blue-500"
                >
                  <option value="">Create without quotation</option>
                  {quotations.map((quotation) => (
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
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-bold text-slate-800">Invoice Items</h3>
                <button
                  type="button"
                  onClick={addItem}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  + Add Item
                </button>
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
                        required
                        placeholder="Service description"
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
                        value={item.quantity}
                        onChange={(e) => handleItemChange(index, 'quantity', e.target.value)}
                        required
                        className="w-full rounded-lg border border-slate-300 p-3"
                      />
                    </div>

                    <div className="md:col-span-3">
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Unit Price (LKR)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.unitPrice}
                        onChange={(e) => handleItemChange(index, 'unitPrice', e.target.value)}
                        required
                        className="w-full rounded-lg border border-slate-300 p-3"
                      />
                    </div>

                    <div className="flex items-end md:col-span-2">
                      <button
                        type="button"
                        onClick={() => removeItem(index)}
                        disabled={form.items.length === 1}
                        className="w-full rounded-lg bg-red-100 px-3 py-3 font-semibold text-red-600 hover:bg-red-200 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Remove
                      </button>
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

            <div className="grid gap-5 md:grid-cols-3">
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
                  min={today}
                  value={form.dueDate}
                  onChange={handleChange}
                  required
                  className="w-full rounded-lg border border-slate-300 p-3"
                />
              </div>
            </div>

            <div className="ml-auto max-w-sm rounded-xl bg-slate-50 p-5">
              <h3 className="mb-4 font-bold text-slate-800">Invoice Summary</h3>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Subtotal</span>
                  <span>{formatMoney(subtotal)}</span>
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
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-slate-100 text-slate-600">
                  <tr>
                    <th className="p-4">Invoice No.</th>
                    <th className="p-4">Customer</th>
                    <th className="p-4">Total</th>
                    <th className="p-4">Paid</th>
                    <th className="p-4">Balance</th>
                    <th className="p-4">Due Date</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Actions</th>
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

                      <td className="p-4">{formatMoney(invoice.total)}</td>
                      <td className="p-4">{formatMoney(invoice.paidAmount)}</td>
                      <td className="p-4">{formatMoney(invoice.balance)}</td>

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

                      <td className="p-4">
                        <div className="flex flex-wrap gap-2">
                          {invoice.status === 'draft' && (
                            <>
                              <button
                                onClick={() => handleEdit(invoice)}
                                className="rounded bg-blue-100 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-200"
                              >
                                Edit
                              </button>

                              <button
                                onClick={() => handleIssue(invoice._id)}
                                className="rounded bg-green-100 px-3 py-2 text-xs font-semibold text-green-700 hover:bg-green-200"
                              >
                                Issue
                              </button>

                              <button
                                onClick={() => handleDelete(invoice._id)}
                                className="rounded bg-red-100 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-200"
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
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

export default Invoices
