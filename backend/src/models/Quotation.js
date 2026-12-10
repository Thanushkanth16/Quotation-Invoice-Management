
const mongoose = require('mongoose')

const quotationItemSchema = new mongoose.Schema(
  {
    description: {
      type: String,
      required: true,
      trim: true
    },
    quantity: {
      type: Number,
      required: true,
      min: 1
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

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },

    items: {
      type: [quotationItemSchema],
      required: true,
      validate: {
        validator: items => items.length > 0,
        message: 'At least one quotation item is required'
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
    }
  },
  {
    timestamps: true
  }
)

module.exports = mongoose.model('Quotation', quotationSchema)
