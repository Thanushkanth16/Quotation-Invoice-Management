
const mongoose = require('mongoose')

const Invoice = require('../models/Invoice')
const Customer = require('../models/Customer')
const Quotation = require('../models/Quotation')

// Calculate invoice totals safely using cents
const calculateTotals = (items, discountRate = 0, taxRate = 0) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('At least one invoice item is required')
  }

  const discount = Number(discountRate)
  const tax = Number(taxRate)

  if (
    !Number.isFinite(discount) ||
    !Number.isFinite(tax) ||
    discount < 0 ||
    discount > 100 ||
    tax < 0 ||
    tax > 100
  ) {
    throw new Error('Invalid discount or tax rate')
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
      unitPrice * 100 > Number.MAX_SAFE_INTEGER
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

  const discountCents = Math.round(subtotalCents * discount / 100)
  const taxableCents = subtotalCents - discountCents
  const taxCents = Math.round(taxableCents * tax / 100)
  const totalCents = taxableCents + taxCents

  return {
    items: calculatedItems,
    subtotal: (subtotalCents / 100).toFixed(2),
    discountRate: discount.toFixed(2),
    discountAmount: (discountCents / 100).toFixed(2),
    taxRate: tax.toFixed(2),
    taxAmount: (taxCents / 100).toFixed(2),
    total: (totalCents / 100).toFixed(2)
  }
}

// Get all invoices
const getInvoices = async (req, res) => {
  try {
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
    }

    const invoices = await Invoice.find(filter)
      .populate('customerId', 'name email phone')
      .populate('createdBy', 'name email role')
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
      items,
      discountRate = 0,
      taxRate = 0,
      dueDate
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

    if (parsedDueDate <= new Date()) {
      return res.status(400).json({
        success: false,
        message: 'Due date must be in the future'
      })
    }

    const totals = calculateTotals(items, discountRate, taxRate)

    const invoice = await Invoice.create({
      invoiceNumber: `INV-${Date.now()}`,
      quotationId,
      customerId,
      createdBy: req.user.id,
      ...totals,
      paidAmount: '0.00',
      balance: totals.total,
      status: 'draft',
      dueDate: parsedDueDate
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

    const {
      items,
      discountRate = 0,
      taxRate = 0,
      dueDate
    } = req.body

    if (!dueDate || Number.isNaN(Date.parse(dueDate))) {
      return res.status(400).json({
        success: false,
        message: 'Valid due date is required'
      })
    }

    const parsedDueDate = new Date(dueDate)

    if (parsedDueDate <= new Date()) {
      return res.status(400).json({
        success: false,
        message: 'Due date must be in the future'
      })
    }

    const totals = calculateTotals(items, discountRate, taxRate)

    invoice.items = totals.items
    invoice.subtotal = totals.subtotal
    invoice.discountRate = totals.discountRate
    invoice.discountAmount = totals.discountAmount
    invoice.taxRate = totals.taxRate
    invoice.taxAmount = totals.taxAmount
    invoice.total = totals.total
    invoice.balance = totals.total
    invoice.dueDate = parsedDueDate

    await invoice.save()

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

    invoice.status = 'issued'

    await invoice.save()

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

    await invoice.save()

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
  deleteInvoice
}
