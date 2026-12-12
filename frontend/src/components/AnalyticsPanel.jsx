import { useEffect, useMemo, useState } from 'react'
import API from '../services/api'

const chartColors = ['#3269c6', '#62a1ef', '#78c6b5', '#f0b35d', '#dd7382', '#7a78d1', '#9cb2ca', '#4b8b83']
const rangeOptions = [
  ['week', 'Last 7 days'],
  ['month', 'Last 30 days'],
  ['quarter', 'Last 3 months'],
  ['year', 'Last 12 months']
]

function colorForLabel(label, index) {
  const normalized = label.toLowerCase()
  if (/reject|overdue|fail|cancel|inactive/.test(normalized)) return '#d96b78'
  if (/pending|draft|review|clarification|unpaid|verifying|awaiting/.test(normalized)) return '#e5a749'
  if (/paid|approved|accepted|verified|complete|active/.test(normalized)) return '#3f9f7b'
  return chartColors[index % chartColors.length]
}

function formatValue(value, format) {
  if (format === 'currency') {
    return `LKR ${Number(value || 0).toLocaleString('en-LK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`
  }
  return Number(value || 0).toLocaleString()
}

function DonutChart({ items, title }) {
  const [selected, setSelected] = useState(null)
  const total = items.reduce((sum, item) => sum + item.value, 0)
  const circumference = 2 * Math.PI * 37
  let accumulated = 0

  return (
    <div className="analytics-donut-layout">
      <svg className="analytics-donut" viewBox="0 0 100 100" role="img" aria-label={title}>
        <circle cx="50" cy="50" r="37" fill="none" stroke="#edf2f9" strokeWidth="13" />
        {total > 0 && items.map((item, index) => {
          const length = (item.value / total) * circumference
          const offset = accumulated
          accumulated += length
          return (
            <circle
              key={item.label}
              cx="50"
              cy="50"
              r="37"
              fill="none"
              stroke={colorForLabel(item.label, index)}
              strokeWidth="13"
              strokeDasharray={`${length} ${circumference - length}`}
              strokeDashoffset={-offset}
              opacity={selected === null || selected === index ? 1 : 0.3}
              transform="rotate(-90 50 50)"
            >
              <title>{`${item.label}: ${item.value.toLocaleString()}`}</title>
            </circle>
          )
        })}
        <text x="50" y="48" textAnchor="middle" className="analytics-donut-total">{total.toLocaleString()}</text>
        <text x="50" y="60" textAnchor="middle" className="analytics-donut-caption">total</text>
      </svg>
      <div className="analytics-legend">
        {items.map((item, index) => (
          <button
            type="button"
            className={`analytics-legend-item${selected === index ? ' is-selected' : ''}`}
            key={item.label}
            onClick={() => setSelected(selected === index ? null : index)}
            aria-pressed={selected === index}
          >
            <span className="analytics-legend-swatch" style={{ backgroundColor: colorForLabel(item.label, index) }} />
            <span className="analytics-legend-label">{item.label}</span>
            <strong>{item.value.toLocaleString()}</strong>
          </button>
        ))}
      </div>
    </div>
  )
}

function TrendChart({ items, line = false, title }) {
  const width = 620
  const height = 220
  const padding = { top: 16, right: 12, bottom: 38, left: 48 }
  const plotWidth = width - padding.left - padding.right
  const plotHeight = height - padding.top - padding.bottom
  const maxValue = Math.max(1, ...items.map(item => item.value))
  const points = items.map((item, index) => {
    const x = padding.left + (items.length < 2 ? plotWidth / 2 : (index / (items.length - 1)) * plotWidth)
    const y = padding.top + plotHeight - (item.value / maxValue) * plotHeight
    return { ...item, x, y }
  })
  const step = items.length > 12 ? Math.ceil(items.length / 6) : 1

  return (
    <svg className="analytics-trend" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title}>
      {[0, 0.33, 0.66, 1].map(fraction => {
        const y = padding.top + plotHeight * fraction
        const value = Math.round(maxValue * (1 - fraction))
        return (
          <g key={fraction}>
            <line x1={padding.left} y1={y} x2={width - padding.right} y2={y} className="analytics-gridline" />
            <text x={padding.left - 8} y={y + 3} textAnchor="end" className="analytics-axis-label">{value.toLocaleString()}</text>
          </g>
        )
      })}
      {line ? (
        <>
          {points.length > 1 && <polyline points={points.map(point => `${point.x},${point.y}`).join(' ')} className="analytics-line" />}
          {points.map(point => (
            <circle key={point.label} cx={point.x} cy={point.y} r="3.5" className="analytics-line-point">
              <title>{`${point.label}: ${point.value.toLocaleString()}`}</title>
            </circle>
          ))}
        </>
      ) : points.map((point, index) => {
        const slot = plotWidth / Math.max(points.length, 1)
        const barWidth = Math.max(3, Math.min(20, slot * 0.58))
        const barHeight = Math.max(point.value > 0 ? 2 : 0, padding.top + plotHeight - point.y)
        return (
          <g key={point.label}>
            <rect
              x={point.x - barWidth / 2}
              y={point.y}
              width={barWidth}
              height={barHeight}
              rx="3"
              className="analytics-bar"
            >
              <title>{`${point.label}: ${point.value.toLocaleString()}`}</title>
            </rect>
            {index % step === 0 && (
              <text x={point.x} y={height - 12} textAnchor="middle" className="analytics-axis-label">{point.label}</text>
            )}
          </g>
        )
      })}
      {line && points.map((point, index) => index % step === 0 && (
        <text key={point.label} x={point.x} y={height - 12} textAnchor="middle" className="analytics-axis-label">{point.label}</text>
      ))}
    </svg>
  )
}

function AnalyticsPanel({ section, showSummary = true }) {
  const [range, setRange] = useState('month')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const rangeLabel = useMemo(() => rangeOptions.find(([value]) => value === range)?.[1] || '', [range])
  const hasCurrentData = data?.section === section && data?.range === range

  useEffect(() => {
    let active = true
    const loadAnalytics = async () => {
      try {
        setLoading(true)
        setError('')
        const response = await API.get(`/analytics/${section}`, { params: { range } })
        if (active) {
          setData(response.data)
          setError('')
        }
      } catch (requestError) {
        if (active) {
          setError(requestError.response?.data?.message || 'Unable to load analytics')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    loadAnalytics()
    const refresh = () => loadAnalytics()
    window.addEventListener('qi-data-updated', refresh)
    const timer = window.setInterval(loadAnalytics, 60000)
    return () => {
      active = false
      window.removeEventListener('qi-data-updated', refresh)
      window.clearInterval(timer)
    }
  }, [range, section])

  return (
    <section className="analytics-panel" aria-label={`${section} analytics`}>
      <div className="analytics-panel-header">
        <div>
          <p className="page-eyebrow">Live Business Intelligence & Performance Insights</p>
          <h2>Analytics overview</h2>
          <p>Database-backed results for {rangeLabel.toLowerCase()}.</p>
        </div>
        <label className="analytics-range-control">
          <span>Time range</span>
          <select value={range} onChange={event => setRange(event.target.value)} aria-label="Analytics time range">
            {rangeOptions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </select>
        </label>
      </div>

      {error && <p className="page-alert page-alert-error" role="alert">{error}</p>}
      {loading && !hasCurrentData ? (
        <div className="analytics-loading"><span className="loading-spinner" /> Loading live analytics…</div>
      ) : hasCurrentData ? (
        <>
          {showSummary && (
            <div className="analytics-metrics">
              {data.summary.map(metric => (
                <article className="analytics-metric-card" key={metric.key}>
                  <span>{metric.label}</span>
                  <strong>{formatValue(metric.value, metric.format)}</strong>
                </article>
              ))}
            </div>
          )}
          <div className="analytics-chart-grid">
            {data.charts.map(chart => {
              const chartTotal = chart.items.reduce((sum, item) => sum + item.value, 0)
              return (
                <article className="analytics-chart-card" key={chart.key}>
                  <div className="analytics-chart-heading">
                    <h3>{chart.title}</h3>
                    <span>{chart.type === 'donut' ? 'All records' : rangeLabel}</span>
                  </div>
                  {chartTotal === 0 ? (
                    <p className="analytics-empty">No data available for this time range.</p>
                  ) : chart.type === 'donut' ? (
                    <DonutChart items={chart.items} title={chart.title} />
                  ) : (
                    <TrendChart items={chart.items} line={chart.type === 'line'} title={chart.title} />
                  )}
                </article>
              )
            })}
          </div>
        </>
      ) : null}
    </section>
  )
}

export default AnalyticsPanel
