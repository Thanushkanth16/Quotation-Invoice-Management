const mongoose = require('mongoose')

const serviceRequestSchema = new mongoose.Schema(
  {
    requestNumber: { type: String, required: true, unique: true, trim: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
    serviceName: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: { validator: Number.isSafeInteger, message: 'Quantity must be a positive whole number' }
    },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    detailedRequirements: { type: String, default: '', trim: true, maxlength: 5000 },
    preferredBudget: { type: mongoose.Schema.Types.Decimal128, default: null },
    requiredDate: { type: Date, default: null },
    priority: { type: String, enum: ['high', 'medium', 'low'], default: 'medium' },
    referenceFile: { type: String, default: '' },
    referenceFiles: {
      type: [{
        data: { type: Buffer, required: true },
        contentType: { type: String, required: true },
        fileName: { type: String, required: true }
      }],
      default: []
    },
    additionalNotes: { type: String, default: '', trim: true, maxlength: 2000 },
    status: {
      type: String,
      enum: ['submitted', 'under_review', 'clarification_needed', 'quoted', 'cancelled', 'completed'],
      default: 'submitted'
    },
    statusHistory: {
      type: [{
        status: { type: String, required: true },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        note: { type: String, default: '' },
        at: { type: Date, default: Date.now }
      }],
      default: []
    },
    staffNotes: { type: String, default: '', trim: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
)

module.exports = mongoose.model('ServiceRequest', serviceRequestSchema)
