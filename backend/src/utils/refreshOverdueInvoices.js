const Invoice = require('../models/Invoice')

const refreshOverdueInvoices = async () => {
  await Invoice.updateMany(
    { status: { $in: ['issued', 'partially_paid'] }, dueDate: { $lt: new Date() } },
    { $set: { status: 'overdue', paymentStatus: 'overdue' } }
  )
}

module.exports = refreshOverdueInvoices
