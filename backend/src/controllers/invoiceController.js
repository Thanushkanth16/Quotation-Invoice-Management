
const mongoose = require('mongoose')

const Invoice = require('../models/Invoice')
const Customer = require('../models/Customer')
const Quotation = require('../models/Quotation')
const { notifyCustomer, audit } = require('../utils/workflowEvents')
const refreshOverdueInvoices = require('../utils/refreshOverdueInvoices')
const { nextAvailableWorkflowNumber, parseDocumentNumber } = require('../utils/documentNumber')

// Calculate invoice totals safely using cents
const calculateTotals = (items, discountRate = 0, taxRate = 0, additionalCharges = 0) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('At least one invoice item is required')
  }

  const discount = Number(discountRate)
  const tax = Number(taxRate)
  const additionalChargesCents = Math.round(Number(additionalCharges) * 100)

  if (
    !Number.isFinite(discount) ||
    !Number.isFinite(tax) ||
    discount < 0 ||
    discount > 100 ||
    tax < 0 ||
    tax > 100 ||
    Math.abs(discount * 100 - Math.round(discount * 100)) > 1e-7 ||
    Math.abs(tax * 100 - Math.round(tax * 100)) > 1e-7
  ) {
    throw new Error('Invalid discount or tax rate; rates must be between 0 and 100 with at most two decimal places')
  }
  if (
    !Number.isSafeInteger(additionalChargesCents) ||
    additionalChargesCents < 0 ||
    Math.abs(Number(additionalCharges) * 100 - additionalChargesCents) > 1e-7
  ) {
    throw new Error('Additional charges must be a valid non-negative amount')
  }

  let subtotalCents = 0

  const calculatedItems = items.map((item) => {
    const quantity = Number(item.quantity)
    const unitPrice = Number(item.unitPrice)

    if (
      typeof item.description !== 'string' ||
      !item.description.trim() ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      !Number.isFinite(unitPrice) ||
      unitPrice < 0 ||
      !Number.isFinite(unitPrice * 100) ||
      unitPrice * 100 > Number.MAX_SAFE_INTEGER ||
      Math.abs(unitPrice * 100 - Math.round(unitPrice * 100)) > 1e-7
    ) {
      throw new Error('Invalid invoice item details')
    }

    const unitPriceCents = Math.round(unitPrice * 100)
    const amountCents = unitPriceCents * quantity

    if (
      !Number.isSafeInteger(amountCents) ||
      !Number.isSafeInteger(subtotalCents + amountCents)
    ) {
      throw new Error('Invoice amount exceeds the supported limit')
    }

    subtotalCents += amountCents

    return {
      description: item.description.trim(),
      quantity,
      unitPrice: (unitPriceCents / 100).toFixed(2),
      amount: (amountCents / 100).toFixed(2)
    }
  })

  const beforeDiscountCents = subtotalCents + additionalChargesCents
  const discountCents = Math.round(beforeDiscountCents * discount / 100)
  const taxableCents = beforeDiscountCents - discountCents
  const taxCents = Math.round(taxableCents * tax / 100)
  const totalCents = taxableCents + taxCents
  if (
    !Number.isSafeInteger(beforeDiscountCents) ||
    !Number.isSafeInteger(discountCents) ||
    !Number.isSafeInteger(taxableCents) ||
    !Number.isSafeInteger(taxCents) ||
    !Number.isSafeInteger(totalCents)
  ) {
    throw new Error('Invoice amount exceeds the supported limit')
  }

  return {
    items: calculatedItems,
    subtotal: (subtotalCents / 100).toFixed(2),
    additionalCharges: (additionalChargesCents / 100).toFixed(2),
    discountRate: discount.toFixed(2),
    discountAmount: (discountCents / 100).toFixed(2),
    taxRate: tax.toFixed(2),
    taxAmount: (taxCents / 100).toFixed(2),
    total: (totalCents / 100).toFixed(2)
  }
}

const totalsFromQuotation = (quotation) => calculateTotals(
  quotation.items.map((item) => ({
    description: item.description,
    quantity: item.quantity,
    unitPrice: item.unitPrice.toString()
  })),
  quotation.discountRate?.toString() || 0,
  quotation.taxRate?.toString() || 0,
  quotation.additionalCharges?.toString() || 0
)

const decimalNumber = (value) => Number(value?.$numberDecimal ?? value?.toString?.() ?? value)
const sameCents = (actual, expected) => {
  const actualCents = Math.round(decimalNumber(actual) * 100)
  const expectedCents = Math.round(decimalNumber(expected) * 100)
  return Number.isSafeInteger(actualCents) && actualCents === expectedCents
}

const invoiceMatchesQuotation = (invoice, quotation) => {
  const totals = totalsFromQuotation(quotation)
  const moneyFields = ['subtotal', 'additionalCharges', 'discountAmount', 'taxAmount', 'total']
  const rateFields = ['discountRate', 'taxRate']

  return invoice.customerId.toString() === quotation.customerId.toString() &&
    invoice.items.length === totals.items.length &&
    invoice.items.every((item, index) => {
      const expected = totals.items[index]
      return item.description === expected.description &&
        item.quantity === expected.quantity &&
        sameCents(item.unitPrice, expected.unitPrice) &&
        sameCents(item.amount, expected.amount)
    }) &&
    moneyFields.every(field => sameCents(invoice[field], totals[field])) &&
    rateFields.every(field => decimalNumber(invoice[field]) === decimalNumber(totals[field]))
}

// Get all invoices
const getInvoices = async (req, res) => {
  try {
    await refreshOverdueInvoices()
    let filter = {}

    if (req.user.role === 'customer') {
      const customer = await Customer.findOne({
        userId: req.user.id
      })

      if (!customer) {
        return res.status(200).json({
          success: true,
          count: 0,
          invoices: []
        })
      }

      filter.customerId = customer._id
      filter.status = { $ne: 'draft' }
    } else if (req.user.role === 'staff') {
      filter.status = { $ne: 'draft' }
    }

    const invoices = await Invoice.find(filter)
      .populate('customerId', 'name email phone')
      .populate('createdBy', 'name email role')
      .populate({
        path: 'quotationId',
        select: 'quotationNumber serviceRequestId',
        populate: {
          path: 'serviceRequestId',
          select: 'requestNumber serviceName status'
        }
      })
      .sort({ createdAt: -1 })

    return res.status(200).json({
      success: true,
      count: invoices.length,
      invoices
    })
  } catch (error) {
    console.error('Get invoices error:', error)

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve invoices'
    })
  }
}

// Get invoice by ID
const getInvoiceById = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid invoice ID'
      })
    }

    const invoice = await Invoice.findById(req.params.id)
      .populate('customerId', 'name email phone address')
      .populate('createdBy', 'name email role')

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      })
    }

    if (req.user.role === 'staff' && invoice.status === 'draft') {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      })
    }

    if (req.user.role === 'customer') {
      const customer = await Customer.findOne({
        userId: req.user.id
      })

      if (
        !customer ||
        invoice.customerId._id.toString() !== customer._id.toString()
      ) {
        return res.status(403).json({
          success: false,
          message: 'You are not authorized to view this invoice'
        })
      }
      if (invoice.status === 'draft') {
        return res.status(404).json({
          success: false,
          message: 'Invoice not found'
        })
      }
    }

    return res.status(200).json({
      success: true,
      invoice
    })
  } catch (error) {
    console.error('Get invoice by ID error:', error)

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve invoice'
    })
  }
}

// Create invoice
const createInvoice = async (req, res) => {
  try {
    const {
      customerId,
      quotationId,
      invoiceDate,
      dueDate,
      paymentDetails
    } = req.body

    if (!mongoose.isValidObjectId(customerId)) {
      return res.status(400).json({
        success: false,
        message: 'Valid customer ID is required'
      })
    }

    if (!mongoose.isValidObjectId(quotationId)) {
      return res.status(400).json({
        success: false,
        message: 'Valid quotation ID is required'
      })
    }

    const customer = await Customer.findById(customerId)

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      })
    }

    const quotation = await Quotation.findById(quotationId)

    if (!quotation) {
      return res.status(404).json({
        success: false,
        message: 'Quotation not found'
      })
    }

    if (quotation.customerId.toString() !== customerId.toString()) {
      return res.status(400).json({
        success: false,
        message: 'Quotation does not belong to this customer'
      })
    }

    if (quotation.status !== 'accepted') {
      return res.status(400).json({
        success: false,
        message: 'Only accepted quotations can be converted into invoices'
      })
    }

    if (quotation.managerApproval !== 'approved') {
      return res.status(400).json({
        success: false,
        message: 'Quotation must be approved by a manager before creating an invoice'
      })
    }

    const existingInvoice = await Invoice.findOne({
      quotationId
    })

    if (existingInvoice) {
      return res.status(409).json({
        success: false,
        message: 'An invoice already exists for this quotation'
      })
    }

    if (!dueDate || Number.isNaN(Date.parse(dueDate))) {
      return res.status(400).json({
        success: false,
        message: 'Valid due date is required'
      })
    }

    const parsedDueDate = new Date(dueDate)
    const parsedInvoiceDate = invoiceDate ? new Date(invoiceDate) : new Date()

    if (Number.isNaN(parsedInvoiceDate.getTime()) || parsedInvoiceDate > new Date()) {
      return res.status(400).json({ success: false, message: 'Valid invoice date is required and cannot be in the future' })
    }
    if (parsedDueDate <= new Date() || parsedDueDate < parsedInvoiceDate) {
      return res.status(400).json({
        success: false,
        message: 'Due date must be in the future and on or after the invoice date'
      })
    }
    if (typeof paymentDetails !== 'string' || !paymentDetails.trim()) {
      return res.status(400).json({ success: false, message: 'Payment details are required' })
    }

    const totals = totalsFromQuotation(quotation)

    const quotationNumber = parseDocumentNumber(quotation.quotationNumber)
    if (quotationNumber?.prefix !== 'QUO') {
      return res.status(409).json({
        success: false,
        message: 'The quotation number is not in the current format. Migrate document numbers before creating an invoice.'
      })
    }
    const invoiceNumber = await nextAvailableWorkflowNumber(
      'INV',
      quotationNumber.sequence,
      Invoice,
      'invoiceNumber',
      quotationNumber.revision
    )
    const invoice = await Invoice.create({
      invoiceNumber,
      quotationId,
      customerId,
      createdBy: req.user.id,
      ...totals,
      paidAmount: '0.00',
      balance: totals.total,
      status: 'draft',
      paymentStatus: 'unpaid',
      invoiceDate: parsedInvoiceDate,
      paymentDetails: paymentDetails.trim(),
      dueDate: parsedDueDate
    })
    await audit(req, 'invoice.created', 'invoice', invoice._id, {
      invoiceNumber: invoice.invoiceNumber,
      quotationId: quotation._id
    })

    return res.status(201).json({
      success: true,
      message: 'Invoice created successfully',
      invoice
    })
  } catch (error) {
    console.error('Create invoice error:', error)

    return res.status(400).json({
      success: false,
      message: error.message
    })
  }
}

// Update invoice
const updateInvoice = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid invoice ID'
      })
    }

    const invoice = await Invoice.findById(req.params.id)

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      })
    }

    if (invoice.status !== 'draft') {
      return res.status(400).json({
        success: false,
        message: 'Only draft invoices can be updated'
      })
    }

    const { invoiceDate, dueDate, paymentDetails } = req.body

    if (!dueDate || Number.isNaN(Date.parse(dueDate))) {
      return res.status(400).json({
        success: false,
        message: 'Valid due date is required'
      })
    }

    const parsedDueDate = new Date(dueDate)
    const parsedInvoiceDate = invoiceDate ? new Date(invoiceDate) : invoice.invoiceDate

    if (Number.isNaN(parsedInvoiceDate.getTime()) || parsedInvoiceDate > new Date()) {
      return res.status(400).json({ success: false, message: 'Valid invoice date is required and cannot be in the future' })
    }
    if (parsedDueDate <= new Date() || parsedDueDate < parsedInvoiceDate) {
      return res.status(400).json({
        success: false,
        message: 'Due date must be in the future and on or after the invoice date'
      })
    }
    if (typeof paymentDetails !== 'string' || !paymentDetails.trim()) {
      return res.status(400).json({ success: false, message: 'Payment details are required' })
    }

    const quotation = await Quotation.findById(invoice.quotationId)
    if (!quotation || quotation.status !== 'accepted' || quotation.managerApproval !== 'approved') {
      return res.status(400).json({
        success: false,
        message: 'Invoice requires a customer-accepted, manager-approved quotation'
      })
    }

    const totals = totalsFromQuotation(quotation)

    invoice.items = totals.items
    invoice.subtotal = totals.subtotal
    invoice.additionalCharges = totals.additionalCharges
    invoice.discountRate = totals.discountRate
    invoice.discountAmount = totals.discountAmount
    invoice.taxRate = totals.taxRate
    invoice.taxAmount = totals.taxAmount
    invoice.total = totals.total
    invoice.balance = totals.total
    invoice.invoiceDate = parsedInvoiceDate
    invoice.paymentDetails = paymentDetails.trim()
    invoice.dueDate = parsedDueDate

    await invoice.save()
    await audit(req, 'invoice.updated', 'invoice', invoice._id)

    return res.status(200).json({
      success: true,
      message: 'Invoice updated successfully',
      invoice
    })
  } catch (error) {
    console.error('Update invoice error:', error)

    return res.status(400).json({
      success: false,
      message: error.message
    })
  }
}

// Issue invoice
const issueInvoice = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid invoice ID'
      })
    }

    const invoice = await Invoice.findById(req.params.id)

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      })
    }

    if (invoice.status !== 'draft') {
      return res.status(400).json({
        success: false,
        message: 'Only draft invoices can be issued'
      })
    }

    const quotation = await Quotation.findById(invoice.quotationId)
    if (!quotation || quotation.status !== 'accepted' || quotation.managerApproval !== 'approved') {
      return res.status(400).json({
        success: false,
        message: 'Only invoices from customer-accepted, manager-approved quotations can be issued'
      })
    }
    if (!invoiceMatchesQuotation(invoice, quotation)) {
      return res.status(409).json({
        success: false,
        message: 'Invoice details no longer match the approved quotation. Review and update the draft before issuing it.'
      })
    }

    invoice.status = 'issued'
    invoice.paymentStatus = invoice.dueDate < new Date() ? 'overdue' : 'unpaid'

    await invoice.save()
    await notifyCustomer(invoice.customerId, {
      type: 'invoice.issued',
      title: 'New invoice issued',
      message: `Invoice ${invoice.invoiceNumber} has been issued. Due date: ${invoice.dueDate.toLocaleDateString()}.`,
      relatedType: 'invoice',
      relatedId: invoice._id
    })
    await audit(req, 'invoice.issued', 'invoice', invoice._id, { invoiceNumber: invoice.invoiceNumber })

    return res.status(200).json({
      success: true,
      message: 'Invoice issued successfully',
      invoice
    })
  } catch (error) {
    console.error('Issue invoice error:', error)

    return res.status(500).json({
      success: false,
      message: error.message
    })
  }
}

// Cancel invoice
const cancelInvoice = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid invoice ID'
      })
    }

    const invoice = await Invoice.findById(req.params.id)

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      })
    }

    if (
      invoice.status !== 'draft' &&
      invoice.status !== 'issued'
    ) {
      return res.status(400).json({
        success: false,
        message: 'Only draft or issued invoices can be cancelled'
      })
    }

    if (Number(invoice.paidAmount) > 0) {
      return res.status(400).json({
        success: false,
        message: 'Invoices with payments cannot be cancelled'
      })
    }

    invoice.status = 'cancelled'
    invoice.paymentStatus = 'unpaid'

    await invoice.save()
    await audit(req, 'invoice.cancelled', 'invoice', invoice._id)
    await notifyCustomer(invoice.customerId, {
      type: 'invoice.cancelled',
      title: 'Invoice cancelled',
      message: `Invoice ${invoice.invoiceNumber} has been cancelled.`,
      relatedType: 'invoice',
      relatedId: invoice._id
    })

    return res.status(200).json({
      success: true,
      message: 'Invoice cancelled successfully',
      invoice
    })
  } catch (error) {
    console.error('Cancel invoice error:', error)

    return res.status(500).json({
      success: false,
      message: error.message
    })
  }
}

// Delete invoice
const deleteInvoice = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid invoice ID'
      })
    }

    const invoice = await Invoice.findById(req.params.id)

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      })
    }

    if (invoice.status !== 'draft') {
      return res.status(400).json({
        success: false,
        message: 'Only draft invoices can be deleted'
      })
    }

    await invoice.deleteOne()

    return res.status(200).json({
      success: true,
      message: 'Invoice deleted successfully'
    })
  } catch (error) {
    console.error('Delete invoice error:', error)

    return res.status(500).json({
      success: false,
      message: error.message
    })
  }
}

module.exports = {
  getInvoices,
  getInvoiceById,
  createInvoice,
  updateInvoice,
  issueInvoice,
  cancelInvoice,
  deleteInvoice,
  calculateTotals,
  invoiceMatchesQuotation
}
