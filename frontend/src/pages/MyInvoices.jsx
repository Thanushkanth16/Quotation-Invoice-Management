
import { useEffect, useState } from 'react'
import API from '../services/api'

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
      partially_paid: 'bg-orange-100 text-orange-700',
      paid: 'bg-green-100 text-green-700',
      overdue: 'bg-red-100 text-red-700',
      cancelled: 'bg-gray-100 text-gray-700'
    }

    return styles[status] || 'bg-gray-100 text-gray-700'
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
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">
          My Invoices
        </h1>

        <p className="mt-1 text-gray-500">
          View your invoices and payment details.
        </p>
      </div>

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
          <div className="overflow-x-auto rounded-xl bg-white shadow">
            <table className="w-full min-w-[1050px] text-left">
              <thead className="bg-gray-100 text-sm text-gray-600">
                <tr>
                  <th className="p-4">Invoice Number</th>
                  <th className="p-4">Date</th>
                  <th className="p-4">Total Amount</th>
                  <th className="p-4">Paid Amount</th>
                  <th className="p-4">Balance</th>
                  <th className="p-4">Due Date</th>
                  <th className="p-4">Status</th>
                </tr>
              </thead>

              <tbody>
                {invoices.map((invoice) => (
                  <tr
                    key={invoice._id}
                    className="border-t border-gray-100"
                  >
                    <td className="p-4 font-medium text-gray-800">
                      {invoice.invoiceNumber}
                    </td>

                    <td className="p-4 text-gray-600">
                      {new Date(invoice.createdAt).toLocaleDateString()}
                    </td>

                    <td className="p-4 font-medium text-gray-800">
                      LKR {formatAmount(invoice.total)}
                    </td>

                    <td className="p-4 text-green-700">
                      LKR {formatAmount(invoice.paidAmount)}
                    </td>

                    <td className="p-4 font-medium text-orange-700">
                      LKR {formatAmount(invoice.balance)}
                    </td>

                    <td className="p-4 text-gray-600">
                      {new Date(invoice.dueDate).toLocaleDateString()}
                    </td>

                    <td className="p-4">
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${getStatusStyle(invoice.status)}`}>
                        {formatStatus(invoice.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  )
}

export default MyInvoices
