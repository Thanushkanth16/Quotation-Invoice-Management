
import { useEffect, useState } from 'react'
import API from '../services/api'

function MyQuotations() {
  const [quotations, setQuotations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const fetchMyQuotations = async () => {
      try {
        const response = await API.get('/quotations')
        setQuotations(response.data.quotations || [])
      } catch (err) {
        setError(
          err.response?.data?.message ||
          'Failed to load your quotations'
        )
      } finally {
        setLoading(false)
      }
    }

    fetchMyQuotations()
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
      sent: 'bg-blue-100 text-blue-700',
      accepted: 'bg-green-100 text-green-700',
      rejected: 'bg-red-100 text-red-700'
    }

    return styles[status] || 'bg-gray-100 text-gray-700'
  }

  if (loading) {
    return (
      <div className="p-6 text-center text-gray-600">
        Loading your quotations...
      </div>
    )
  }

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">
          My Quotations
        </h1>
        <p className="mt-1 text-gray-500">
          View your quotations and their current status.
        </p>
      </div>

      {error && (
        <div className="mb-4 rounded-lg bg-red-100 p-4 text-red-700">
          {error}
        </div>
      )}

      {!error && quotations.length === 0 ? (
        <div className="rounded-xl bg-white p-8 text-center shadow">
          <h2 className="text-lg font-semibold text-gray-700">
            No Quotations Found
          </h2>
          <p className="mt-2 text-gray-500">
            You do not have any quotations yet.
          </p>
        </div>
      ) : (
        !error && (
          <div className="overflow-x-auto rounded-xl bg-white shadow">
            <table className="w-full min-w-[750px] text-left">
              <thead className="bg-gray-100 text-sm text-gray-600">
                <tr>
                  <th className="p-4">Quotation Number</th>
                  <th className="p-4">Date</th>
                  <th className="p-4">Total Amount</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Approval</th>
                </tr>
              </thead>

              <tbody>
                {quotations.map((quotation) => (
                  <tr
                    key={quotation._id}
                    className="border-t border-gray-100"
                  >
                    <td className="p-4 font-medium text-gray-800">
                      {quotation.quotationNumber}
                    </td>

                    <td className="p-4 text-gray-600">
                      {new Date(quotation.createdAt).toLocaleDateString()}
                    </td>

                    <td className="p-4 font-medium text-gray-800">
                      LKR {formatAmount(quotation.total)}
                    </td>

                    <td className="p-4">
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${getStatusStyle(quotation.status)}`}>
                        {formatStatus(quotation.status)}
                      </span>
                    </td>

                    <td className="p-4 text-gray-600">
                      {formatStatus(quotation.managerApproval)}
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

export default MyQuotations