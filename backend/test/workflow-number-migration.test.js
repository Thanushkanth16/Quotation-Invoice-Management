const test = require('node:test')
const assert = require('node:assert/strict')
const { planWorkflowNumbers } = require('../src/utils/workflowNumberMigration')

test('migration aligns linked documents and assigns revisions to repeated quotations', () => {
  const plan = planWorkflowNumbers({
    requests: [
      { _id: 'request-1', requestNumber: 'REQ-00042', createdAt: '2026-01-01' }
    ],
    quotations: [
      { _id: 'quotation-1', quotationNumber: 'QUO-00999', serviceRequestId: 'request-1', createdAt: '2026-01-02' },
      { _id: 'quotation-2', quotationNumber: 'QUO-00998', serviceRequestId: 'request-1', createdAt: '2026-01-03' },
      { _id: 'quotation-direct', quotationNumber: 'QUO-00042', serviceRequestId: null, createdAt: '2026-01-04' }
    ],
    invoices: [
      { _id: 'invoice-2', invoiceNumber: 'INV-00998', quotationId: 'quotation-2', createdAt: '2026-01-05' }
    ]
  })

  assert.deepEqual(
    Object.fromEntries(plan.quotations.map(({ record, number }) => [record._id, number])),
    {
      'quotation-1': 'QUO-00042',
      'quotation-2': 'QUO-00042-R02',
      'quotation-direct': 'QUO-00001'
    }
  )
  assert.equal(plan.invoices[0].number, 'INV-00042-R02')
  assert.deepEqual(plan.sequences, { REQ: 42, QUO: 42, INV: 42 })
})

test('migration repairs legacy request numbers before aligning linked documents', () => {
  const plan = planWorkflowNumbers({
    requests: [
      { _id: 'request-1', requestNumber: 'old-request-number', createdAt: '2026-01-01' }
    ],
    quotations: [
      { _id: 'quotation-1', quotationNumber: 'old-quotation-number', serviceRequestId: 'request-1', createdAt: '2026-01-02' }
    ],
    invoices: [
      { _id: 'invoice-1', invoiceNumber: 'old-invoice-number', quotationId: 'quotation-1', createdAt: '2026-01-03' }
    ]
  })

  assert.equal(plan.requests[0].number, 'REQ-00001')
  assert.equal(plan.quotations[0].number, 'QUO-00001')
  assert.equal(plan.invoices[0].number, 'INV-00001')
})
