
const mongoose = require('mongoose')

const quotationItemSchema = new mongoose.Schema(
  {
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: { validator: Number.isSafeInteger, message: 'Quantity must be a positive whole number' }
    },
    unitPrice: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
      min: 0
    },
    amount: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
      min: 0
    }
  },
  { _id: false }
)

const quotationSchema = new mongoose.Schema(
  {
    quotationNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },

    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: true
    },
    serviceRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceRequest',
      default: null
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },

    items: {
      type: [quotationItemSchema],
      required: true,
      validate: {
        validator: items => items.length > 0 && items.length <= 50,
        message: 'A quotation must contain between 1 and 50 items'
      }
    },

    subtotal: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
      min: 0
    },

    discountRate: {
      type: mongoose.Schema.Types.Decimal128,
      default: 0,
      min: 0,
      max: 100
    },

    discountAmount: {
      type: mongoose.Schema.Types.Decimal128,
      default: 0,
      min: 0
    },
    additionalCharges: {
      type: mongoose.Schema.Types.Decimal128,
      default: 0,
      min: 0
    },

    taxRate: {
      type: mongoose.Schema.Types.Decimal128,
      default: 0,
      min: 0,
      max: 100
    },

    taxAmount: {
      type: mongoose.Schema.Types.Decimal128,
      default: 0,
      min: 0
    },

    total: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
      min: 0
    },

    status: {
      type: String,
      enum: ['draft', 'sent', 'accepted', 'rejected'],
      default: 'draft'
    },

    managerApproval: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending'
    },

    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    rejectionReason: { type: String, trim: true, default: '' },
    managerRejectionReason: { type: String, trim: true, default: '' },
    validUntil: { type: Date, default: null },
    deliveryTime: { type: String, trim: true, default: '', maxlength: 500 },
    paymentTerms: { type: String, trim: true, default: '', maxlength: 1000 },
    approvalHistory: {
      type: [{
        action: { type: String, enum: ['accepted', 'rejected', 'approved', 'approval_rejected'], required: true },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        reason: { type: String, default: '' },
        at: { type: Date, default: Date.now }
      }],
      default: []
    }
  },
  {
    timestamps: true
  }
)

module.exports = mongoose.model('Quotation', quotationSchema)
