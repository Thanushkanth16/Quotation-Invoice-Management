const NumberSequence = require('../models/NumberSequence')

const validPrefixes = new Set(['REQ', 'QUO', 'INV'])
const maximumSequence = 99999
const documentNumberPattern = /^(REQ|QUO|INV)-(\d{5})(?:-R(\d{2,}))?$/

const formatDocumentNumber = (prefix, sequence) => {
  if (!validPrefixes.has(prefix)) {
    throw new TypeError('Unsupported document number prefix')
  }
  if (!Number.isSafeInteger(sequence) || sequence < 1 || sequence > maximumSequence) {
    throw new RangeError('Document number sequence must be between 1 and 99999')
  }

  return `${prefix}-${String(sequence).padStart(5, '0')}`
}

const nextDocumentNumber = async prefix => {
  if (!validPrefixes.has(prefix)) {
    throw new TypeError('Unsupported document number prefix')
  }

  const filter = { _id: prefix, sequence: { $lt: maximumSequence } }
  const increment = { $inc: { sequence: 1 } }
  const sequence = await NumberSequence.findOneAndUpdate(filter, increment, { new: true })
  if (sequence) return formatDocumentNumber(prefix, sequence.sequence)

  try {
    await NumberSequence.create({ _id: prefix, sequence: 1 })
    return formatDocumentNumber(prefix, 1)
  } catch (error) {
    if (error.code !== 11000) throw error

    const retriedSequence = await NumberSequence.findOneAndUpdate(filter, increment, { new: true })
    if (retriedSequence) return formatDocumentNumber(prefix, retriedSequence.sequence)
    throw new RangeError(`The ${prefix} document number sequence has reached its 5-digit limit`)
  }
}

const parseDocumentNumber = value => {
  const match = documentNumberPattern.exec(value || '')
  if (!match) return null
  return {
    prefix: match[1],
    sequence: Number(match[2]),
    revision: match[3] ? Number(match[3]) : 1
  }
}

const formatWorkflowDocumentNumber = (prefix, sequence, revision = 1) => {
  const number = formatDocumentNumber(prefix, sequence)
  if (!Number.isSafeInteger(revision) || revision < 1 || revision > maximumSequence) {
    throw new RangeError('Document number revision must be between 1 and 99999')
  }
  return revision === 1 ? number : `${number}-R${String(revision).padStart(2, '0')}`
}

const nextAvailableWorkflowNumber = async (prefix, sequence, model, field, startingRevision = 1) => {
  for (let revision = startingRevision; revision <= maximumSequence; revision += 1) {
    const candidate = formatWorkflowDocumentNumber(prefix, sequence, revision)
    if (!await model.exists({ [field]: candidate })) return candidate
  }
  throw new RangeError(`The ${prefix} workflow number has reached its revision limit`)
}

const nextUniqueDocumentNumber = async (prefix, model, field) => {
  for (let attempt = 0; attempt < maximumSequence; attempt += 1) {
    const candidate = await nextDocumentNumber(prefix)
    if (!await model.exists({ [field]: candidate })) return candidate
  }
  throw new RangeError(`The ${prefix} document number sequence has reached its 5-digit limit`)
}

module.exports = {
  formatDocumentNumber,
  formatWorkflowDocumentNumber,
  nextAvailableWorkflowNumber,
  nextDocumentNumber,
  nextUniqueDocumentNumber,
  parseDocumentNumber
}
