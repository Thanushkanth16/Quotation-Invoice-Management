require('dotenv').config()

const mongoose = require('mongoose')
const Invoice = require('../src/models/Invoice')
const NumberSequence = require('../src/models/NumberSequence')
const Quotation = require('../src/models/Quotation')
const ServiceRequest = require('../src/models/ServiceRequest')
const { planWorkflowNumbers } = require('../src/utils/workflowNumberMigration')

const batchSize = 1000
const collections = [
  { prefix: 'REQ', field: 'requestNumber', model: ServiceRequest, planKey: 'requests' },
  { prefix: 'QUO', field: 'quotationNumber', model: Quotation, planKey: 'quotations' },
  { prefix: 'INV', field: 'invoiceNumber', model: Invoice, planKey: 'invoices' }
]

const chunks = (items, size) => {
  const result = []
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size))
  }
  return result
}

const prepareMigration = async () => {
  const [requests, quotations, invoices] = await Promise.all([
    ServiceRequest.find({}, '_id createdAt requestNumber').lean(),
    Quotation.find({}, '_id createdAt quotationNumber serviceRequestId').lean(),
    Invoice.find({}, '_id createdAt invoiceNumber quotationId').lean()
  ])
  return planWorkflowNumbers({ requests, quotations, invoices })
}

const replaceNumbers = async (entries, field, model, prefix) => {
  for (const batch of chunks(entries, batchSize)) {
    await model.bulkWrite(batch.map(({ record }) => ({
      updateOne: {
        filter: { _id: record._id },
        update: { $set: { [field]: `__MIGRATING__${prefix}-${record._id}` } }
      }
    })))
  }
  for (const batch of chunks(entries, batchSize)) {
    await model.bulkWrite(batch.map(({ record, number }) => ({
      updateOne: {
        filter: { _id: record._id },
        update: { $set: { [field]: number } }
      }
    })))
  }
}

const applyMigration = async plan => {
  for (const { prefix, field, model, planKey } of collections) {
    await replaceNumbers(plan[planKey], field, model, prefix)
    await NumberSequence.updateOne(
      { _id: prefix },
      { $set: { sequence: plan.sequences[prefix] } },
      { upsert: true, runValidators: true }
    )
  }
}

const runMigration = async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required to migrate document numbers')
  }

  await mongoose.connect(process.env.MONGODB_URI)
  const plan = await prepareMigration()
  for (const { prefix, field, planKey } of collections) {
    const entries = plan[planKey]
    const changed = entries.filter(({ record, number }) => record[field] !== number).length
    console.log(`${prefix}: ${entries.length} records, ${changed} numbers will change`)
  }
  if (!process.argv.includes('--apply')) {
    console.log('Dry run only. Add --apply to align linked request, quotation, and invoice numbers.')
    return
  }

  console.log('Stop the backend and back up the database before applying this migration.')
  await applyMigration(plan)
  console.log('Document numbers now share the same workflow sequence.')
}

if (require.main === module) {
  runMigration()
    .catch(error => {
      console.error('Document number migration failed:', error.message)
      process.exitCode = 1
    })
    .finally(async () => {
      await mongoose.disconnect()
    })
}

module.exports = { applyMigration, prepareMigration, planWorkflowNumbers }
