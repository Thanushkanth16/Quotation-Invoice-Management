const mongoose = require('mongoose')
const ServiceRequest = require('../models/ServiceRequest')
const Customer = require('../models/Customer')
const User = require('../models/User')
const { notifyCustomer, notifyRole, audit } = require('../utils/workflowEvents')
const { nextDocumentNumber } = require('../utils/documentNumber')

const serializeServiceRequest = (request) => {
  const result = request.toObject()
  result.referenceFiles = (result.referenceFiles || []).map(({ data, ...file }) => file)
  return result
}

const statusTransitions = {
  submitted: ['under_review', 'clarification_needed'],
  under_review: ['clarification_needed'],
  clarification_needed: ['under_review'],
  quoted: ['completed'],
  cancelled: [],
  completed: []
}

const getServiceRequests = async (req, res) => {
  try {
    const filter = {}
    if (req.user.role === 'customer') {
      const customer = await Customer.findOne({ userId: req.user.id })
      if (!customer) return res.status(200).json({ success: true, count: 0, requests: [] })
      filter.customerId = customer._id
    }

    const requests = await ServiceRequest.find(filter)
      .select('-referenceFiles.data')
      .populate('customerId', 'name email phone')
      .populate('assignedTo', 'name email role')
      .populate('statusHistory.by', 'name role')
      .sort({ createdAt: -1 })
    return res.status(200).json({ success: true, count: requests.length, requests })
  } catch (error) {
    console.error('Get service requests error:', error)
    return res.status(500).json({ success: false, message: 'Failed to retrieve service requests' })
  }
}

const createServiceRequest = async (req, res) => {
  try {
    const customer = await Customer.findOne({ userId: req.user.id })
    if (!customer) return res.status(404).json({ success: false, message: 'Customer profile not found' })

    const quantity = Number(req.body.quantity)
    const budget = req.body.preferredBudget
    const preferredBudget = budget === '' || budget == null ? null : Number(budget)
    const priority = req.body.priority ?? 'medium'
    const requiredDate = req.body.requiredDate ? new Date(req.body.requiredDate) : null
    const serviceName = req.body.serviceName
    const description = req.body.description
    const detailedRequirements = req.body.detailedRequirements ?? ''
    const additionalNotes = req.body.additionalNotes ?? ''
    if (typeof serviceName !== 'string' ||
        serviceName.trim().length < 2 ||
        serviceName.trim().length > 120 ||
        typeof description !== 'string' ||
        !description.trim() ||
        description.trim().length > 2000 ||
        typeof detailedRequirements !== 'string' ||
        detailedRequirements.trim().length > 5000 ||
        typeof additionalNotes !== 'string' ||
        additionalNotes.trim().length > 2000 ||
        !Number.isSafeInteger(quantity) || quantity < 1 ||
        (requiredDate && (
          Number.isNaN(requiredDate.getTime()) ||
          requiredDate < new Date(new Date().setHours(0, 0, 0, 0))
        )) ||
        (preferredBudget !== null && (!Number.isFinite(preferredBudget) || preferredBudget < 0)) ||
        !['high', 'medium', 'low'].includes(priority)) {
      return res.status(400).json({ success: false, message: 'Valid service request details are required' })
    }

    const requestNumber = await nextDocumentNumber('REQ')
    const request = await ServiceRequest.create({
      requestNumber,
      customerId: customer._id,
      serviceName: serviceName.trim(),
      quantity,
      description: description.trim(),
      detailedRequirements: detailedRequirements.trim(),
      preferredBudget: preferredBudget === null ? null : preferredBudget.toFixed(2),
      requiredDate,
      priority,
      referenceFiles: (req.files || []).map(file => ({
        data: file.buffer,
        contentType: file.mimetype,
        fileName: file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100)
      })),
      additionalNotes: additionalNotes.trim(),
      statusHistory: [{ status: 'submitted', by: req.user.id }]
    })

    await request.populate('customerId', 'name email phone')
    await notifyRole('staff', {
      type: 'service_request.created',
      title: 'New service request',
      message: `${customer.name} submitted ${request.requestNumber} for ${request.serviceName}.`,
      relatedType: 'service_request',
      relatedId: request._id
    })
    await notifyRole('manager', {
      type: 'service_request.created',
      title: 'New service request',
      message: `${customer.name} submitted ${request.requestNumber} for ${request.serviceName}.`,
      relatedType: 'service_request',
      relatedId: request._id
    })
    await audit(req, 'service_request.created', 'service_request', request._id, { requestNumber: request.requestNumber })

    return res.status(201).json({
      success: true,
      message: 'Service request submitted successfully',
      request: serializeServiceRequest(request)
    })
  } catch (error) {
    console.error('Create service request error:', error)
    return res.status(400).json({ success: false, message: error.message })
  }
}

const updateServiceRequestStatus = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid service request ID' })
    }

    const request = await ServiceRequest.findById(req.params.id)
    if (!request) return res.status(404).json({ success: false, message: 'Service request not found' })

    if (req.body.staffNotes !== undefined && typeof req.body.staffNotes !== 'string') {
      return res.status(400).json({ success: false, message: 'Staff notes must be text' })
    }
    if (req.body.status && !Object.hasOwn(statusTransitions, req.body.status)) {
      return res.status(400).json({ success: false, message: 'Invalid request status' })
    }

    if (req.body.status) {
      const statusChanged = req.body.status !== request.status
      if (statusChanged && !statusTransitions[request.status]?.includes(req.body.status)) {
        return res.status(400).json({ success: false, message: 'Invalid service request status transition' })
      }
      if (statusChanged) {
        request.status = req.body.status
        request.statusHistory.push({
          status: req.body.status,
          by: req.user.id,
          note: req.body.staffNotes?.trim() || ''
        })
      }
    }
    if (req.body.staffNotes !== undefined) {
      request.staffNotes = req.body.staffNotes.trim()
    }
    if (req.body.assignedTo) {
      if (!mongoose.isValidObjectId(req.body.assignedTo)) {
        return res.status(400).json({ success: false, message: 'Invalid assigned staff ID' })
      }
      const assignee = await User.findOne({
        _id: req.body.assignedTo,
        role: 'staff',
        isActive: true
      }).select('_id')
      if (!assignee) {
        return res.status(400).json({ success: false, message: 'Assigned user must be an active staff member' })
      }
      request.assignedTo = req.body.assignedTo
    }

    await request.save()
    await notifyCustomer(request.customerId, {
      type: 'service_request.updated',
      title: 'Service request updated',
      message: `Your request ${request.requestNumber} is now ${request.status.replace(/_/g, ' ')}.${request.staffNotes ? ` Staff note: ${request.staffNotes}` : ''}`,
      relatedType: 'service_request',
      relatedId: request._id
    })
    await audit(req, 'service_request.updated', 'service_request', request._id, { status: request.status })
    return res.status(200).json({
      success: true,
      message: 'Service request updated',
      request: serializeServiceRequest(request)
    })
  } catch (error) {
    console.error('Update service request error:', error)
    return res.status(500).json({ success: false, message: 'Failed to update service request' })
  }
}

const cancelServiceRequest = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid service request ID' })
    }
    const customer = await Customer.findOne({ userId: req.user.id })
    const request = await ServiceRequest.findById(req.params.id)
    if (!request) return res.status(404).json({ success: false, message: 'Service request not found' })
    if (!customer || request.customerId.toString() !== customer._id.toString()) {
      return res.status(403).json({ success: false, message: 'You cannot cancel this service request' })
    }
    if (!['submitted', 'under_review', 'clarification_needed'].includes(request.status)) {
      return res.status(400).json({ success: false, message: 'This service request can no longer be cancelled' })
    }
    request.status = 'cancelled'
    request.statusHistory.push({ status: 'cancelled', by: req.user.id })
    await request.save()
    await notifyRole('staff', {
      type: 'service_request.cancelled',
      title: 'Service request cancelled',
      message: `${request.requestNumber} was cancelled by the customer.`,
      relatedType: 'service_request',
      relatedId: request._id
    })
    await audit(req, 'service_request.cancelled', 'service_request', request._id)
    return res.status(200).json({
      success: true,
      message: 'Service request cancelled',
      request: serializeServiceRequest(request)
    })
  } catch (error) {
    console.error('Cancel service request error:', error)
    return res.status(500).json({ success: false, message: 'Failed to cancel service request' })
  }
}

const getServiceRequestFile = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(req.params.fileId)) {
      return res.status(400).json({ success: false, message: 'Invalid service request or file ID' })
    }

    let filter = { _id: req.params.id }
    if (req.user.role === 'customer') {
      const customer = await Customer.findOne({ userId: req.user.id }).select('_id')
      if (!customer) return res.status(404).json({ success: false, message: 'Service request file not found' })
      filter.customerId = customer._id
    }
    const request = await ServiceRequest.findOne(filter).select('referenceFiles')
    if (!request) return res.status(404).json({ success: false, message: 'Service request file not found' })
    const file = request.referenceFiles.id(req.params.fileId)
    if (!file) return res.status(404).json({ success: false, message: 'Service request file not found' })

    const fileName = file.fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100)
    res.setHeader('Content-Type', file.contentType)
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
    return res.send(file.data)
  } catch (error) {
    console.error('Download service request file error:', error)
    return res.status(500).json({ success: false, message: 'Failed to retrieve service request file' })
  }
}

module.exports = { getServiceRequests, createServiceRequest, updateServiceRequestStatus, cancelServiceRequest, getServiceRequestFile }
