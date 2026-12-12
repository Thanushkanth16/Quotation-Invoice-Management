
import { useEffect, useState } from 'react'
import API from '../services/api'

function MyQuotations() {
  const [quotations, setQuotations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [expandedId, setExpandedId] = useState(null)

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
    const refreshTimer = window.setInterval(fetchMyQuotations, 15000)
    return () => window.clearInterval(refreshTimer)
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

  const handleDecision = async (quotationId, decision) => {
    const reason = decision === 'reject'
      ? window.prompt('Enter a rejection reason:')?.trim()
      : ''
    if (decision === 'reject' && !reason) {
      setError('A rejection reason is required')
      return
    }

    try {
      setError('')
      await API.patch(`/quotations/${quotationId}/${decision}`, decision === 'reject' ? { reason } : {})
      await refreshQuotations()
    } catch (err) {
      setError(err.response?.data?.message || `Failed to ${decision} quotation`)
    }
  }

  const refreshQuotations = async () => {
    const response = await API.get('/quotations')
    setQuotations(response.data.quotations || [])
  }

  const downloadPdf = async (quotation) => {
    try {
      const response = await API.get(`/quotations/${quotation._id}/pdf`, { responseType: 'blob' })
      const url = window.URL.createObjectURL(response.data)
      const link = document.createElement('a')
      link.href = url
      link.download = `${quotation.quotationNumber}.pdf`
      link.click()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to download quotation PDF')
    }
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
                  <th className="p-4">Actions</th>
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
                    <td className="p-4">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setExpandedId(expandedId === quotation._id ? null : quotation._id)}
                          className="rounded bg-slate-100 px-3 py-2 text-slate-700"
                        >
                          {expandedId === quotation._id ? 'Hide details' : 'Details'}
                        </button>
                        {quotation.status === 'sent' && quotation.managerApproval === 'pending' && (
                          <>
                          <button
                            type="button"
                            onClick={() => handleDecision(quotation._id, 'accept')}
                            className="rounded bg-green-100 px-3 py-2 text-green-700 hover:bg-green-200"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDecision(quotation._id, 'reject')}
                            className="rounded bg-red-100 px-3 py-2 text-red-700 hover:bg-red-200"
                          >
                            Reject
                          </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => downloadPdf(quotation)}
                          className="rounded bg-blue-100 px-3 py-2 text-blue-700"
                        >
                          PDF
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {quotations.map(quotation => expandedId === quotation._id && (
                  <tr key={`${quotation._id}-details`} className="border-t bg-gray-50">
                    <td colSpan="6" className="p-5">
                      {quotation.serviceRequestId && (
                        <div className="mb-4">
                          <h3 className="font-semibold text-gray-800">Related service request</h3>
                          <p className="mt-1">{quotation.serviceRequestId.requestNumber} · {quotation.serviceRequestId.serviceName} · Qty {quotation.serviceRequestId.quantity}</p>
                          <p className="mt-1 whitespace-pre-wrap text-gray-600">{quotation.serviceRequestId.description}</p>
                          <p className="mt-1 whitespace-pre-wrap text-gray-600">{quotation.serviceRequestId.detailedRequirements}</p>
                        </div>
                      )}
                      <h3 className="font-semibold text-gray-800">Quotation details</h3>
                      <ul className="mt-2 space-y-1">
                        {quotation.items.map((item, index) => (
                          <li key={`${quotation._id}-item-${index}`}>
                            {item.description} · Qty {item.quantity} · LKR {formatAmount(item.unitPrice)} each · LKR {formatAmount(item.amount)}
                          </li>
                        ))}
                      </ul>
                      <p className="mt-2">Subtotal: LKR {formatAmount(quotation.subtotal)}</p>
                      <p>Additional charges: LKR {formatAmount(quotation.additionalCharges)}</p>
                      <p>Discount: LKR {formatAmount(quotation.discountAmount)}</p>
                      <p>Tax: LKR {formatAmount(quotation.taxAmount)}</p>
                      <p className="font-bold">Total: LKR {formatAmount(quotation.total)}</p>
                      {quotation.validUntil && <p className="mt-1">Valid until: {new Date(quotation.validUntil).toLocaleDateString()}</p>}
                      {quotation.deliveryTime && <p className="mt-1">Delivery time: {quotation.deliveryTime}</p>}
                      {quotation.paymentTerms && <p className="mt-1 whitespace-pre-wrap">Payment terms: {quotation.paymentTerms}</p>}
                      {quotation.managerRejectionReason && <p className="mt-2 text-red-700">Manager response: {quotation.managerRejectionReason}</p>}
                      {quotation.rejectionReason && <p className="mt-2 text-red-700">Your rejection reason: {quotation.rejectionReason}</p>}
                      {quotation.approvalHistory?.length > 0 && (
                        <div className="mt-3">
                          <h4 className="font-semibold text-gray-800">Approval history</h4>
                          <ul className="mt-1 space-y-1 text-gray-600">
                            {quotation.approvalHistory.map((entry, index) => (
                              <li key={`${quotation._id}-history-${index}`}>
                                {formatStatus(entry.action)} by {entry.by?.name || 'user'} · {new Date(entry.at).toLocaleString()}
                                {entry.reason ? ` · Reason: ${entry.reason}` : ''}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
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