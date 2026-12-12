const Customer = require('../models/Customer')
const User = require('../models/User')
const Notification = require('../models/Notification')
const AuditLog = require('../models/AuditLog')

const notifyUsers = async (users, notification) => {
  const recipients = [...new Set(users.map(user => String(user._id)))]
  if (!recipients.length) return
  await Notification.insertMany(recipients.map(recipient => ({
    ...notification,
    recipient
  })))
}

const notifyCustomer = async (customerId, notification) => {
  const customer = await Customer.findById(customerId).select('userId')
  if (!customer) return
  await notifyUsers([{ _id: customer.userId }], notification)
}

const notifyRole = async (role, notification) => {
  const users = await User.find({ role, isActive: true }).select('_id')
  await notifyUsers(users, notification)
}

const audit = async (req, action, entityType, entityId, details = {}) => {
  await AuditLog.create({
    actor: req.user.id,
    action,
    entityType,
    entityId,
    details
  })
}

module.exports = { notifyCustomer, notifyRole, audit }
