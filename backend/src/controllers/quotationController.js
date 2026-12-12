
const mongoose = require('mongoose')

const Quotation = require('../models/Quotation')
const Customer = require('../models/Customer')
const ServiceRequest = require('../models/ServiceRequest')
const { notifyCustomer, notifyRole, audit } = require('../utils/workflowEvents')
const {
  nextAvailableWorkflowNumber,
  nextUniqueDocumentNumber,
  parseDocumentNumber
} = require('../utils/documentNumber')

// Convert amount to safe two-decimal value
const toCents = (value) => {
  const number = Number(value)

  const cents = Math.round(number * 100)
  if (
    !Number.isFinite(number) ||
    number < 0 ||
    !Number.isSafeInteger(cents) ||
    Math.abs(number * 100 - cents) > 1e-7
  ) {
    throw new Error('Invalid financial amount')
  }

  return cents
}

const fromCents = (value) => (value / 100).toFixed(2)

// Calculate quotation totals
const calculateTotals = (items, discountRate = 0, taxRate = 0, additionalCharges = 0) => {
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
    throw new Error('Provide between 1 and 50 quotation items')
  }

  const discount = Number(discountRate)
  const tax = Number(taxRate)
  const additionalChargesCents = toCents(additionalCharges)

  if (!Number.isFinite(discount) || discount < 0 || discount > 100 ||
      Math.abs(discount * 100 - Math.round(discount * 100)) > 1e-7) {
    throw new Error('Discount rate must be between 0 and 100')
  }

  if (!Number.isFinite(tax) || tax < 0 || tax > 100 ||
      Math.abs(tax * 100 - Math.round(tax * 100)) > 1e-7) {
    throw new Error('Tax rate must be between 0 and 100')
  }
  if (!Number.isSafeInteger(additionalChargesCents)) {
    throw new Error('Additional charges must be a valid non-negative amount')
  }

  let subtotalCents = 0

  const calculatedItems = items.map((item) => {
    const quantity = Number(item.quantity)

    if (
      typeof item.description !== 'string' ||
      !item.description.trim() ||
      item.description.trim().length > 500 ||
      item.unitPrice === '' ||
      item.unitPrice === null ||
      item.unitPrice === undefined ||
      !Number.isSafeInteger(quantity) ||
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
    throw new Error('Quotation amount exceeds the supported limit')
  }

  return {
    items: calculatedItems,
    subtotal: fromCents(subtotalCents),
    additionalCharges: fromCents(additionalChargesCents),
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
      filter.status = { $ne: 'draft' }
    }

    const quotations = await Quotation.find(filter)
      .populate('customerId', 'name email phone')
      .populate({ path: 'serviceRequestId', select: '-referenceFiles.data' })
      .populate('createdBy', 'name email role')
      .populate('approvedBy', 'name email role')
      .populate('approvalHistory.by', 'name email role')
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
      .populate({ path: 'serviceRequestId', select: '-referenceFiles.data' })
      .populate('createdBy', 'name email role')
      .populate('approvedBy', 'name email role')
      .populate('approvalHistory.by', 'name email role')

    if (!quotation) {
      return res.status(404).json({
        success: false,
        message: 'Quotation not found'
      })
    }
    if (req.user.role === 'customer' && quotation.status === 'draft') {
      return res.status(404).json({ success: false, message: 'Quotation not found' })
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
      serviceRequestId,
      items,
      discountRate = 0,
      taxRate = 0,
      additionalCharges = 0,
      validUntil,
      deliveryTime = '',
      paymentTerms = ''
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

    let serviceRequest = null
    if (serviceRequestId) {
      if (!mongoose.isValidObjectId(serviceRequestId)) {
        return res.status(400).json({ success: false, message: 'Invalid service request ID' })
      }
      serviceRequest = await ServiceRequest.findById(serviceRequestId)
      if (!serviceRequest || serviceRequest.customerId.toString() !== customerId.toString()) {
        return res.status(400).json({ success: false, message: 'Service request does not belong to this customer' })
      }
      if (!['submitted', 'under_review', 'clarification_needed', 'quoted'].includes(serviceRequest.status)) {
        return res.status(400).json({ success: false, message: 'This service request is not available for quotation' })
      }
      const existing = await Quotation.findOne({ serviceRequestId, status: { $ne: 'rejected' } })
      if (existing) {
        return res.status(409).json({ success: false, message: 'A quotation already exists for this service request' })
      }
    }

    const totals = calculateTotals(items, discountRate, taxRate, additionalCharges)

    const requestNumber = serviceRequest && parseDocumentNumber(serviceRequest.requestNumber)
    if (serviceRequest && requestNumber?.prefix !== 'REQ') {
      return res.status(409).json({
        success: false,
        message: 'The service request number is not in the current format. Migrate document numbers before creating a quotation.'
      })
    }
    const quotationNumber = serviceRequest
      ? await nextAvailableWorkflowNumber('QUO', requestNumber.sequence, Quotation, 'quotationNumber')
      : await nextUniqueDocumentNumber('QUO', Quotation, 'quotationNumber')
    const quotation = await Quotation.create({
      quotationNumber,
      customerId,
      serviceRequestId: serviceRequest?._id || null,
      createdBy: req.user.id,
      ...totals,
      validUntil: validUntil ? new Date(validUntil) : null,
      deliveryTime: typeof deliveryTime === 'string' ? deliveryTime.trim() : '',
      paymentTerms: typeof paymentTerms === 'string' ? paymentTerms.trim() : '',
      status: 'draft',
      managerApproval: 'pending'
    })

    await audit(req, 'quotation.created', 'quotation', quotation._id, { quotationNumber: quotation.quotationNumber })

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
      taxRate = 0,
      additionalCharges = 0,
      validUntil,
      deliveryTime,
      paymentTerms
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

    const totals = calculateTotals(items, discountRate, taxRate, additionalCharges)

    Object.assign(quotation, totals)
    if (validUntil !== undefined) quotation.validUntil = validUntil ? new Date(validUntil) : null
    if (deliveryTime !== undefined) quotation.deliveryTime = deliveryTime.trim()
    if (paymentTerms !== undefined) quotation.paymentTerms = paymentTerms.trim()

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
    if (!quotation.deliveryTime?.trim() || !quotation.paymentTerms?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Delivery time and payment terms are required before sending a quotation'
      })
    }
    if (quotation.validUntil && quotation.validUntil <= new Date()) {
      return res.status(400).json({
        success: false,
        message: 'Quotation validity date must be in the future'
      })
    }

    quotation.status = 'sent'
    quotation.managerApproval = 'pending'

    await quotation.save()
    if (quotation.serviceRequestId) {
      await ServiceRequest.findByIdAndUpdate(quotation.serviceRequestId, {
        $set: { status: 'quoted' },
        $push: { statusHistory: { status: 'quoted', by: req.user.id, at: new Date() } }
      })
    }
    await notifyCustomer(quotation.customerId, {
      type: 'quotation.sent',
      title: 'New quotation received',
      message: `Quotation ${quotation.quotationNumber} is ready for your review.`,
      relatedType: 'quotation',
      relatedId: quotation._id
    })
    await notifyRole('manager', {
      type: 'quotation.sent',
      title: 'Quotation sent to customer',
      message: `Quotation ${quotation.quotationNumber} was sent and is awaiting the customer's decision.`,
      relatedType: 'quotation',
      relatedId: quotation._id
    })
    await audit(req, 'quotation.sent', 'quotation', quotation._id, { quotationNumber: quotation.quotationNumber })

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

    if (quotation.status !== 'accepted') {
      return res.status(400).json({
        success: false,
        message: 'Only customer-accepted quotations can be approved'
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
    quotation.approvalHistory.push({
      action: 'approved',
      by: req.user.id,
      at: new Date()
    })

    await quotation.save()
    await notifyCustomer(quotation.customerId, {
      type: 'quotation.manager_approved',
      title: 'Quotation approved',
      message: `Quotation ${quotation.quotationNumber} has been approved by the manager.`,
      relatedType: 'quotation',
      relatedId: quotation._id
    })
    await audit(req, 'quotation.manager_approved', 'quotation', quotation._id)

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

    if (quotation.status !== 'accepted') {
      return res.status(400).json({
        success: false,
        message: 'Only customer-accepted quotations can be rejected'
      })
    }

    if (quotation.managerApproval !== 'pending') {
      return res.status(400).json({
        success: false,
        message: 'Quotation has already been reviewed'
      })
    }
    const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : ''
    if (!reason) {
      return res.status(400).json({ success: false, message: 'A manager rejection reason is required' })
    }

    quotation.managerApproval = 'rejected'
    quotation.approvedBy = req.user.id
    quotation.managerRejectionReason = reason
    quotation.approvalHistory.push({
      action: 'approval_rejected',
      by: req.user.id,
      reason: quotation.managerRejectionReason,
      at: new Date()
    })

    await quotation.save()
    await notifyCustomer(quotation.customerId, {
      type: 'quotation.manager_rejected',
      title: 'Quotation not approved',
      message: `Quotation ${quotation.quotationNumber} was rejected by the manager. Reason: ${quotation.managerRejectionReason}`,
      relatedType: 'quotation',
      relatedId: quotation._id
    })
    await audit(req, 'quotation.manager_rejected', 'quotation', quotation._id, { reason: quotation.managerRejectionReason })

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
      quotation.managerApproval !== 'pending'
    ) {
      return res.status(400).json({
        success: false,
        message: 'Only sent quotations awaiting manager review can be accepted'
      })
    }
    if (quotation.validUntil && quotation.validUntil < new Date()) {
      return res.status(400).json({
        success: false,
        message: 'This quotation has expired'
      })
    }

    quotation.status = 'accepted'
    quotation.managerApproval = 'pending'
    quotation.approvalHistory.push({
      action: 'accepted',
      by: req.user.id,
      at: new Date()
    })

    await quotation.save()
    await notifyRole('manager', {
      type: 'quotation.customer_accepted',
      title: 'Customer accepted quotation',
      message: `${quotation.quotationNumber} was accepted by the customer and is ready for manager review.`,
      relatedType: 'quotation',
      relatedId: quotation._id
    })
    await audit(req, 'quotation.customer_accepted', 'quotation', quotation._id)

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
      quotation.managerApproval !== 'pending'
    ) {
      return res.status(400).json({
        success: false,
        message: 'Only sent quotations awaiting manager review can be rejected'
      })
    }
    const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : ''
    if (!reason) {
      return res.status(400).json({ success: false, message: 'A rejection reason is required' })
    }

    quotation.status = 'rejected'
    quotation.rejectionReason = reason
    quotation.approvalHistory.push({
      action: 'rejected',
      by: req.user.id,
      reason: quotation.rejectionReason,
      at: new Date()
    })

    await quotation.save()
    await notifyRole('manager', {
      type: 'quotation.customer_rejected',
      title: 'Customer rejected quotation',
      message: `${quotation.quotationNumber} was rejected by the customer. Reason: ${quotation.rejectionReason}`,
      relatedType: 'quotation',
      relatedId: quotation._id
    })
    await audit(req, 'quotation.customer_rejected', 'quotation', quotation._id, { reason: quotation.rejectionReason })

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
  rejectQuotation,
  calculateTotals
}
