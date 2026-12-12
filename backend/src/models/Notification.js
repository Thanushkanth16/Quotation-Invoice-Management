const mongoose = require('mongoose')

const notificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    relatedType: { type: String, enum: ['service_request', 'quotation', 'invoice', 'payment'], default: null },
    relatedId: { type: mongoose.Schema.Types.ObjectId, default: null },
    readAt: { type: Date, default: null }
  },
  { timestamps: true }
)

notificationSchema.index({ recipient: 1, createdAt: -1 })

module.exports = mongoose.model('Notification', notificationSchema)
