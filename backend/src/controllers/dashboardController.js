
const Customer = require('../models/Customer')
const Quotation = require('../models/Quotation')
const Invoice = require('../models/Invoice')
const Payment = require('../models/Payment')
const refreshOverdueInvoices = require('../utils/refreshOverdueInvoices')

const getDashboardStats = async (req, res) => {
  try {
    await refreshOverdueInvoices()
    const [
      totalCustomers,
      totalQuotations,
      totalInvoices,
      totalPayments,
      invoiceTotals,
      paymentTotals,
      quotationStatusCounts,
      invoiceStatusCounts
    ] = await Promise.all([
      Customer.countDocuments(),
      Quotation.countDocuments(),
      Invoice.countDocuments(),
      Payment.countDocuments({ status: { $in: ['verified', 'completed'] } }),

      Invoice.aggregate([
        { $match: { status: { $in: ['issued', 'partially_paid', 'paid', 'overdue'] } } },
        {
          $group: {
            _id: null,
            totalInvoiced: { $sum: { $toDouble: '$total' } },
            totalPaid: { $sum: { $toDouble: '$paidAmount' } },
            totalOutstanding: { $sum: { $toDouble: '$balance' } }
          }
        }
      ]),

      Payment.aggregate([
        { $match: { status: { $in: ['verified', 'completed'] } } },
        {
          $group: {
            _id: null,
            totalReceived: { $sum: { $toDouble: '$amount' } }
          }
        }
      ]),

      Quotation.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ]),

      Invoice.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ])
    ])

    const totals = invoiceTotals[0] || {}
    const payments = paymentTotals[0] || {}

    res.status(200).json({
      success: true,
      stats: {
        totalCustomers,
        totalQuotations,
        totalInvoices,
        totalPayments,
        totalInvoiced: totals.totalInvoiced || 0,
        totalPaid: totals.totalPaid || 0,
        totalOutstanding: totals.totalOutstanding || 0,
        totalReceived: payments.totalReceived || 0
      },
      quotationStatusCounts,
      invoiceStatusCounts
    })
  } catch (error) {
    console.error('Dashboard statistics error:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve dashboard statistics'
    })
  }
}

const getRecentActivities = async (req, res) => {
  try {
    const [quotations, invoices, payments] = await Promise.all([
      Quotation.find()
        .populate('customerId', 'name')
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),

      Invoice.find()
        .populate('customerId', 'name')
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),

      Payment.find()
        .populate('customerId', 'name')
        .sort({ createdAt: -1 })
        .limit(5)
        .lean()
    ])

    const activities = [
      ...quotations.map(item => ({
        id: item._id,
        type: 'quotation',
        title: 'Quotation Created',
        reference: item.quotationNumber,
        customer: item.customerId?.name || 'Unknown Customer',
        amount: Number(item.total?.toString() || 0),
        date: item.createdAt
      })),

      ...invoices.map(item => ({
        id: item._id,
        type: 'invoice',
        title: 'Invoice Created',
        reference: item.invoiceNumber,
        customer: item.customerId?.name || 'Unknown Customer',
        amount: Number(item.total?.toString() || 0),
        date: item.createdAt
      })),

      ...payments.map(item => ({
        id: item._id,
        type: 'payment',
        title: 'Payment Recorded',
        reference: item.transactionReference || 'Payment',
        customer: item.customerId?.name || 'Unknown Customer',
        amount: Number(item.amount?.toString() || 0),
        date: item.createdAt
      }))
    ]

    activities.sort(
      (a, b) => new Date(b.date) - new Date(a.date)
    )

    res.status(200).json({
      success: true,
      activities: activities.slice(0, 10)
    })
  } catch (error) {
    console.error('Recent activities error:', error)

    res.status(500).json({
      success: false,
      message: 'Failed to retrieve recent activities'
    })
  }
}

module.exports = {
  getDashboardStats,
  getRecentActivities
}
