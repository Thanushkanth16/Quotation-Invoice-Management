
const mongoose = require('mongoose')
const Invoice = require('../models/Invoice')
const Customer = require('../models/Customer')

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
      !item.description ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      !Number.isFinite(unitPrice) ||
      unitPrice < 0
    ) {
      throw new Error('Invalid invoice item details')
    }

    const unitPriceCents = Math.round(unitPrice * 100)
    const amountCents = unitPriceCents * quantity

    subtotalCents += amountCents

    return {
      description: item.description,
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

    // Customers can only view their own invoices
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

    res.status(200).json({
      success: true,
      count: invoices.length,
      invoices
    })
  } catch (error) {
    console.error('Get invoices error:', error)

    res.status(500).json({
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

    res.status(200).json({
      success: true,
      invoice
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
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

    const customer = await Customer.findById(customerId)

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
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
      quotationId: quotationId || null,
      customerId,
      createdBy: req.user.id,
      ...totals,
      paidAmount: '0.00',
      balance: totals.total,
      status: 'draft',
      dueDate: parsedDueDate
    })

    res.status(201).json({
      success: true,
      message: 'Invoice created successfully',
      invoice
    })
  } catch (error) {
    res.status(400).json({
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

    res.status(200).json({
      success: true,
      message: 'Invoice updated successfully',
      invoice
    })
  } catch (error) {
    res.status(400).json({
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

    res.status(200).json({
      success: true,
      message: 'Invoice issued successfully',
      invoice
    })
  } catch (error) {
    res.status(500).json({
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

    res.status(200).json({
      success: true,
      message: 'Invoice deleted successfully'
    })
  } catch (error) {
    res.status(500).json({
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
  deleteInvoice
}
