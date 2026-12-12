
import { useEffect, useState } from 'react'
import API from '../services/api'

const emptyForm = {
  userId: '',
  name: '',
  email: '',
  phone: '',
  address: '',
}

function Customers() {
  const [customers, setCustomers] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const fetchCustomers = async () => {
    try {
      setLoading(true)
      const response = await API.get('/customers')
      setCustomers(response.data.customers || [])
      setError('')
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load customers')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    const loadCustomers = async () => {
      try {
        const response = await API.get('/customers')
        if (!active) return
        setCustomers(response.data.customers || [])
        setError('')
      } catch (err) {
        if (active) setError(err.response?.data?.message || 'Failed to load customers')
      } finally {
        if (active) setLoading(false)
      }
    }

    loadCustomers()
    return () => {
      active = false
    }
  }, [])

  const handleChange = (e) => {
    const value = e.target.name === 'phone'
      ? e.target.value.replace(/\D/g, '').slice(0, 10)
      : e.target.value
    setForm({
      ...form,
      [e.target.name]: value,
    })
  }

  const resetForm = () => {
    setForm(emptyForm)
    setEditingId(null)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setMessage('')
    const name = form.name.trim()
    const phone = form.phone.trim()
    const address = form.address.trim()
    if (name.length < 2 || name.length > 100) {
      setError('Customer name must be between 2 and 100 characters')
      return
    }
    if (phone && !/^\d{10}$/.test(phone)) {
      setError('Phone number must contain exactly 10 digits')
      return
    }
    if (!editingId && !phone) {
      setError('Phone number is required for a new customer profile')
      return
    }
    if (!editingId && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) {
      setError('Enter a valid customer email address')
      return
    }
    if (address.length > 500 || (!editingId && !address)) {
      setError('Address is required for new profiles and must be 500 characters or fewer')
      return
    }

    try {
      setSaving(true)
      setError('')
      setMessage('')

      if (editingId) {
        await API.put(`/customers/${editingId}`, {
          name,
          phone,
          address,
        })

        setMessage('Customer updated successfully')
      } else {
        await API.post('/customers', {
          userId: form.userId.trim(),
          name,
          email: form.email.trim().toLowerCase(),
          phone,
          address,
        })

        setMessage('Customer created successfully')
      }

      resetForm()
      await fetchCustomers()
    } catch (err) {
      setError(err.response?.data?.message || 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  const handleEdit = (customer) => {
    setEditingId(customer._id)

    setForm({
      userId: customer.userId?._id || customer.userId || '',
      name: customer.name || '',
      email: customer.email || '',
      phone: customer.phone || '',
      address: customer.address || '',
    })

    setMessage('')
    setError('')
  }

  const handleDelete = async (id) => {
    const confirmed = window.confirm(
      'Are you sure you want to delete this customer profile?'
    )

    if (!confirmed) return

    try {
      setError('')
      setMessage('')

      await API.delete(`/customers/${id}`)

      setMessage('Customer deleted successfully')
      await fetchCustomers()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete customer')
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-800">
            Customer Management
          </h1>
          <p className="mt-2 text-slate-500">
            Manage your customer information and profiles.
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-lg bg-red-100 p-3 text-red-700">
            {error}
          </div>
        )}

        {message && (
          <div className="mb-4 rounded-lg bg-green-100 p-3 text-green-700">
            {message}
          </div>
        )}

        <div className="mb-8 rounded-xl bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-semibold text-slate-800">
            {editingId ? 'Edit Customer' : 'Add New Customer'}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {!editingId && (
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Customer User ID
                  </label>
                  <input
                    type="text"
                    name="userId"
                    value={form.userId}
                    onChange={handleChange}
                    placeholder="Enter registered customer user ID"
                    minLength={24}
                    maxLength={24}
                    pattern="[a-fA-F0-9]{24}"
                    required
                    className="w-full rounded-xl border border-slate-300 p-3 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Full Name
                </label>
                <input
                  type="text"
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  placeholder="Enter customer name"
                  minLength={2}
                  maxLength={100}
                  pattern=".*\S.*"
                  required
                  className="w-full rounded-xl border border-slate-300 p-3 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Email Address
                </label>
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="Enter email address"
                  autoComplete="email"
                  maxLength={254}
                  required
                  disabled={Boolean(editingId)}
                  className="w-full rounded-xl border border-slate-300 p-3 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Phone Number
                </label>
                <input
                  type="tel"
                  name="phone"
                  value={form.phone}
                  onChange={handleChange}
                  placeholder="Enter 10-digit phone number"
                  inputMode="numeric"
                  minLength={10}
                  maxLength={10}
                  pattern="[0-9]{10}"
                  required={!editingId}
                  className="w-full rounded-xl border border-slate-300 p-3 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Address
                </label>
                <input
                  type="text"
                  name="address"
                  value={form.address}
                  onChange={handleChange}
                  placeholder="Enter address"
                  maxLength={500}
                  required={!editingId}
                  className="w-full rounded-xl border border-slate-300 p-3 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
              </div>
            </div>

            <div className="mt-5 flex gap-3">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-5 py-3 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving
                  ? 'Saving...'
                  : editingId
                    ? 'Update Customer'
                    : 'Add Customer'}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg bg-slate-200 px-5 py-3 font-medium text-slate-700 hover:bg-slate-300"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>

        <div className="overflow-hidden rounded-xl bg-white shadow-sm">
          <div className="flex items-center justify-between border-b p-6">
            <h2 className="text-xl font-semibold text-slate-800">
              Customer List
            </h2>
            <span className="rounded-full bg-blue-100 px-3 py-1 text-sm font-medium text-blue-700">
              {customers.length} Customers
            </span>
          </div>

          {loading ? (
            <p className="p-6 text-slate-500">Loading customers...</p>
          ) : customers.length === 0 ? (
            <p className="p-6 text-slate-500">No customers found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-sm text-slate-600">
                  <tr>
                    <th className="p-4">Name</th>
                    <th className="p-4">Email</th>
                    <th className="p-4">Phone</th>
                    <th className="p-4">Address</th>
                    <th className="p-4">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {customers.map((customer) => (
                    <tr key={customer._id} className="border-t">
                      <td className="p-4 font-medium text-slate-800">
                        {customer.name}
                      </td>
                      <td className="p-4 text-slate-600">
                        {customer.email}
                      </td>
                      <td className="p-4 text-slate-600">
                        {customer.phone || '-'}
                      </td>
                      <td className="p-4 text-slate-600">
                        {customer.address || '-'}
                      </td>
                      <td className="p-4">
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleEdit(customer)}
                            className="rounded-md bg-amber-100 px-3 py-2 text-sm font-medium text-amber-700 hover:bg-amber-200"
                          >
                            Edit
                          </button>

                          <button
                            onClick={() => handleDelete(customer._id)}
                            className="rounded-md bg-red-100 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-200"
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

export default Customers
