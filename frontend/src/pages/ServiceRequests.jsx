import { useEffect, useState } from 'react'
import API from '../services/api'

const emptyForm = {
  serviceName: '',
  quantity: 1,
  description: '',
  detailedRequirements: '',
  priority: 'medium',
  additionalNotes: ''
}

const fieldClass = 'mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100'

function ServiceRequests() {
  const [requests, setRequests] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [expandedId, setExpandedId] = useState(null)
  const [referenceFiles, setReferenceFiles] = useState([])

  const fetchRequests = async () => {
    try {
      const response = await API.get('/service-requests')
      setRequests(response.data.requests || [])
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load service requests')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    const loadRequests = async () => {
      try {
        const response = await API.get('/service-requests')
        if (active) setRequests(response.data.requests || [])
      } catch (err) {
        if (active) setError(err.response?.data?.message || 'Failed to load service requests')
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

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setMessage('')
    if (form.serviceName.trim().length < 2 || form.serviceName.trim().length > 120) {
      setError('Service name must be between 2 and 120 characters')
      return
    }
    if (!Number.isSafeInteger(Number(form.quantity)) || Number(form.quantity) < 1) {
      setError('Quantity must be a whole number greater than zero')
      return
    }
    if (!form.description.trim() || form.description.trim().length > 2000) {
      setError('Service description is required and must be 2,000 characters or fewer')
      return
    }
    if (form.detailedRequirements.length > 5000 || form.additionalNotes.length > 2000) {
      setError('Requirements must be 5,000 characters or fewer and notes 2,000 characters or fewer')
      return
    }
    try {
      setSubmitting(true)
      const payload = new FormData()
      Object.entries(form).forEach(([key, value]) => payload.append(key, value))
      referenceFiles.forEach(file => payload.append('referenceFiles', file))
      await API.post('/service-requests', payload)
      setForm(emptyForm)
      setReferenceFiles([])
      setMessage('Service request submitted successfully')
      await fetchRequests()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit service request')
    } finally {
      setSubmitting(false)
    }
  }

  const handleReferenceFileChange = (event) => {
    const files = Array.from(event.target.files || [])
    const validTypes = new Set(['application/pdf', 'image/jpeg', 'image/png'])
    if (files.length > 5) {
      setError('You can attach up to five reference files')
      setReferenceFiles([])
      event.target.value = ''
      return
    }
    if (files.some(file => !validTypes.has(file.type) || file.size > 2 * 1024 * 1024)) {
      setError('Each reference file must be a PDF, JPG or PNG no larger than 2 MB')
      setReferenceFiles([])
      event.target.value = ''
      return
    }
    setError('')
    setReferenceFiles(files)
  }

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

  const cancelRequest = async (id) => {
    if (!window.confirm('Cancel this service request?')) return
    try {
      await API.patch(`/service-requests/${id}/cancel`)
      setMessage('Service request cancelled')
      await fetchRequests()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to cancel service request')
    }
  }

  const formatStatus = (status) => status
    ? status.replace(/_/g, ' ').replace(/\b\w/g, char => char.toUpperCase())
    : 'Unknown'

  return (
    <div className="min-h-screen bg-slate-100 p-5 md:p-10">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-3xl font-bold text-slate-800">Service Requests</h1>
        <p className="mt-2 text-slate-500">Submit and track your service requirements.</p>

        {message && <div className="mt-6 rounded-lg bg-green-100 p-4 text-green-700">{message}</div>}
        {error && <div role="alert" className="mt-6 rounded-lg bg-red-100 p-4 text-red-700">{error}</div>}

        <form onSubmit={handleSubmit} className="mt-6 rounded-xl bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-bold text-slate-800">New Request</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">
              Service name
              <input className={fieldClass} placeholder="e.g. Equipment installation" value={form.serviceName} onChange={e => setForm({...form, serviceName: e.target.value})} minLength={2} maxLength={120} required />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Quantity
              <input className={fieldClass} type="number" min="1" step="1" placeholder="1" value={form.quantity} onChange={e => setForm({...form, quantity: e.target.value})} required />
            </label>
            <label className="text-sm font-semibold text-slate-700 md:col-span-2">
              Service description
              <textarea className={`${fieldClass} min-h-24`} placeholder="Describe the service you need" value={form.description} onChange={e => setForm({...form, description: e.target.value})} maxLength={2000} required />
            </label>
            <label className="text-sm font-semibold text-slate-700 md:col-span-2">
              Detailed requirements <span className="font-normal text-slate-400">(optional)</span>
              <textarea className={`${fieldClass} min-h-24`} placeholder="Add specifications or constraints" value={form.detailedRequirements} onChange={e => setForm({...form, detailedRequirements: e.target.value})} maxLength={5000} />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Priority
              <select className={fieldClass} value={form.priority} onChange={e => setForm({...form, priority: e.target.value})} required>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Additional notes <span className="font-normal text-slate-400">(optional)</span>
              <textarea className={`${fieldClass} min-h-24`} placeholder="Anything else we should know" value={form.additionalNotes} onChange={e => setForm({...form, additionalNotes: e.target.value})} maxLength={2000} />
            </label>
            <label className="rounded-lg border p-3 text-sm text-slate-600 md:col-span-2">
              Reference files (PDF, JPG or PNG; up to 5 files, 2 MB each)
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                multiple
                onChange={handleReferenceFileChange}
                className="mt-2 block w-full"
              />
            </label>
          </div>
          <button disabled={submitting} className="mt-5 rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
            {submitting ? 'Submitting...' : 'Submit Request'}
          </button>
        </form>

        <section className="mt-8 overflow-x-auto rounded-xl bg-white shadow-sm">
          {loading ? <p className="p-6 text-slate-500">Loading requests...</p> : (
            <table className="w-full min-w-[800px] text-left text-sm">
              <thead className="bg-slate-50"><tr><th className="p-4">Request</th><th className="p-4">Service</th><th className="p-4">Priority</th><th className="p-4">Status</th><th className="p-4">Actions</th></tr></thead>
              <tbody>{requests.map(request => (
                <tr key={request._id} className="border-t">
                  <td className="p-4 font-medium">{request.requestNumber}</td>
                  <td className="p-4">{request.serviceName}</td>
                  <td className="p-4 capitalize">{request.priority}</td>
                  <td className="p-4">{formatStatus(request.status)}</td>
                  <td className="p-4">
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => setExpandedId(expandedId === request._id ? null : request._id)}
                        className="rounded bg-slate-100 px-3 py-2 text-slate-700"
                      >
                        {expandedId === request._id ? 'Hide' : 'Details'}
                      </button>
                      {['submitted', 'under_review', 'clarification_needed'].includes(request.status) &&
                        <button onClick={() => cancelRequest(request._id)} className="rounded bg-red-100 px-3 py-2 text-red-700">Cancel</button>}
                    </div>
                  </td>
                </tr>
              ))}
              {requests.map(request => expandedId === request._id && (
                <tr key={`${request._id}-details`} className="border-t bg-slate-50">
                  <td colSpan="5" className="p-5">
                    <p><strong>Description:</strong> {request.description}</p>
                    <p className="mt-2 whitespace-pre-wrap"><strong>Requirements:</strong> {request.detailedRequirements || 'None provided'}</p>
                    {request.additionalNotes && <p className="mt-2"><strong>Additional notes:</strong> {request.additionalNotes}</p>}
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
                    {request.staffNotes && <p className="mt-3 rounded bg-amber-100 p-3 text-amber-900"><strong>Staff response:</strong> {request.staffNotes}</p>}
                    <p className="mt-3"><strong>Last updated:</strong> {new Date(request.updatedAt).toLocaleString()}</p>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  )
}

export default ServiceRequests
