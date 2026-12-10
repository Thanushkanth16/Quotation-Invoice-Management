
const mongoose = require('mongoose')

const invoiceItemSchema = new mongoose.Schema(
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
      required: true
    },
    amount: {
      type: mongoose.Schema.Types.Decimal128,
      required: true
    }
  },
  { _id: false }
)

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: {
      type: String,
      required: true,
      unique: true
    },
    quotationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Quotation',
      default: null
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
      type: [invoiceItemSchema],
      required: true
    },
    subtotal: {
      type: mongoose.Schema.Types.Decimal128,
      required: true
    },
    discountRate: {
      type: mongoose.Schema.Types.Decimal128,
      default: 0
    },
    discountAmount: {
      type: mongoose.Schema.Types.Decimal128,
      default: 0
    },
    taxRate: {
      type: mongoose.Schema.Types.Decimal128,
      default: 0
    },
    taxAmount: {
      type: mongoose.Schema.Types.Decimal128,
      default: 0
    },
    total: {
      type: mongoose.Schema.Types.Decimal128,
      required: true
    },
    paidAmount: {
      type: mongoose.Schema.Types.Decimal128,
      default: 0
    },
    balance: {
      type: mongoose.Schema.Types.Decimal128,
      required: true
    },
    status: {
      type: String,
      enum: ['draft', 'issued', 'partially_paid', 'paid', 'overdue', 'cancelled'],
      default: 'draft'
    },
    dueDate: {
      type: Date,
      required: true
    }
  },
  { timestamps: true }
)

module.exports = mongoose.model('Invoice', invoiceSchema)
