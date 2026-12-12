const mongoose = require('mongoose')
const Notification = require('../models/Notification')
const ServiceRequest = require('../models/ServiceRequest')
const Quotation = require('../models/Quotation')
const Invoice = require('../models/Invoice')
const Payment = require('../models/Payment')

const serializeNotifications = async notifications => {
  const idsFor = type => notifications
    .filter(notification => notification.relatedType === type && notification.relatedId)
    .map(notification => notification.relatedId)
  const [requests, quotations, invoices, payments] = await Promise.all([
    ServiceRequest.find({ _id: { $in: idsFor('service_request') } }).select('_id requestNumber').lean(),
    Quotation.find({ _id: { $in: idsFor('quotation') } }).select('_id quotationNumber').lean(),
    Invoice.find({ _id: { $in: idsFor('invoice') } }).select('_id invoiceNumber').lean(),
    Payment.find({ _id: { $in: idsFor('payment') } })
      .select('_id invoiceId')
      .populate('invoiceId', 'invoiceNumber')
      .lean()
  ])
  const numbers = {
    service_request: new Map(requests.map(item => [String(item._id), item.requestNumber])),
    quotation: new Map(quotations.map(item => [String(item._id), item.quotationNumber])),
    invoice: new Map(invoices.map(item => [String(item._id), item.invoiceNumber])),
    payment: new Map(payments.map(item => [String(item._id), item.invoiceId?.invoiceNumber || '']))
  }

  return notifications.map(notification => {
    const result = notification.toObject()
    const currentNumber = numbers[notification.relatedType]?.get(String(notification.relatedId))
    if (currentNumber) {
      result.message = result.message.replace(
        /\b(?:REQ|QUO|INV)-\d{5}(?:-R\d{2,})?\b/g,
        currentNumber
      )
    }
    return result
  })
}

const getNotifications = async (req, res) => {
  try {
    const notifications = await Notification.find({ recipient: req.user.id })
      .sort({ createdAt: -1 })
      .limit(50)
    return res.status(200).json({
      success: true,
      notifications: await serializeNotifications(notifications)
    })
  } catch (error) {
    console.error('Get notifications error:', error)
    return res.status(500).json({ success: false, message: 'Failed to retrieve notifications' })
  }
}

const markRead = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid notification ID' })
    }
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipient: req.user.id },
      { $set: { readAt: new Date() } },
      { new: true }
    )
    if (!notification) return res.status(404).json({ success: false, message: 'Notification not found' })
    const [serializedNotification] = await serializeNotifications([notification])
    return res.status(200).json({ success: true, notification: serializedNotification })
  } catch (error) {
    console.error('Mark notification read error:', error)
    return res.status(500).json({ success: false, message: 'Failed to update notification' })
  }
}

module.exports = { getNotifications, markRead }
