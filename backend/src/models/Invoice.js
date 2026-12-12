
const mongoose = require('mongoose')

const invoiceItemSchema = new mongoose.Schema(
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
      required: true,
      validate: {
        validator: items => items.length > 0 && items.length <= 50,
        message: 'An invoice must contain between 1 and 50 items'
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
    paidAmount: {
      type: mongoose.Schema.Types.Decimal128,
      default: 0,
      min: 0
    },
    reservedAmount: {
      type: mongoose.Schema.Types.Decimal128,
      default: 0,
      min: 0
    },
    balance: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
      min: 0
    },
    status: {
      type: String,
      enum: ['draft', 'issued', 'partially_paid', 'paid', 'overdue', 'cancelled'],
      default: 'draft'
    },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'partially_paid', 'paid', 'overdue'],
      default: 'unpaid'
    },
    invoiceDate: {
      type: Date,
      default: Date.now
    },
    paymentDetails: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ''
    },
    dueDate: {
      type: Date,
      required: true
    }
  },
  { timestamps: true }
)

invoiceSchema.index(
  { quotationId: 1 },
  { unique: true, partialFilterExpression: { quotationId: { $type: 'objectId' } } }
)

module.exports = mongoose.model('Invoice', invoiceSchema)
