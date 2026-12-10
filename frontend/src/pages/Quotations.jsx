
import { useEffect, useState } from 'react'
import API from '../services/api'

const emptyItem = {
  description: '',
  quantity: 1,
  unitPrice: ''
}

const emptyForm = {
  customerId: '',
  items: [{ ...emptyItem }],
  discountRate: 0,
  taxRate: 0
}

function Quotations() {
  const [quotations, setQuotations] = useState([])
  const [customers, setCustomers] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const formatCurrency = (amount) => {
    const value = Number(amount?.$numberDecimal ?? amount ?? 0)
    return `LKR ${value.toLocaleString('en-LK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`
  }

  const fetchData = async () => {
    try {
      setLoading(true)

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
    fetchData()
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

    try {
      const payload = {
        customerId: form.customerId,
        items: form.items.map((item) => ({
          description: item.description.trim(),
          quantity: Number(item.quantity),
          unitPrice: Number(item.unitPrice)
        })),
        discountRate: Number(form.discountRate),
        taxRate: Number(form.taxRate)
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

  const handleEdit = (quotation) => {
    if (
      quotation.status !== 'draft' ||
      quotation.managerApproval !== 'pending'
    ) {
      setError('Only draft quotations can be edited')
      return
    }

    setForm({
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
    })

    setEditingId(quotation._id)
    setMessage('')
    setError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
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

  const calculatePreview = () => {
    const subtotal = form.items.reduce((total, item) => {
      return total + (
        Number(item.quantity || 0) * Number(item.unitPrice || 0)
      )
    }, 0)

    const discount = subtotal * Number(form.discountRate || 0) / 100
    const taxable = subtotal - discount
    const tax = taxable * Number(form.taxRate || 0) / 100

    return {
      subtotal,
      discount,
      tax,
      total: taxable + tax
    }
  }

  const preview = calculatePreview()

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

            <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2">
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
                            onClick={() => handleEdit(quotation)}
                            disabled={
                              quotation.status !== 'draft' ||
                              quotation.managerApproval !== 'pending'
                            }
                            className="rounded bg-yellow-100 px-3 py-2 text-yellow-700 hover:bg-yellow-200 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleDelete(quotation._id, quotation.status)
                            }
                            disabled={quotation.status !== 'draft'}
                            className="rounded bg-red-100 px-3 py-2 text-red-700 hover:bg-red-200 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Delete
                          </button>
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
