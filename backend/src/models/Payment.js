
const mongoose = require('mongoose')

const paymentSchema = new mongoose.Schema(
  {
    invoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      required: true
    },

    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: true
    },

    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },

    amount: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
      min: 0.01
    },

    paymentMethod: {
      type: String,
      enum: ['cash', 'bank_transfer', 'card'],
      required: true
    },

    transactionReference: {
      type: String,
      trim: true,
      default: null
    },

    paymentDate: {
      type: Date,
      default: Date.now
    },

    notes: {
      type: String,
      trim: true,
      default: ''
    },

    status: {
      type: String,
      enum: ['completed', 'refunded'],
      default: 'completed'
    }
  },
  { timestamps: true }
)

module.exports = mongoose.model('Payment', paymentSchema)
