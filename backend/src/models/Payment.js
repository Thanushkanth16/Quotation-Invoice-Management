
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
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    verifiedAt: {
      type: Date,
      default: null
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: ''
    },
    receipt: {
      data: { type: Buffer, default: null },
      contentType: { type: String, default: '' },
      fileName: { type: String, default: '' }
    },
    verificationNotes: {
      type: String,
      trim: true,
      default: ''
    },
    reservationHeld: {
      type: Boolean,
      default: false
    },
    fullUpfrontPayment: {
      type: Boolean,
      default: false
    },
    paymentGateway: {
      type: String,
      enum: ['payhere', null],
      default: null
    },
    gatewayOrderId: {
      type: String,
      trim: true,
      default: null
    },
    gatewayStatus: {
      type: String,
      trim: true,
      default: ''
    },

    amount: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
      min: 0.01
    },

    paymentMethod: {
      type: String,
      enum: ['cash', 'bank_transfer', 'card', 'online'],
      required: true
    },

    transactionReference: {
      type: String,
      trim: true,
      default: null,
      maxlength: 100
    },

    paymentDate: {
      type: Date,
      default: Date.now
    },

    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000
    },

    status: {
      type: String,
      enum: ['pending', 'verifying', 'verified', 'rejected', 'refunded', 'completed'],
      default: 'pending'
    }
  },
  { timestamps: true }
)

paymentSchema.index(
  { gatewayOrderId: 1 },
  { unique: true, partialFilterExpression: { gatewayOrderId: { $type: 'string' } } }
)

module.exports = mongoose.model('Payment', paymentSchema)
