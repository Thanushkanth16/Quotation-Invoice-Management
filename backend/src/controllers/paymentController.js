
const mongoose = require('mongoose')

const Payment = require('../models/Payment')
const Invoice = require('../models/Invoice')

// Get all payments
const getPayments = async (req, res) => {
  try {
    const payments = await Payment.find()
      .populate('invoiceId', 'invoiceNumber total status')
      .populate('customerId', 'name email')
      .populate('recordedBy', 'name email role')
      .sort({ createdAt: -1 })

    return res.status(200).json({
      success: true,
      count: payments.length,
      payments
    })
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    })
  }
}

// Get payment by ID
const getPaymentById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment ID'
      })
    }

    const payment = await Payment.findById(req.params.id)
      .populate('invoiceId', 'invoiceNumber total status')
      .populate('customerId', 'name email')
      .populate('recordedBy', 'name email role')

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Payment not found'
      })
    }

    return res.status(200).json({
      success: true,
      payment
    })
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    })
  }
}

// Create payment
const createPayment = async (req, res) => {
  try {
    const {
      invoiceId,
      customerId,
      amount,
      paymentMethod,
      transactionReference,
      paymentDate,
      notes
    } = req.body

    // Validate invoice ID
    if (!mongoose.Types.ObjectId.isValid(invoiceId)) {
      return res.status(400).json({
        success: false,
        message: 'Valid invoice ID is required'
      })
    }

    // Validate customer ID
    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      return res.status(400).json({
        success: false,
        message: 'Valid customer ID is required'
      })
    }

    // Validate payment amount
    const paymentAmount = Number(amount)

    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Payment amount must be greater than zero'
      })
    }

    // Validate payment method
    const allowedMethods = ['cash', 'bank_transfer', 'card']

    if (!allowedMethods.includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment method'
      })
    }

    // Find invoice
    const invoice = await Invoice.findById(invoiceId)

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      })
    }

    // Verify customer belongs to this invoice
    if (String(invoice.customerId) !== String(customerId)) {
      return res.status(400).json({
        success: false,
        message: 'Customer does not match invoice customer'
      })
    }

    // Check invoice status
    if (invoice.status === 'draft' || invoice.status === 'cancelled') {
      return res.status(400).json({
        success: false,
        message: 'Payment is not allowed for this invoice'
      })
    }

    // Calculate amounts safely using cents
    const toCents = value =>
      Math.round(Number(value.toString()) * 100)

    const totalCents = toCents(invoice.total)
    const paidCents = toCents(invoice.paidAmount)
    const balanceCents = totalCents - paidCents
    const paymentCents = Math.round(paymentAmount * 100)

    // Check invoice balance
    if (paymentCents > balanceCents) {
      return res.status(400).json({
        success: false,
        message: 'Payment amount exceeds invoice balance'
      })
    }

    // Validate payment date
    const date = paymentDate
      ? new Date(paymentDate)
      : new Date()

    if (Number.isNaN(date.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment date'
      })
    }

    // Reject future payment dates
    if (date.getTime() > Date.now()) {
      return res.status(400).json({
        success: false,
        message: 'Payment date cannot be in the future'
      })
    }

    // Calculate updated payment amounts
    const newPaidCents = paidCents + paymentCents
    const newBalanceCents = totalCents - newPaidCents

    const newStatus = newBalanceCents === 0
      ? 'paid'
      : 'partially_paid'

    // Create payment record
    const payment = await Payment.create({
      invoiceId: invoice._id,
      customerId: invoice.customerId,
      recordedBy: req.user.id,
      amount: (paymentCents / 100).toFixed(2),
      paymentMethod,
      transactionReference: transactionReference || null,
      paymentDate: date,
      notes: notes || '',
      status: 'completed'
    })

    // Update invoice
    invoice.paidAmount = (newPaidCents / 100).toFixed(2)
    invoice.balance = (newBalanceCents / 100).toFixed(2)
    invoice.status = newStatus

    await invoice.save()

    return res.status(201).json({
      success: true,
      message: 'Payment recorded successfully',
      payment,
      invoice: {
        invoiceNumber: invoice.invoiceNumber,
        total: invoice.total,
        paidAmount: invoice.paidAmount,
        balance: invoice.balance,
        status: invoice.status
      }
    })
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    })
  }
}

module.exports = {
  getPayments,
  getPaymentById,
  createPayment
}
