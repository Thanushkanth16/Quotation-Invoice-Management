
const mongoose = require('mongoose')

const Quotation = require('../models/Quotation')
const Customer = require('../models/Customer')

// Convert amount to safe two-decimal value
const toCents = (value) => {
  const number = Number(value)

  if (!Number.isFinite(number) || number < 0 || !Number.isSafeInteger(Math.round(number * 100))) {
    throw new Error('Invalid financial amount')
  }

  return Math.round(number * 100)
}

const fromCents = (value) => (value / 100).toFixed(2)

// Calculate quotation totals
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
      typeof item.description !== 'string' ||
      !item.description.trim() ||
      !Number.isInteger(quantity) ||
      quantity < 1
    ) {
      throw new Error('Invalid quotation item')
    }

    const unitPriceCents = toCents(item.unitPrice)
    const amountCents = unitPriceCents * quantity

    if (
      !Number.isSafeInteger(amountCents) ||
      !Number.isSafeInteger(subtotalCents + amountCents)
    ) {
      throw new Error('Quotation amount exceeds the supported limit')
    }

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
const getQuotations = async (req, res) => {
  try {
    const filter = {}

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

    return res.status(200).json({
      success: true,
      count: quotations.length,
      quotations
    })
  } catch (error) {
    console.error('Get quotations error:', error)

    return res.status(500).json({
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

    if (req.user.role === 'customer') {
      const customer = await Customer.findOne({
        userId: req.user.id
      })

      if (
        !customer ||
        quotation.customerId._id.toString() !== customer._id.toString()
      ) {
        return res.status(403).json({
          success: false,
          message: 'You are not authorized to access this quotation'
        })
      }
    }

    return res.status(200).json({
      success: true,
      quotation
    })
  } catch (error) {
    console.error('Get quotation by ID error:', error)

    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve quotation'
    })
  }
}

// Create quotation
const createQuotation = async (req, res) => {
  try {
    const {
      customerId,
      items,
      discountRate = 0,
      taxRate = 0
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

    const totals = calculateTotals(items, discountRate, taxRate)

    const quotation = await Quotation.create({
      quotationNumber: `QUO-${Date.now()}`,
      customerId,
      createdBy: req.user.id,
      ...totals,
      status: 'draft',
      managerApproval: 'pending'
    })

    return res.status(201).json({
      success: true,
      message: 'Quotation created successfully',
      quotation
    })
  } catch (error) {
    console.error('Create quotation error:', error)

    return res.status(400).json({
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

    const {
      customerId,
      items,
      discountRate = 0,
      taxRate = 0
    } = req.body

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

    return res.status(200).json({
      success: true,
      message: 'Quotation updated successfully',
      quotation
    })
  } catch (error) {
    console.error('Update quotation error:', error)

    return res.status(400).json({
      success: false,
      message: error.message
    })
  }
}

// Send quotation to customer
const sendQuotation = async (req, res) => {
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
        message: 'Only draft quotations can be sent'
      })
    }

    quotation.status = 'sent'
    quotation.managerApproval = 'pending'

    await quotation.save()

    return res.status(200).json({
      success: true,
      message: 'Quotation sent successfully',
      quotation
    })
  } catch (error) {
    console.error('Send quotation error:', error)

    return res.status(500).json({
      success: false,
      message: 'Failed to send quotation'
    })
  }
}

// Manager approves quotation
const approveQuotation = async (req, res) => {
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

    if (quotation.status !== 'sent') {
      return res.status(400).json({
        success: false,
        message: 'Only sent quotations can be approved'
      })
    }

    if (quotation.managerApproval !== 'pending') {
      return res.status(400).json({
        success: false,
        message: 'Quotation has already been reviewed'
      })
    }

    quotation.managerApproval = 'approved'
    quotation.approvedBy = req.user.id

    await quotation.save()

    return res.status(200).json({
      success: true,
      message: 'Quotation approved successfully',
      quotation
    })
  } catch (error) {
    console.error('Approve quotation error:', error)

    return res.status(500).json({
      success: false,
      message: 'Failed to approve quotation'
    })
  }
}

// Manager rejects quotation approval
const rejectQuotationApproval = async (req, res) => {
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

    if (quotation.status !== 'sent') {
      return res.status(400).json({
        success: false,
        message: 'Only sent quotations can be rejected'
      })
    }

    if (quotation.managerApproval !== 'pending') {
      return res.status(400).json({
        success: false,
        message: 'Quotation has already been reviewed'
      })
    }

    quotation.managerApproval = 'rejected'
    quotation.approvedBy = req.user.id

    await quotation.save()

    return res.status(200).json({
      success: true,
      message: 'Quotation approval rejected',
      quotation
    })
  } catch (error) {
    console.error('Reject quotation approval error:', error)

    return res.status(500).json({
      success: false,
      message: 'Failed to reject quotation approval'
    })
  }
}

// Customer accepts quotation
const acceptQuotation = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid quotation ID'
      })
    }

    const customer = await Customer.findOne({
      userId: req.user.id
    })

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer profile not found'
      })
    }

    const quotation = await Quotation.findById(req.params.id)

    if (!quotation) {
      return res.status(404).json({
        success: false,
        message: 'Quotation not found'
      })
    }

    if (quotation.customerId.toString() !== customer._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to accept this quotation'
      })
    }

    if (
      quotation.status !== 'sent' ||
      quotation.managerApproval !== 'approved'
    ) {
      return res.status(400).json({
        success: false,
        message: 'Only manager-approved sent quotations can be accepted'
      })
    }

    quotation.status = 'accepted'

    await quotation.save()

    return res.status(200).json({
      success: true,
      message: 'Quotation accepted successfully',
      quotation
    })
  } catch (error) {
    console.error('Accept quotation error:', error)

    return res.status(500).json({
      success: false,
      message: 'Failed to accept quotation'
    })
  }
}

// Customer rejects quotation
const rejectQuotation = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid quotation ID'
      })
    }

    const customer = await Customer.findOne({
      userId: req.user.id
    })

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer profile not found'
      })
    }

    const quotation = await Quotation.findById(req.params.id)

    if (!quotation) {
      return res.status(404).json({
        success: false,
        message: 'Quotation not found'
      })
    }

    if (quotation.customerId.toString() !== customer._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to reject this quotation'
      })
    }

    if (
      quotation.status !== 'sent' ||
      quotation.managerApproval !== 'approved'
    ) {
      return res.status(400).json({
        success: false,
        message: 'Only manager-approved sent quotations can be rejected'
      })
    }

    quotation.status = 'rejected'

    await quotation.save()

    return res.status(200).json({
      success: true,
      message: 'Quotation rejected successfully',
      quotation
    })
  } catch (error) {
    console.error('Reject quotation error:', error)

    return res.status(500).json({
      success: false,
      message: 'Failed to reject quotation'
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

    if (
      quotation.status !== 'draft' ||
      quotation.managerApproval !== 'pending'
    ) {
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

    return res.status(200).json({
      success: true,
      message: 'Quotation deleted successfully'
    })
  } catch (error) {
    console.error('Delete quotation error:', error)

    return res.status(500).json({
      success: false,
      message: 'Failed to delete quotation'
    })
  }
}

module.exports = {
  getQuotations,
  getQuotationById,
  createQuotation,
  updateQuotation,
  deleteQuotation,
  sendQuotation,
  approveQuotation,
  rejectQuotationApproval,
  acceptQuotation,
  rejectQuotation
}
