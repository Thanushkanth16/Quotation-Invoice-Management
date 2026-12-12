const mongoose = require('mongoose')
const AuditLog = require('../models/AuditLog')
const Invoice = require('../models/Invoice')
const Quotation = require('../models/Quotation')
const ServiceRequest = require('../models/ServiceRequest')
const Payment = require('../models/Payment')

const getReferenceId = value => {
  if (!value) return ''
  return String(value._id || value)
}

const getAuditLogs = async (req, res) => {
  try {
    const logs = await AuditLog.find()
      .populate('actor', 'name email role')
      .sort({ createdAt: -1 })
      .limit(200)
    const requestIds = new Set()
    const quotationIds = new Set()
    const invoiceIds = new Set()
    const paymentIds = new Set()

    const addId = (ids, value) => {
      const id = getReferenceId(value)
      if (mongoose.isValidObjectId(id)) ids.add(id)
    }

    for (const log of logs) {
      const entityType = log.entityType.toLowerCase()
      if (entityType === 'service_request') addId(requestIds, log.entityId)
      if (entityType === 'quotation') addId(quotationIds, log.entityId)
      if (entityType === 'invoice') addId(invoiceIds, log.entityId)
      if (entityType === 'payment') addId(paymentIds, log.entityId)

      addId(requestIds, log.details?.requestId)
      addId(requestIds, log.details?.serviceRequestId)
      addId(quotationIds, log.details?.quotationId)
      addId(invoiceIds, log.details?.invoiceId)
    }

    const payments = paymentIds.size
      ? await Payment.find({ _id: { $in: [...paymentIds] } }).select('_id invoiceId').lean()
      : []
    payments.forEach(payment => addId(invoiceIds, payment.invoiceId))

    const [requests, quotations, invoices] = await Promise.all([
      requestIds.size
        ? ServiceRequest.find({ _id: { $in: [...requestIds] } }).select('_id requestNumber').lean()
        : [],
      quotationIds.size
        ? Quotation.find({ _id: { $in: [...quotationIds] } })
          .select('_id quotationNumber serviceRequestId')
          .populate('serviceRequestId', 'requestNumber')
          .lean()
        : [],
      invoiceIds.size
        ? Invoice.find({ _id: { $in: [...invoiceIds] } })
          .select('_id invoiceNumber quotationId')
          .populate({
            path: 'quotationId',
            select: 'quotationNumber serviceRequestId',
            populate: { path: 'serviceRequestId', select: 'requestNumber' }
          })
          .lean()
        : []
    ])

    const requestNumbers = new Map()
    const quotationNumbers = new Map()
    const invoiceNumbers = new Map()
    const quotationReferences = new Map()
    const invoiceReferences = new Map()
    const paymentReferences = new Map(
      payments.map(payment => [String(payment._id), getReferenceId(payment.invoiceId)])
    )
    const rememberRequest = request => {
      if (request?._id && request.requestNumber) {
        requestNumbers.set(String(request._id), request.requestNumber)
      }
    }
    const rememberQuotation = quotation => {
      if (quotation?._id && quotation.quotationNumber) {
        quotationNumbers.set(String(quotation._id), quotation.quotationNumber)
        quotationReferences.set(String(quotation._id), {
          quotationNumber: quotation.quotationNumber,
          serviceRequestId: getReferenceId(quotation.serviceRequestId)
        })
      }
      rememberRequest(quotation?.serviceRequestId)
    }

    requests.forEach(rememberRequest)
    quotations.forEach(rememberQuotation)
    invoices.forEach(invoice => {
      if (invoice._id && invoice.invoiceNumber) {
        invoiceNumbers.set(String(invoice._id), invoice.invoiceNumber)
        invoiceReferences.set(String(invoice._id), {
          invoiceNumber: invoice.invoiceNumber,
          quotationId: getReferenceId(invoice.quotationId)
        })
      }
      rememberQuotation(invoice.quotationId)
    })

    const enrichedLogs = logs.map(log => {
      const entityType = log.entityType.toLowerCase()
      const entityId = String(log.entityId)
      const details = { ...(log.details || {}) }
      const detailRequestId = getReferenceId(details.requestId || details.serviceRequestId)
      const detailQuotationId = getReferenceId(details.quotationId)
      const detailInvoiceId = getReferenceId(details.invoiceId) ||
        (entityType === 'payment' ? paymentReferences.get(entityId) : '')
      const resolveDetailReference = (idKey, numberKey, numbers) => {
        const id = getReferenceId(details[idKey])
        const number = numbers.get(id)
        if (number) {
          delete details[idKey]
          details[numberKey] = number
        }
      }

      if (entityType === 'service_request' && requestNumbers.has(entityId)) {
        details.requestNumber = requestNumbers.get(entityId)
      }
      if (entityType === 'quotation' && quotationNumbers.has(entityId)) {
        details.quotationNumber = quotationNumbers.get(entityId)
      }
      if (entityType === 'invoice' && invoiceNumbers.has(entityId)) {
        details.invoiceNumber = invoiceNumbers.get(entityId)
      }

      resolveDetailReference('requestId', 'requestNumber', requestNumbers)
      resolveDetailReference('serviceRequestId', 'requestNumber', requestNumbers)
      resolveDetailReference('quotationId', 'quotationNumber', quotationNumbers)
      resolveDetailReference('invoiceId', 'invoiceNumber', invoiceNumbers)

      const quotationReference = quotationReferences.get(
        entityType === 'quotation' ? entityId : detailQuotationId
      ) || quotationReferences.get(
        invoiceReferences.get(entityType === 'invoice' ? entityId : detailInvoiceId)?.quotationId
      )
      const invoiceReference = invoiceReferences.get(
        entityType === 'invoice' ? entityId : detailInvoiceId
      )
      const requestId = entityType === 'service_request'
        ? entityId
        : quotationReference?.serviceRequestId || detailRequestId
      const requestNumber = requestNumbers.get(requestId)

      if (entityType === 'quotation' && quotationReference?.quotationNumber) {
        details.quotationNumber = quotationReference.quotationNumber
      }
      if (entityType === 'invoice' && invoiceReference?.invoiceNumber) {
        details.invoiceNumber = invoiceReference.invoiceNumber
      }
      if (entityType === 'payment' && invoiceReference?.invoiceNumber) {
        details.invoiceNumber = invoiceReference.invoiceNumber
      }
      if (quotationReference?.quotationNumber) {
        details.quotationNumber = quotationReference.quotationNumber
      }
      if (requestNumber) details.requestNumber = requestNumber

      return { ...log.toObject(), details }
    })

    return res.status(200).json({ success: true, logs: enrichedLogs })
  } catch (error) {
    console.error('Get audit logs error:', error)
    return res.status(500).json({ success: false, message: 'Failed to retrieve audit history' })
  }
}

module.exports = { getAuditLogs }
