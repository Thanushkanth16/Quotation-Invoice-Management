const mongoose = require('mongoose')
const AuditLog = require('../models/AuditLog')
const Customer = require('../models/Customer')
const Invoice = require('../models/Invoice')
const Payment = require('../models/Payment')
const Quotation = require('../models/Quotation')
const ServiceRequest = require('../models/ServiceRequest')
const User = require('../models/User')

const ranges = {
  week: { days: 7, unit: 'day', format: '%Y-%m-%d' },
  month: { days: 30, unit: 'day', format: '%Y-%m-%d' },
  quarter: { months: 3, unit: 'month', format: '%Y-%m' },
  year: { months: 12, unit: 'month', format: '%Y-%m' }
}

const sectionRoles = {
  dashboard: ['admin', 'manager', 'staff', 'customer'],
  reports: ['admin', 'manager', 'staff'],
  requests: ['admin', 'manager', 'staff', 'customer'],
  quotations: ['admin', 'manager', 'staff', 'customer'],
  invoices: ['admin', 'manager', 'staff', 'customer'],
  payments: ['admin', 'manager', 'staff', 'customer'],
  customers: ['admin', 'manager', 'staff'],
  users: ['admin'],
  audit: ['admin']
}

const statusNames = {
  under_review: 'Under review',
  clarification_needed: 'Clarification needed',
  partially_paid: 'Partially paid',
  bank_transfer: 'Bank transfer',
  online: 'Online payment',
  completed: 'Completed'
}

const humanize = value => {
  const key = String(value || 'unknown')
  return statusNames[key] || key.replace(/_/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase())
}

const numeric = value => Number(value?.toString?.() ?? value ?? 0) || 0

const resolveRange = (range, now = new Date()) => {
  const config = ranges[range]
  if (!config) return null

  const end = new Date(now)
  let start
  const buckets = []

  if (config.unit === 'day') {
    const currentDay = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate())
    start = new Date(currentDay - (config.days - 1) * 86400000)
    for (let offset = 0; offset < config.days; offset += 1) {
      const date = new Date(start.getTime() + offset * 86400000)
      const key = date.toISOString().slice(0, 10)
      const label = range === 'week'
        ? date.toLocaleDateString('en', { weekday: 'short', timeZone: 'UTC' })
        : date.toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })
      buckets.push({ key, label })
    }
  } else {
    const currentMonth = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1)
    start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - config.months + 1, 1))
    for (let offset = 0; offset < config.months; offset += 1) {
      const date = new Date(Date.UTC(
        new Date(currentMonth).getUTCFullYear(),
        new Date(currentMonth).getUTCMonth() - config.months + 1 + offset,
        1
      ))
      const key = date.toISOString().slice(0, 7)
      const label = date.toLocaleDateString('en', { month: 'short', year: '2-digit', timeZone: 'UTC' })
      buckets.push({ key, label })
    }
  }

  return { range, start, end, buckets, format: config.format }
}

const addMetric = (key, label, value, format = 'number') => ({
  key,
  label,
  value: numeric(value),
  format
})

const chart = (key, title, type, items) => ({
  key,
  title,
  type,
  items: (items || []).map(item => ({
    label: humanize(item.label ?? item._id),
    value: numeric(item.value ?? item.count)
  }))
})

const countBy = async (Model, filter, field) => Model.aggregate([
  { $match: filter },
  { $group: { _id: { $ifNull: [`$${field}`, 'unknown'] }, value: { $sum: 1 } } },
  { $sort: { value: -1, _id: 1 } }
])

const countDocuments = (Model, filter) => Model.countDocuments(filter)

const sumField = async (Model, filter, field) => {
  const [result] = await Model.aggregate([
    { $match: filter },
    {
      $group: {
        _id: null,
        value: {
          $sum: {
            $convert: { input: `$${field}`, to: 'double', onError: 0, onNull: 0 }
          }
        }
      }
    }
  ])
  return numeric(result?.value)
}

const timeSeries = async (Model, filter, dateField, window, valueField = null) => {
  const dateExpression = dateField === 'verifiedAt'
    ? { $ifNull: ['$verifiedAt', '$paymentDate'] }
    : `$${dateField}`
  const dateRange = { $gte: window.start, $lte: window.end }
  const dateFilter = dateField === 'verifiedAt'
    ? {
      $or: [
        { verifiedAt: dateRange },
        { verifiedAt: null, paymentDate: dateRange }
      ]
    }
    : { [dateField]: dateRange }
  const valueExpression = valueField
    ? {
      $sum: {
        $convert: { input: `$${valueField}`, to: 'double', onError: 0, onNull: 0 }
      }
    }
    : { $sum: 1 }
  const rows = await Model.aggregate([
    { $match: { $and: [filter, dateFilter] } },
    {
      $group: {
        _id: {
          $dateToString: {
            format: window.format,
            date: dateExpression,
            timezone: 'UTC'
          }
        },
        value: valueExpression
      }
    }
  ])
  const values = new Map(rows.map(row => [row._id, numeric(row.value)]))
  return window.buckets.map(bucket => ({
    label: bucket.label,
    value: values.get(bucket.key) || 0
  }))
}

const totalFor = async (Model, filter, field) => {
  const [count, sum] = await Promise.all([
    countDocuments(Model, filter),
    field ? sumField(Model, filter, field) : Promise.resolve(0)
  ])
  return { count, sum }
}

const buildStaffPerformance = async (window) => {
  const staff = await User.find({ role: 'staff', isActive: true })
    .select('_id name')
    .lean()
  if (staff.length === 0) return []

  const staffIds = staff.map(user => user._id)
  const period = { createdAt: { $gte: window.start, $lte: window.end } }
  const [requests, quotations, payments] = await Promise.all([
    ServiceRequest.aggregate([
      { $match: { ...period, assignedTo: { $in: staffIds } } },
      {
        $group: {
          _id: '$assignedTo',
          assigned: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } }
        }
      }
    ]),
    Quotation.aggregate([
      { $match: { ...period, createdBy: { $in: staffIds } } },
      {
        $group: {
          _id: '$createdBy',
          created: { $sum: 1 },
          sent: { $sum: { $cond: [{ $eq: ['$status', 'sent'] }, 1, 0] } }
        }
      }
    ]),
    Payment.aggregate([
      {
        $match: {
          verifiedBy: { $in: staffIds },
          status: { $in: ['verified', 'completed'] },
          verifiedAt: { $gte: window.start, $lte: window.end }
        }
      },
      { $group: { _id: '$verifiedBy', verified: { $sum: 1 } } }
    ])
  ])
  const index = new Map()
  for (const user of staff) index.set(String(user._id), { name: user.name, value: 0 })
  for (const row of requests) {
    const data = index.get(String(row._id))
    if (data) data.value += row.completed
  }
  for (const row of quotations) {
    const data = index.get(String(row._id))
    if (data) data.value += row.sent
  }
  for (const row of payments) {
    const data = index.get(String(row._id))
    if (data) data.value += row.verified
  }
  return [...index.values()]
    .map(item => ({ label: item.name, value: item.value }))
    .sort((left, right) => right.value - left.value)
    .slice(0, 10)
}

const customerFilterFor = customerId => customerId
  ? { customerId }
  : { customerId: { $in: [] } }

const getDashboardAnalytics = async (role, userId, customerId, window) => {
  const customerScope = customerFilterFor(customerId)
  const verifiedPayments = { status: { $in: ['verified', 'completed'] } }
  const issuedInvoices = { status: { $in: ['issued', 'partially_paid', 'paid', 'overdue'] } }

  if (role === 'customer') {
    const [requests, quotations, invoices, payments, quoteStatuses, invoiceStatuses, paymentStatuses, verifiedPaymentAmount, totalInvoiceAmount, balance, paymentTrend] = await Promise.all([
      totalFor(ServiceRequest, customerScope),
      totalFor(Quotation, { ...customerScope, status: { $ne: 'draft' } }),
      totalFor(Invoice, { ...customerScope, status: { $ne: 'draft' } }),
      totalFor(Payment, customerScope),
      countBy(Quotation, { ...customerScope, status: { $ne: 'draft' } }, 'status'),
      countBy(Invoice, { ...customerScope, status: { $ne: 'draft' } }, 'paymentStatus'),
      countBy(Payment, customerScope, 'status'),
      sumField(Payment, { ...customerScope, ...verifiedPayments }, 'amount'),
      sumField(Invoice, { ...customerScope, ...issuedInvoices }, 'total'),
      sumField(Invoice, { ...customerScope, ...issuedInvoices }, 'balance'),
      timeSeries(Payment, { ...customerScope, ...verifiedPayments }, 'verifiedAt', window, 'amount')
    ])
    const [awaiting, rejected, paidInvoices, unpaidInvoices, overdueInvoices, requestStatuses] = await Promise.all([
      countDocuments(Quotation, { ...customerScope, status: 'sent' }),
      countDocuments(Quotation, { ...customerScope, status: 'rejected' }),
      countDocuments(Invoice, { ...customerScope, paymentStatus: 'paid' }),
      countDocuments(Invoice, { ...customerScope, paymentStatus: 'unpaid' }),
      countDocuments(Invoice, { ...customerScope, paymentStatus: 'overdue' }),
      countBy(ServiceRequest, customerScope, 'status')
    ])
    return {
      summary: [
        addMetric('requests', 'My service requests', requests.count),
        addMetric('quotations', 'My quotations', quotations.count),
        addMetric('awaitingDecision', 'Awaiting my decision', awaiting),
        addMetric('acceptedQuotations', 'Accepted quotations', quoteStatuses.find(item => item._id === 'accepted')?.value),
        addMetric('rejectedQuotations', 'Rejected quotations', rejected),
        addMetric('invoices', 'My invoices', invoices.count),
        addMetric('paidInvoices', 'Paid invoices', paidInvoices),
        addMetric('unpaidInvoices', 'Unpaid invoices', unpaidInvoices),
        addMetric('overdueInvoices', 'Overdue invoices', overdueInvoices),
        addMetric('totalInvoiceAmount', 'Total invoice amount', totalInvoiceAmount, 'currency'),
        addMetric('outstanding', 'Outstanding balance', balance, 'currency'),
        addMetric('verifiedPayments', 'Total verified payments', verifiedPaymentAmount, 'currency')
      ],
      charts: [
        chart('customer-requests', 'My service request status', 'donut', requestStatuses),
        chart('customer-quotations', 'My quotation status', 'donut', quoteStatuses),
        chart('customer-invoices', 'My invoice payment status', 'donut', invoiceStatuses),
        chart('customer-payments', 'Verified payment history', 'line', paymentTrend)
      ]
    }
  }

  const staffScope = role === 'staff'
  const staffId = new mongoose.Types.ObjectId(userId)
  const requestFilter = staffScope ? { assignedTo: staffId } : {}
  const quotationFilter = staffScope ? { createdBy: staffId } : {}
  const paymentVerificationFilter = staffScope ? { verifiedBy: staffId } : {}
  const paymentStatusFilter = {}
  const invoiceFilter = role === 'manager'
    ? issuedInvoices
    : staffScope ? { status: { $ne: 'draft' } } : {}
  const [quotationStatuses, quotationApprovals, invoiceStatuses, paymentStatuses, requestStatuses, outstanding, totalInvoiceAmount, totalVerifiedPayments, userRoles, totalUsers, activeStaff, activityCount] = await Promise.all([
    countBy(Quotation, quotationFilter, 'status'),
    countBy(Quotation, { status: 'accepted' }, 'managerApproval'),
    countBy(Invoice, invoiceFilter, 'status'),
    countBy(Payment, paymentStatusFilter, 'status'),
    countBy(ServiceRequest, requestFilter, 'status'),
    sumField(Invoice, issuedInvoices, 'balance'),
    sumField(Invoice, issuedInvoices, 'total'),
    sumField(Payment, verifiedPayments, 'amount'),
    role === 'admin' ? User.aggregate([{ $group: { _id: '$role', value: { $sum: 1 } } }]) : Promise.resolve([]),
    role === 'admin' ? countDocuments(User, {}) : Promise.resolve(0),
    role === 'manager' ? countDocuments(User, { role: 'staff', isActive: true }) : Promise.resolve(0),
    role === 'admin' ? countDocuments(AuditLog, { createdAt: { $gte: window.start, $lte: window.end } }) : Promise.resolve(0)
  ])

  const [monthlyRevenue, paymentTrend, verifiedPaymentTrend, quotationTrend, invoiceTrend, requestTrend, activityTrend, paymentPending, paymentVerified, quotationSent, quotationAccepted, quotationRejected, managerPending, managerApproved, managerRejected, requestPending, assignedRequests, createdQuotations, verifiedByStaff, staffPerformance] = await Promise.all([
    timeSeries(Payment, { ...paymentVerificationFilter, ...verifiedPayments }, 'verifiedAt', window, 'amount'),
    timeSeries(Payment, paymentStatusFilter, 'createdAt', window),
    timeSeries(Payment, { ...paymentVerificationFilter, ...verifiedPayments }, 'verifiedAt', window),
    timeSeries(Quotation, quotationFilter, 'createdAt', window),
    timeSeries(Invoice, invoiceFilter, 'createdAt', window, 'total'),
    timeSeries(ServiceRequest, requestFilter, 'createdAt', window),
    role === 'admin' ? timeSeries(AuditLog, {}, 'createdAt', window) : Promise.resolve([]),
    countDocuments(Payment, { status: { $in: ['pending', 'verifying'] } }),
    countDocuments(Payment, { ...paymentVerificationFilter, ...verifiedPayments }),
    countDocuments(Quotation, { ...quotationFilter, status: 'sent' }),
    countDocuments(Quotation, { status: 'accepted' }),
    countDocuments(Quotation, { status: 'rejected' }),
    countDocuments(Quotation, { status: 'accepted', managerApproval: 'pending' }),
    countDocuments(Quotation, { status: 'accepted', managerApproval: 'approved' }),
    countDocuments(Quotation, { status: 'accepted', managerApproval: 'rejected' }),
    countDocuments(ServiceRequest, { ...requestFilter, status: { $in: ['submitted', 'under_review', 'clarification_needed'] } }),
    staffScope ? countDocuments(ServiceRequest, { assignedTo: staffId }) : Promise.resolve(0),
    staffScope ? countDocuments(Quotation, { createdBy: staffId }) : Promise.resolve(0),
    staffScope ? countDocuments(Payment, { verifiedBy: staffId, status: { $in: ['verified', 'completed'] } }) : Promise.resolve(0),
    role === 'manager' ? buildStaffPerformance(window) : Promise.resolve([])
  ])

  const summary = role === 'admin'
    ? [
      addMetric('totalUsers', 'Total users', totalUsers),
      addMetric('customers', 'Customers', userRoles.find(item => item._id === 'customer')?.value),
      addMetric('staff', 'Staff', userRoles.find(item => item._id === 'staff')?.value),
      addMetric('managers', 'Managers', userRoles.find(item => item._id === 'manager')?.value),
      addMetric('quotations', 'Total quotations', quotationStatuses.reduce((sum, item) => sum + item.value, 0)),
      addMetric('invoices', 'Total invoices', invoiceStatuses.reduce((sum, item) => sum + item.value, 0)),
      addMetric('payments', 'Total payments', paymentStatuses.reduce((sum, item) => sum + item.value, 0)),
      addMetric('totalInvoiceAmount', 'Total invoice amount', totalInvoiceAmount, 'currency'),
      addMetric('revenue', 'Total verified payments', totalVerifiedPayments, 'currency'),
      addMetric('outstanding', 'Outstanding balance', outstanding, 'currency'),
      addMetric('systemActivity', 'System activity', activityCount)
    ]
    : role === 'manager'
      ? [
        addMetric('approvalPending', 'Pending quotation approvals', managerPending),
        addMetric('approved', 'Customer-approved quotations', quotationAccepted),
        addMetric('rejected', 'Customer-rejected quotations', quotationRejected),
        addMetric('managerApproved', 'Manager-approved quotations', managerApproved),
        addMetric('managerRejected', 'Manager-rejected quotations', managerRejected),
        addMetric('invoices', 'Invoices issued', invoiceStatuses.reduce((sum, item) => sum + item.value, 0)),
        addMetric('totalInvoiceAmount', 'Total invoice amount', totalInvoiceAmount, 'currency'),
        addMetric('revenue', 'Total verified payments', totalVerifiedPayments, 'currency'),
        addMetric('outstanding', 'Outstanding payments', outstanding, 'currency'),
        addMetric('activeStaff', 'Active staff', activeStaff)
      ]
      : [
        addMetric('assignedRequests', 'Assigned service requests', assignedRequests),
        addMetric('pendingRequests', 'Pending requests', requestPending),
        addMetric('createdQuotations', 'Quotations created', createdQuotations),
        addMetric('sentQuotations', 'Quotations sent', quotationSent),
        addMetric('pendingVerifications', 'Payments awaiting verification', paymentPending),
        addMetric('totalInvoiceAmount', 'Total invoice amount', totalInvoiceAmount, 'currency'),
        addMetric('totalVerifiedPayments', 'Total verified payments', totalVerifiedPayments, 'currency'),
        addMetric('outstanding', 'Outstanding balance', outstanding, 'currency'),
        addMetric('verifiedPayments', 'Payments verified', verifiedByStaff),
        addMetric('completedTasks', 'Completed assigned tasks', requestStatuses.find(item => item._id === 'completed')?.value)
      ]

  const charts = role === 'admin'
    ? [
      chart('user-roles', 'User distribution by role', 'donut', userRoles),
      chart('quotation-status', 'Quotation status', 'donut', quotationStatuses),
      chart('invoice-status', 'Invoice status', 'donut', invoiceStatuses),
      chart('revenue-trend', 'Verified revenue trend', 'line', monthlyRevenue),
      chart('payment-trend', 'Payment submissions', 'bar', paymentTrend),
      chart('activity-trend', 'System activity', 'bar', activityTrend)
    ]
    : role === 'manager'
      ? [
        chart('quotation-approval', 'Quotation approval workflow', 'donut', quotationStatuses),
        chart('manager-decisions', 'Manager approval status', 'donut', quotationApprovals),
        chart('invoice-performance', 'Invoice performance', 'bar', invoiceTrend),
        chart('monthly-revenue', 'Monthly verified revenue', 'line', monthlyRevenue),
        chart('payment-collection', 'Verified payment trend', 'line', verifiedPaymentTrend),
        chart('staff-performance', 'Staff performance', 'bar', staffPerformance)
      ]
      : [
        chart('request-status', 'Assigned service request status', 'donut', requestStatuses),
        chart('quotation-progress', 'Quotation progress', 'donut', quotationStatuses),
        chart('payment-verification', 'Payment verification status', 'donut', paymentStatuses),
        chart('monthly-work', 'Monthly work performance', 'bar', requestTrend)
      ]

  return { summary, charts }
}

const getPageAnalytics = async (section, role, customerId, window) => {
  const customerScope = customerFilterFor(customerId)
  if (section === 'dashboard' || section === 'reports') return null

  if (section === 'requests') {
    const filter = role === 'customer' ? customerScope : {}
    const [statuses, priorities, total, trend] = await Promise.all([
      countBy(ServiceRequest, filter, 'status'),
      countBy(ServiceRequest, filter, 'priority'),
      countDocuments(ServiceRequest, filter),
      timeSeries(ServiceRequest, filter, 'createdAt', window)
    ])
    return {
      summary: [
        addMetric('total', 'Total service requests', total),
        ...statuses.map(item => addMetric(item._id, humanize(item._id), item.value))
      ],
      charts: [
        chart('request-status', 'Request status', 'donut', statuses),
        chart('request-priority', 'Request priority', 'donut', priorities),
        chart('request-volume', 'Request volume', 'bar', trend)
      ]
    }
  }

  if (section === 'quotations') {
    const filter = role === 'customer'
      ? { ...customerScope, status: { $ne: 'draft' } }
      : {}
    const effectiveFilter = filter
    const [statuses, approvals, total, draft, sent, accepted, rejected, approved, trend] = await Promise.all([
      countBy(Quotation, effectiveFilter, 'status'),
      countBy(Quotation, { ...effectiveFilter, status: 'accepted' }, 'managerApproval'),
      countDocuments(Quotation, effectiveFilter),
      countDocuments(Quotation, { ...effectiveFilter, status: 'draft' }),
      countDocuments(Quotation, { ...effectiveFilter, status: 'sent' }),
      countDocuments(Quotation, { ...effectiveFilter, status: 'accepted' }),
      countDocuments(Quotation, { ...effectiveFilter, status: 'rejected' }),
      countDocuments(Quotation, { ...effectiveFilter, status: 'accepted', managerApproval: 'approved' }),
      timeSeries(Quotation, effectiveFilter, 'createdAt', window)
    ])
    return {
      summary: [
        addMetric('total', 'Total quotations', total),
        addMetric('draft', 'Draft', draft),
        addMetric('sent', 'Sent', sent),
        addMetric('pendingApproval', 'Pending approval', approvals.find(item => item._id === 'pending')?.value),
        addMetric('accepted', 'Accepted', accepted),
        addMetric('rejected', 'Rejected', rejected),
        addMetric('managerApproved', 'Manager approved', approved)
      ],
      charts: [
        chart('quotation-status', 'Quotation status', 'donut', statuses),
        chart('manager-approval', 'Manager approval status', 'donut', approvals),
        chart('quotation-trend', 'Quotation volume', 'bar', trend)
      ]
    }
  }

  if (section === 'invoices') {
    const filter = role === 'customer'
      ? { ...customerScope, status: { $ne: 'draft' } }
      : role === 'staff' ? { status: { $ne: 'draft' } } : {}
    const [statuses, paymentStatuses, total, draft, issued, paid, partial, unpaid, overdue, totalInvoiced, balance, trend] = await Promise.all([
      countBy(Invoice, filter, 'status'),
      countBy(Invoice, filter, 'paymentStatus'),
      countDocuments(Invoice, filter),
      role === 'customer' || role === 'staff' ? Promise.resolve(0) : countDocuments(Invoice, { ...filter, status: 'draft' }),
      countDocuments(Invoice, { ...filter, status: 'issued' }),
      countDocuments(Invoice, { ...filter, paymentStatus: 'paid' }),
      countDocuments(Invoice, { ...filter, paymentStatus: 'partially_paid' }),
      countDocuments(Invoice, { ...filter, paymentStatus: 'unpaid' }),
      countDocuments(Invoice, { ...filter, status: 'overdue' }),
      sumField(Invoice, {
        ...filter,
        status: { $in: ['issued', 'partially_paid', 'paid', 'overdue'] }
      }, 'total'),
      sumField(Invoice, { ...filter, status: { $in: ['issued', 'partially_paid', 'overdue'] } }, 'balance'),
      timeSeries(Invoice, filter, 'createdAt', window, 'total')
    ])
    return {
      summary: [
        addMetric('total', 'Total invoices', total),
        addMetric('draft', 'Draft', draft),
        addMetric('issued', 'Issued', issued),
        addMetric('paid', 'Paid', paid),
        addMetric('partiallyPaid', 'Partially paid', partial),
        addMetric('unpaid', 'Unpaid', unpaid),
        addMetric('overdue', 'Overdue', overdue),
        addMetric('totalInvoiced', 'Invoiced amount', totalInvoiced, 'currency'),
        addMetric('outstanding', 'Outstanding balance', balance, 'currency')
      ],
      charts: [
        chart('invoice-status', 'Invoice status', 'donut', statuses),
        chart('invoice-payment-status', 'Payment status', 'donut', paymentStatuses),
        chart('invoice-volume', 'Invoice totals over time', 'bar', trend)
      ]
    }
  }

  if (section === 'payments') {
    const filter = role === 'customer' ? customerScope : {}
    const [statuses, methods, total, pending, verified, rejected, verifiedAmount, balance, trend] = await Promise.all([
      countBy(Payment, filter, 'status'),
      countBy(Payment, filter, 'paymentMethod'),
      countDocuments(Payment, filter),
      countDocuments(Payment, { ...filter, status: { $in: ['pending', 'verifying'] } }),
      countDocuments(Payment, { ...filter, status: { $in: ['verified', 'completed'] } }),
      countDocuments(Payment, { ...filter, status: 'rejected' }),
      sumField(Payment, { ...filter, status: { $in: ['verified', 'completed'] } }, 'amount'),
      sumField(Invoice, {
        ...(role === 'customer' ? customerScope : {}),
        status: { $in: ['issued', 'partially_paid', 'overdue'] }
      }, 'balance'),
      timeSeries(Payment, { ...filter, status: { $in: ['verified', 'completed'] } }, 'verifiedAt', window, 'amount')
    ])
    return {
      summary: [
        addMetric('total', 'Total payments', total),
        addMetric('pending', 'Pending verification', pending),
        addMetric('verified', 'Verified payments', verified),
        addMetric('rejected', 'Rejected payments', rejected),
        addMetric('verifiedAmount', 'Total verified amount', verifiedAmount, 'currency'),
        addMetric('outstanding', 'Outstanding balance', balance, 'currency')
      ],
      charts: [
        chart('payment-status', 'Payment status', 'donut', statuses),
        chart('payment-methods', 'Payment methods', 'donut', methods),
        chart('payment-trend', 'Payment history trend', 'line', trend)
      ]
    }
  }

  if (section === 'customers') {
    const [total, newCustomers, active, inactive, trend] = await Promise.all([
      countDocuments(Customer, {}),
      countDocuments(Customer, { createdAt: { $gte: window.start, $lte: window.end } }),
      countDocuments(User, { role: 'customer', isActive: true }),
      countDocuments(User, { role: 'customer', isActive: false }),
      timeSeries(Customer, {}, 'createdAt', window)
    ])
    return {
      summary: [
        addMetric('total', 'Total customers', total),
        addMetric('new', 'New in selected period', newCustomers),
        addMetric('active', 'Active customer accounts', active),
        addMetric('inactive', 'Inactive customer accounts', inactive)
      ],
      charts: [
        chart('customer-account-status', 'Customer account status', 'donut', [
          { label: 'Active', value: active },
          { label: 'Inactive', value: inactive }
        ]),
        chart('customer-growth', 'Customer growth', 'line', trend)
      ]
    }
  }

  if (section === 'users') {
    const [total, active, inactive, roleCounts, trend] = await Promise.all([
      countDocuments(User, {}),
      countDocuments(User, { isActive: true }),
      countDocuments(User, { isActive: false }),
      User.aggregate([{ $group: { _id: '$role', value: { $sum: 1 } } }]),
      timeSeries(User, {}, 'createdAt', window)
    ])
    return {
      summary: [
        addMetric('total', 'Total users', total),
        addMetric('active', 'Active accounts', active),
        addMetric('inactive', 'Inactive accounts', inactive),
        ...roleCounts.map(item => addMetric(item._id, `${humanize(item._id)} accounts`, item.value))
      ],
      charts: [
        chart('user-roles', 'User distribution by role', 'donut', roleCounts),
        chart('user-status', 'Account status', 'donut', [
          { label: 'Active', value: active },
          { label: 'Inactive', value: inactive }
        ]),
        chart('user-growth', 'User registrations', 'bar', trend)
      ]
    }
  }

  if (section === 'audit') {
    const filter = { createdAt: { $gte: window.start, $lte: window.end } }
    const [total, actors, actions, trend] = await Promise.all([
      countDocuments(AuditLog, filter),
      AuditLog.distinct('actor', filter),
      countBy(AuditLog, filter, 'action'),
      timeSeries(AuditLog, {}, 'createdAt', window)
    ])
    return {
      summary: [
        addMetric('events', 'Audit events', total),
        addMetric('actors', 'Active actors', actors.length),
        addMetric('actions', 'Event types', actions.length)
      ],
      charts: [
        chart('audit-actions', 'Events by action', 'donut', actions.slice(0, 8)),
        chart('audit-trend', 'System activity trend', 'line', trend)
      ]
    }
  }

  return null
}

const getAnalytics = async (req, res) => {
  const { section } = req.params
  const role = req.user.role
  if (!Object.hasOwn(sectionRoles, section)) {
    return res.status(404).json({ success: false, message: 'Analytics section not found' })
  }
  if (!sectionRoles[section].includes(role)) {
    return res.status(403).json({ success: false, message: 'You are not authorized to view these analytics' })
  }
  const range = req.query.range || 'month'
  const window = resolveRange(range)
  if (!window) {
    return res.status(400).json({ success: false, message: 'Range must be week, month, quarter or year' })
  }

  try {
    let customerId = null
    if (role === 'customer') {
      const customer = await Customer.findOne({ userId: req.user.id }).select('_id').lean()
      customerId = customer?._id || null
    }
    const result = section === 'dashboard' || section === 'reports'
      ? await getDashboardAnalytics(role, req.user.id, customerId, window)
      : await getPageAnalytics(section, role, customerId, window)

    return res.status(200).json({
      success: true,
      section,
      range,
      startDate: window.start,
      endDate: window.end,
      summary: result?.summary || [],
      charts: result?.charts || []
    })
  } catch (error) {
    console.error(`Get ${section} analytics error:`, error)
    return res.status(500).json({ success: false, message: 'Failed to retrieve analytics' })
  }
}

module.exports = {
  getAnalytics,
  resolveRange,
  sectionRoles,
  timeSeries,
  numeric
}
