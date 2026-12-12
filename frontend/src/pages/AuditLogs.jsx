import { useEffect, useState } from 'react'
import API from '../services/api'

const getEntityReference = log => {
  const details = log.details || {}
  const entityType = String(log.entityType || '').toLowerCase()
  const numberKey = {
    service_request: 'requestNumber',
    quotation: 'quotationNumber',
    invoice: 'invoiceNumber',
    payment: 'invoiceNumber'
  }[entityType]
  return details[numberKey] || String(log.entityId).slice(-8)
}

function AuditLogs() {
  const [logs, setLogs] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const loadLogs = async () => {
      try {
        const { data } = await API.get('/audit-logs')
        setLogs(data.logs || [])
      } catch (err) {
        setError(err.response?.data?.message || 'Unable to load audit history')
      } finally {
        setLoading(false)
      }
    }
    loadLogs()
  }, [])

  return (
    <main className="min-h-screen bg-slate-100 p-5 md:p-10">
      <div className="mx-auto max-w-7xl">
        <h1 className="text-3xl font-bold text-slate-800">Audit History</h1>
        <p className="mt-2 text-slate-500">Recent workflow actions recorded by the system.</p>
        {error && <p className="mt-5 rounded-lg bg-red-100 p-4 text-red-700">{error}</p>}
        <section className="mt-6 overflow-x-auto rounded-xl bg-white shadow-sm">
          {loading ? <p className="p-6 text-slate-500">Loading audit history...</p> : logs.length === 0 ? (
            <p className="p-6 text-slate-500">No audit activity recorded.</p>
          ) : (
            <table className="w-full min-w-[800px] text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr><th className="p-4">Time</th><th className="p-4">Actor</th><th className="p-4">Action</th><th className="p-4">Entity</th><th className="p-4">Details</th></tr>
              </thead>
              <tbody>
                {logs.map(log => (
                  <tr key={log._id} className="border-t">
                    <td className="p-4">{new Date(log.createdAt).toLocaleString()}</td>
                    <td className="p-4">{log.actor?.name || 'Unknown'} ({log.actor?.role || '-'})</td>
                    <td className="p-4 font-medium">{log.action}</td>
                    <td className="p-4">{log.entityType} · {getEntityReference(log)}</td>
                    <td className="max-w-md p-4"><pre className="whitespace-pre-wrap break-words text-xs">{JSON.stringify(log.details || {}, null, 2)}</pre></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </main>
  )
}

export default AuditLogs
