const mongoose = require('mongoose')

const numberSequenceSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    sequence: {
      type: Number,
      required: true,
      min: 0,
      max: 99999,
      validate: Number.isSafeInteger
    }
  },
  { versionKey: false }
)

module.exports = mongoose.model('NumberSequence', numberSequenceSchema)
