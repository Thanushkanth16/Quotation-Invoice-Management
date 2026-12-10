
const mongoose = require('mongoose')

const Quotation = require('../models/Quotation')
const Customer = require('../models/Customer')

// Convert amount to safe two-decimal value
const toCents = (value) => {
  const number = Number(value)

  if (!Number.isFinite(number) || number < 0) {
    throw new Error('Invalid financial amount')
  }

  return Math.round(number * 100)
}

const fromCents = (value) => (value / 100).toFixed(2)

// Calculate quotation totals on the server
const calculateTotals = (items, discountRate = 0, taxRate = 0) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('At least one item is required')
  }

  const discount = Number(discountRate)
  const tax = Number(taxRate)

  if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
    throw new Error('Discount rate must be between 0 and 100')
  }

  if (!Number.isFinite(tax) || tax < 0 || tax > 100) {
    throw new Error('Tax rate must be between 0 and 100')
  }

  let subtotalCents = 0

  const calculatedItems = items.map((item) => {
    const quantity = Number(item.quantity)

    if (
      !item.description ||
      !Number.isInteger(quantity) ||
      quantity < 1
    ) {
      throw new Error('Invalid quotation item')
    }

    const unitPriceCents = toCents(item.unitPrice)
    const amountCents = unitPriceCents * quantity

    subtotalCents += amountCents

    return {
      description: item.description.trim(),
      quantity,
      unitPrice: fromCents(unitPriceCents),
      amount: fromCents(amountCents)
    }
  })

  const discountCents = Math.round(subtotalCents * discount / 100)
  const taxableCents = subtotalCents - discountCents
  const taxCents = Math.round(taxableCents * tax / 100)
  const totalCents = taxableCents + taxCents

  return {
    items: calculatedItems,
    subtotal: fromCents(subtotalCents),
    discountRate: discount.toFixed(2),
    discountAmount: fromCents(discountCents),
    taxRate: tax.toFixed(2),
    taxAmount: fromCents(taxCents),
    total: fromCents(totalCents)
  }
}

// Get quotations
// Admin, Manager and Staff can view all quotations.
// Customer can view only their own quotations.
const getQuotations = async (req, res) => {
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
          quotations: []
        })
      }

      filter.customerId = customer._id
    }

    const quotations = await Quotation.find(filter)
      .populate('customerId', 'name email phone')
      .populate('createdBy', 'name email role')
      .populate('approvedBy', 'name email role')
      .sort({ createdAt: -1 })

    res.status(200).json({
      success: true,
      count: quotations.length,
      quotations
    })
  } catch (error) {
    console.error('Get quotations error:', error)

    res.status(500).json({
      success: false,
      message: 'Failed to retrieve quotations'
    })
  }
}

// Get quotation by ID
const getQuotationById = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid quotation ID'
      })
    }

    const quotation = await Quotation.findById(req.params.id)
      .populate('customerId', 'name email phone')
      .populate('createdBy', 'name email role')
      .populate('approvedBy', 'name email role')

    if (!quotation) {
      return res.status(404).json({
        success: false,
        message: 'Quotation not found'
      })
    }

    res.status(200).json({
      success: true,
      quotation
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
}

// Create quotation
const createQuotation = async (req, res) => {
  try {
    const { customerId, items, discountRate = 0, taxRate = 0 } = req.body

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

    const totals = calculateTotals(items, discountRate, taxRate)

    const quotation = await Quotation.create({
      quotationNumber: `QUO-${Date.now()}`,
      customerId,
      createdBy: req.user.id,
      ...totals,
      status: 'draft',
      managerApproval: 'pending'
    })

    res.status(201).json({
      success: true,
      message: 'Quotation created successfully',
      quotation
    })
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    })
  }
}

// Update quotation
const updateQuotation = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid quotation ID'
      })
    }

    const quotation = await Quotation.findById(req.params.id)

    if (!quotation) {
      return res.status(404).json({
        success: false,
        message: 'Quotation not found'
      })
    }

    if (
      quotation.status !== 'draft' ||
      quotation.managerApproval !== 'pending'
    ) {
      return res.status(400).json({
        success: false,
        message: 'Only draft quotations can be updated'
      })
    }

    if (
      req.user.role === 'staff' &&
      quotation.createdBy.toString() !== req.user.id
    ) {
      return res.status(403).json({
        success: false,
        message: 'You can only update your own quotations'
      })
    }

    const { customerId, items, discountRate = 0, taxRate = 0 } = req.body

    if (customerId !== undefined) {
      if (!mongoose.isValidObjectId(customerId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid customer ID'
        })
      }

      const customer = await Customer.findById(customerId)

      if (!customer) {
        return res.status(404).json({
          success: false,
          message: 'Customer not found'
        })
      }

      quotation.customerId = customerId
    }

    const totals = calculateTotals(items, discountRate, taxRate)

    Object.assign(quotation, totals)

    await quotation.save()

    res.status(200).json({
      success: true,
      message: 'Quotation updated successfully',
      quotation
    })
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    })
  }
}

// Delete quotation
const deleteQuotation = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid quotation ID'
      })
    }

    const quotation = await Quotation.findById(req.params.id)

    if (!quotation) {
      return res.status(404).json({
        success: false,
        message: 'Quotation not found'
      })
    }

    if (quotation.status !== 'draft') {
      return res.status(400).json({
        success: false,
        message: 'Only draft quotations can be deleted'
      })
    }

    if (
      req.user.role === 'staff' &&
      quotation.createdBy.toString() !== req.user.id
    ) {
      return res.status(403).json({
        success: false,
        message: 'You can only delete your own quotations'
      })
    }

    await quotation.deleteOne()

    res.status(200).json({
      success: true,
      message: 'Quotation deleted successfully'
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
}

module.exports = {
  getQuotations,
  getQuotationById,
  createQuotation,
  updateQuotation,
  deleteQuotation
}
