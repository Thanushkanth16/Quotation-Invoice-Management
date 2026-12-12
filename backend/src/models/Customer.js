
const mongoose = require('mongoose')

const customerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true
    },

    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100
    },

    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
    },

    phone: {
      type: String,
      trim: true,
      default: '',
      maxlength: 10,
      match: /^(?:|\d{10})$/
    },

    address: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500
    }
  },
  {
    timestamps: true
  }
)

customerSchema.index(
  { phone: 1 },
  { unique: true, partialFilterExpression: { phone: { $type: 'string', $gt: '' } } }
)

module.exports = mongoose.model('Customer', customerSchema)
